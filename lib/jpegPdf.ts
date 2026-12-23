/**
 * A minimal PDF writer: one JPEG per page, filling the page.
 *
 * JPEG data goes into the file as it is (DCTDecode), so nothing is decoded in JS, and the caller can
 * write each chunk to disk before making the next page: memory stays at one page whatever the length.
 * A PDF library would add a large bundle for this one case. Text is part of the picture, so it cannot
 * be selected or searched.
 */

/** Page width in points (A4). The height follows each picture's shape */
const PAGE_WIDTH = 595.28;

/** ASCII only */
function bytesOf(text: string) {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

/** A PDF text string that can hold Korean: UTF-16BE in hex, with a byte order mark */
function hexString(text: string) {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) {
    hex += text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return `<${hex}>`;
}

/** Size and number of color channels from a JPEG's frame header */
export function jpegInfo(data: Uint8Array) {
  if (data[0] !== 0xff || data[1] !== 0xd8) throw new Error('not a JPEG');
  let at = 2;
  while (at + 9 < data.length) {
    if (data[at] !== 0xff) throw new Error('broken JPEG');
    const marker = data[at + 1];
    // Fill bytes before a marker
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // SOF0–SOF15 hold the size, except DHT (C4), JPG (C8) and DAC (CC)
    const isFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isFrame) {
      return {
        height: (data[at + 5] << 8) | data[at + 6],
        width: (data[at + 7] << 8) | data[at + 8],
        channels: data[at + 9],
      };
    }
    at += 2 + ((data[at + 2] << 8) | data[at + 3]);
  }
  throw new Error('JPEG without a size');
}

/**
 * Each call returns the next bytes of the file, to be written in order:
 * start(), then addPage() per picture, then finish().
 */
export function jpegPdfWriter(title: string) {
  let offset = 0;
  /** Byte position of each object (index = object number) */
  const positions: number[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 page tree and 3 info are written last, when the pages are known
  let nextId = 4;

  const emit = (chunks: Uint8Array[]) => {
    for (const chunk of chunks) offset += chunk.length;
    return chunks;
  };
  const object = (id: number, body: string) => {
    positions[id] = offset;
    return emit([bytesOf(`${id} 0 obj\n${body}\nendobj\n`)]);
  };

  return {
    start(): Uint8Array[] {
      // The second line marks the file as binary
      return emit([
        bytesOf('%PDF-1.4\n%'),
        new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]),
      ]);
    },
    addPage(jpeg: Uint8Array): Uint8Array[] {
      const { width, height, channels } = jpegInfo(jpeg);
      const pageHeight = ((PAGE_WIDTH * height) / width).toFixed(2);
      const image = nextId++;
      const content = nextId++;
      const page = nextId++;
      pageIds.push(page);
      positions[image] = offset;
      const color = channels === 1 ? '/DeviceGray' : '/DeviceRGB';
      const picture = emit([
        bytesOf(
          `${image} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
            `/ColorSpace ${color} /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
        ),
        jpeg,
        bytesOf('\nendstream\nendobj\n'),
      ]);
      const draw = `q ${PAGE_WIDTH} 0 0 ${pageHeight} 0 0 cm /P Do Q`;
      return [
        ...picture,
        ...object(
          content,
          `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`
        ),
        ...object(
          page,
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${pageHeight}] ` +
            `/Resources << /XObject << /P ${image} 0 R >> >> /Contents ${content} 0 R >>`
        ),
      ];
    },
    finish(): Uint8Array[] {
      const kids = pageIds.map((id) => `${id} 0 R`).join(' ');
      const tail = [
        ...object(1, '<< /Type /Catalog /Pages 2 0 R >>'),
        ...object(
          2,
          `<< /Type /Pages /Kids [${kids}] /Count ${pageIds.length} >>`
        ),
        ...object(3, `<< /Title ${hexString(title)} /Producer (DoIt2) >>`),
      ];
      const start = offset;
      const rows = positions
        .slice(1)
        .map((at) => `${String(at).padStart(10, '0')} 00000 n \n`)
        .join('');
      return [
        ...tail,
        bytesOf(
          `xref\n0 ${nextId}\n0000000000 65535 f \n${rows}` +
            `trailer\n<< /Size ${nextId} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`
        ),
      ];
    },
  };
}
