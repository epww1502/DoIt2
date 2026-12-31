// 색칠 지도에 쓸 시·군·구 모양을 만든다 (lib/korea/shapes.generated.ts).
//
//   node scripts/build-korea-map.mjs <adm1.geojson> <adm2.geojson>
//
// 원본: geoBoundaries gbOpen KOR
//   ADM2 (2020년, CC BY 3.0): 시·군·구 모양. 시·도 모양도 이걸 합쳐서 만든다
//        (ADM1과 섞으면 경계가 어긋난다)
//   ADM1 (Public Domain): ADM2에 빠져 있는 영광군 해안선, 시·군·구가 어느 시·도인지
import { readFileSync, writeFileSync } from 'node:fs';

const [, , adm1File, adm2File] = process.argv;
const OUT = 'lib/korea/shapes.generated.ts';
/** 줄이는 정도 (1 = 약 100m) */
const TOLERANCE = 1.6;
/** 이보다 작은 섬은 뺀다 (1 = 약 0.01㎢) */
const MIN_ISLAND = 250;
const MIN_ISLAND_COUNTRY = 900;

// 원본 이름 → 우리말. 순서는 화면과 상관없다
const NAMES = {
  서울: 'Gangseo:강서구 Gangdong:강동구 Songpa:송파구 Seocho:서초구 Gangnam:강남구 Nowon:노원구 Dobong:도봉구 Gangbuk:강북구 Jungnang:중랑구 Eunpyeong:은평구 Jongno:종로구 Seongbuk:성북구 Dongdaemun:동대문구 Gwangjin:광진구 Seongdong:성동구 Jung:중구 Yongsan:용산구 Dongjak:동작구 Seodaemun:서대문구 Mapo:마포구 Yeongdeungpo:영등포구 Gwanak:관악구 Guro:구로구 Yangcheon:양천구 Geumcheon:금천구',
  부산: 'Gijang:기장군 Haeundae:해운대구 Geumjeong:금정구 Buk:북구 Saha:사하구 Yeongdo:영도구 Dongnae:동래구 Suyeong:수영구 Yeonje:연제구 Nam:남구 Jung:중구 Seo:서구 Busanjin:부산진구 Dong:동구 Gangseo:강서구 Sasang:사상구',
  대구: 'Dalseong:달성군 Dong:동구 Suseong:수성구 Buk:북구 Seo:서구 Jung:중구 Nam:남구 Dalseo:달서구 Gunwi:군위군',
  인천: 'Ganghwa:강화군 Yeongjong:영종구 Jemulpo:제물포구 Ongjin:옹진군 Yeonsu:연수구 Namdong:남동구 Michuhol:미추홀구 Seo:서해구·검단구 Gyeyang:계양구 Bupyeong:부평구',
  광주: 'Gwangsan:광산구 Buk:북구 Nam:남구 Dong:동구 Seo:서구',
  대전: 'Dong:동구 Jung:중구 Seo:서구 Daedeok:대덕구 Yuseong:유성구',
  울산: 'Buk:북구 Ulju:울주군 Dong:동구 Nam:남구 Jung:중구',
  세종: 'Sejong:세종시',
  경기: 'Yeoncheon:연천군 Dongducheon:동두천시 Pocheon:포천시 Gapyeong:가평군 Yangpyeong:양평군 Gwangju:광주시 Yeoju:여주시 Icheon:이천시 Anseong:안성시 Yongin:용인시 Osan:오산시 Pyeongtaek:평택시 Gimpo:김포시 Paju:파주시 Goyang:고양시 Yangju:양주시 Uijeongbu:의정부시 Namyangju:남양주시 Seongnam:성남시 Suwon:수원시 Hwaseong:화성시 Siheung:시흥시 Ansan:안산시 Uiwang:의왕시 Gunpo:군포시 Gwacheon:과천시 Gwangmyeong:광명시 Bucheon:부천시 Hanam:하남시 Guri:구리시 Anyang:안양시',
  강원: 'Sokcho:속초시 Goseong:고성군 Yangyang:양양군 Gangneung:강릉시 Donghae:동해시 Samcheok:삼척시 Taebaek:태백시 Inje:인제군 Pyeongchang:평창군 Jeongseon:정선군 Yanggu:양구군 Hwacheon:화천군 Chuncheon:춘천시 Cheorwon:철원군 Hongcheon:홍천군 Hoengseong:횡성군 Wonju:원주시 Yeongwol:영월군',
  충북: 'Eumseong:음성군 Chungju:충주시 Jecheon:제천시 Danyang:단양군 Goesan:괴산군 Jeungpyeong:증평군 Boeun:보은군 Cheongju:청주시 Jincheon:진천군 Okcheon:옥천군 Yeongdong:영동군',
  충남: 'Cheonan:천안시 Geumsan:금산군 Gyeryong:계룡시 Gongju:공주시 Asan:아산시 Yesan:예산군 Cheongyang:청양군 Nonsan:논산시 Buyeo:부여군 Seocheon:서천군 Hongseong:홍성군 Seosan:서산시 Dangjin:당진시 Boryeong:보령시 Taean:태안군',
  전북: 'Muju:무주군 Jangsu:장수군 Jinan:진안군 Jeonju:전주시 Wanju:완주군 Iksan:익산시 Imsil:임실군 Jeongeup:정읍시 Namwon:남원시 Sunchang:순창군 Gimje:김제시 Buan:부안군 Gochang:고창군 Gunsan:군산시',
  전남: 'Damyang:담양군 Gokseong:곡성군 Gurye:구례군 Hwasun:화순군 Naju:나주시 Jangseong:장성군 Hampyeong:함평군 Jangheung:장흥군 Gangjin:강진군 Haenam:해남군 Yeongam:영암군 Boseong:보성군 Suncheon:순천시 Gwangyang:광양시 Goheung:고흥군 Wando:완도군 Muan:무안군 Mokpo:목포시 Yeosu:여수시 Jindo:진도군 Sinan:신안군 Yeonggwang:영광군',
  경북: 'Uljin:울진군 Yeongdeok:영덕군 Pohang:포항시 Gyeongju:경주시 Yeongju:영주시 Bonghwa:봉화군 Yeongyang:영양군 Mungyeong:문경시 Yecheon:예천군 Andong:안동시 Cheongsong:청송군 Yeongcheon:영천시 Uiseong:의성군 Sangju:상주시 Gumi:구미시 Gyeongsan:경산시 Cheongdo:청도군 Chilgok:칠곡군 Goryeong:고령군 Seongju:성주군 Gimcheon:김천시 Ulleung:울릉군',
  경남: 'Yangsan:양산시 Miryang:밀양시 Gimhae:김해시 Changnyeong:창녕군 Hapcheon:합천군 Uiryeong:의령군 Haman:함안군 Geochang:거창군 Hamyang:함양군 Sancheong:산청군 Jinju:진주시 Changwon:창원시 Goseong:고성군 Sacheon:사천시 Hadong:하동군 Namhae:남해군 Tongyeong:통영시 Geoje:거제시',
  제주: 'Seogwipo:서귀포시 Jeju:제주시',
};
const ISO = {
  11: '서울',
  26: '부산',
  27: '대구',
  28: '인천',
  29: '광주',
  30: '대전',
  31: '울산',
  50: '세종',
  41: '경기',
  42: '강원',
  43: '충북',
  44: '충남',
  45: '전북',
  46: '전남',
  47: '경북',
  48: '경남',
  49: '제주',
};

const load = (file) =>
  JSON.parse(readFileSync(file, 'utf8')).features.map((f) => ({
    raw: f.properties.shapeName,
    iso: f.properties.shapeISO,
    rings: (f.geometry.type === 'MultiPolygon'
      ? f.geometry.coordinates
      : [f.geometry.coordinates]
    ).map((p) => p[0].slice(0, -1).map((c) => [c[0], c[1]])),
  }));
const adm1 = load(adm1File);
const adm2 = load(adm2File);
const key = (p) => `${p[0]},${p[1]}`;
const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const fail = (message) => {
  throw new Error(message);
};

function inside(x, y, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      hit = !hit;
    }
  }
  return hit;
}
const area = (ring) => {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(sum / 2);
};
const biggest = (rings) => rings.reduce((a, b) => (area(b) > area(a) ? b : a));

const mean = (ring) =>
  [0, 1].map((i) => ring.reduce((s, p) => s + p[i], 0) / ring.length);

/** 맞닿은 변을 지워 여러 모양을 하나로 합친다 */
function dissolve(rings) {
  const count = new Map();
  const at = new Map();
  for (const ring of rings) {
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const k = edgeKey(key(p), key(q));
      count.set(k, (count.get(k) ?? 0) + 1);
      at.set(key(p), p);
    });
  }
  const next = new Map();
  for (const [k, n] of count) {
    if (n % 2 === 0) continue;
    const [a, b] = k.split('|');
    if (a === b) continue;
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  }
  const take = (a, b) => {
    next.get(a).splice(next.get(a).indexOf(b), 1);
    next.get(b).splice(next.get(b).indexOf(a), 1);
  };
  const out = [];
  for (const start of next.keys()) {
    while (next.get(start).length) {
      // 걷다가 지나온 점을 만나면 거기까지를 한 고리로 떼어 낸다
      const path = [start];
      while (true) {
        const here = path[path.length - 1];
        const to = next.get(here)[0];
        if (!to) break;
        take(here, to);
        const seen = path.indexOf(to);
        if (seen >= 0) {
          out.push(path.splice(seen).map((k) => at.get(k)));
          if (seen === 0) break;
        }
        path.push(to);
      }
      if (path.length === 1 && !next.get(start).length) break;
    }
  }
  return out.filter((r) => r.length > 2);
}

/** 영광군: 옆 시·군의 비어 있는 경계(ADM2)와 바닷가(ADM1)를 이어 만든다 */
function yeonggwang() {
  const box = ([x, y]) => x > 126.3 && x < 126.75 && y > 35.1 && y < 35.46;
  const count = new Map();
  const pts = new Map();
  for (const f of adm2)
    for (const ring of f.rings)
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        if (!box(p) || !box(q)) return;
        const k = edgeKey(key(p), key(q));
        count.set(k, (count.get(k) ?? 0) + 1);
        pts.set(key(p), p);
        pts.set(key(q), q);
      });
  const next = new Map();
  for (const [k, n] of count) {
    if (n !== 1) continue;
    const [a, b] = k.split('|');
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  }
  const near = (x, y) =>
    [...next.keys()].reduce((a, b) => {
      const d = (k) => Math.hypot(pts.get(k)[0] - x, pts.get(k)[1] - y);
      return d(b) < d(a) ? b : a;
    });
  const from = near(126.437, 35.43);
  const to = near(126.374, 35.163);
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length && !prev.has(to)) {
    const here = queue.shift();
    for (const n of next.get(here))
      if (!prev.has(n)) {
        prev.set(n, here);
        queue.push(n);
      }
  }
  if (!prev.has(to)) fail('영광군 경계를 잇지 못했다');
  const land = [];
  for (let k = to; k; k = prev.get(k)) land.push(pts.get(k));
  // land: 함평 끝 → 고창 끝. 바닷가는 고창 끝 → 함평 끝 (북쪽에서 남쪽)
  const jeonnam = adm1.find((f) => f.iso === 'KR-46');
  const coast = biggest(jeonnam.rings)
    .filter(([x, y]) => x > 126.28 && x < 126.415 && y > 35.175 && y < 35.375)
    .sort((a, b) => b[1] - a[1]);
  return [...land, [126.418, 35.395], ...coast];
}

// 1. 시·군·구 목록 (이름, 시·도)
const parentsOf = (ring) => {
  // 모양 안의 점들이 많이 들어가는 순서로 시·도
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const votes = {};
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 24; j++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / 24;
      const y = y0 + ((y1 - y0) * (j + 0.5)) / 24;
      if (!inside(x, y, ring)) continue;
      const p = adm1.find((f) => f.rings.some((r) => inside(x, y, r)));
      if (p) votes[p.iso] = (votes[p.iso] ?? 0) + 1;
    }
  return Object.entries(votes)
    .sort((a, b) => b[1] - a[1])
    .map(([iso]) => ISO[iso.slice(3)]);
};
const table = Object.fromEntries(
  Object.entries(NAMES).map(([p, s]) => [
    p,
    new Map(s.split(' ').map((e) => e.split(':'))),
  ])
);
const stem = (raw) => raw.replace(/ \[.*/, '').replace(/-(si|gun|gu)$/, '');
const cities = [];
for (const f of adm2) {
  const name = stem(f.raw);
  const near = parentsOf(biggest(f.rings));
  // ADM1은 경계가 거칠어서, 그 이름이 실제로 있는 시·도 중에서 고른다
  let parent = near.find(
    (p) =>
      table[p].has(name) ||
      (p === '인천' && (name === 'Jung' || name === 'Dong'))
  );
  // 2026년 7월에 없어진 구. 아래에서 새 구로 바꾼다
  if (parent === '인천' && (name === 'Jung' || name === 'Dong')) {
    cities.push({ parent, name: `Old${name}`, rings: f.rings });
    continue;
  }
  // 2023년 7월 대구로 옮겨 갔다
  if (name === 'Gunwi') parent = '대구';
  if (!parent) {
    const options = Object.keys(table).filter((p) => table[p].has(name));
    if (!options.length) fail(`${f.raw}: ${near}`);
    // 같은 이름이 여럿이면 가장 가까운 곳 (울산 동구 등)
    const [x, y] = mean(biggest(f.rings));
    const far = (p) => {
      const [px, py] = mean(
        biggest(adm1.find((a) => ISO[a.iso.slice(3)] === p).rings)
      );
      return Math.hypot(px - x, py - y);
    };
    parent = options.sort((a, b) => far(a) - far(b))[0];
  }
  cities.push({ parent, name, rings: f.rings });
}
cities.push({ parent: '전남', name: 'Yeonggwang', rings: [yeonggwang()] });

// 2026년 7월 인천: 중구의 섬 → 영종구, 중구 육지 + 동구 → 제물포구.
// 서구는 서해구·검단구로 나뉘었는데 나뉜 선이 이 자료에 없어 합쳐 둔다
{
  const pull = (name) => {
    const i = cities.findIndex((c) => c.parent === '인천' && c.name === name);
    return i < 0 ? null : cities.splice(i, 1)[0];
  };
  const jung = pull('OldJung') ?? fail('인천 중구');
  const dong = pull('OldDong') ?? fail('인천 동구');
  const isIsland = (r) => r.reduce((s, p) => s + p[0], 0) / r.length < 126.58;
  cities.push(
    { parent: '인천', name: 'Yeongjong', rings: jung.rings.filter(isIsland) },
    {
      parent: '인천',
      name: 'Jemulpo',
      rings: dissolve([
        ...jung.rings.filter((r) => !isIsland(r)),
        ...dong.rings,
      ]),
    }
  );
}

// 이름표와 하나씩 맞는지
for (const [p, names] of Object.entries(table)) {
  const have = cities.filter((c) => c.parent === p).map((c) => c.name);
  const missing = [...names.keys()].filter((n) => !have.includes(n));
  if (missing.length || have.length !== names.size)
    fail(`${p}: 빠짐 ${missing}, ${have.length}/${names.size}`);
}

// 2. 줄이기: 여러 모양이 만나는 점은 남기고, 그 사이 선은 한 번만 줄인다
// (모양마다 따로 줄이면 맞닿은 곳이 벌어진다)
const COS = 0.8;
const project = ([lng, lat]) => {
  // 제주는 육지 가까이, 울릉도는 동해안 가까이 옮겨 그린다 (lib/korea/regions.ts와 같게)
  let x = (lng - 124.5) * COS * 1000;
  let y = (39 - lat) * 1000;
  if (lat < 33.7 && lng < 127.3) y -= 450;
  if (lng > 130.4) x -= 1100;
  return [x, y];
};
const links = new Map();
for (const c of cities)
  for (const ring of c.rings)
    ring.forEach((p, i) => {
      const a = key(p);
      const b = key(ring[(i + 1) % ring.length]);
      if (a === b) return;
      if (!links.has(a)) links.set(a, new Set());
      if (!links.has(b)) links.set(b, new Set());
      links.get(a).add(b);
      links.get(b).add(a);
    });
const kept = new Set();
const point = (k) => project(k.split(',').map(Number));
function simplify(line) {
  const [a, b] = [point(line[0]), point(line[line.length - 1])];
  kept.add(line[0]).add(line[line.length - 1]);
  let far = 0;
  let at = -1;
  for (let i = 1; i < line.length - 1; i++) {
    const p = point(line[i]);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d = len
      ? Math.abs(
          (b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])
        ) / len
      : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > far) [far, at] = [d, i];
  }
  if (far <= TOLERANCE) return;
  simplify(line.slice(0, at + 1));
  simplify(line.slice(at));
}
const done = new Set();
const walk = (from, to) => {
  const line = [from, to];
  done.add(edgeKey(from, to));
  while (links.get(line[line.length - 1]).size === 2) {
    const here = line[line.length - 1];
    if (here === from) break;
    const [m, n] = links.get(here);
    const go = m === line[line.length - 2] ? n : m;
    if (done.has(edgeKey(here, go))) break;
    done.add(edgeKey(here, go));
    line.push(go);
  }
  return line;
};
for (const pass of [1, 2])
  for (const [k, to] of links) {
    if (pass === 1 && to.size === 2) continue;
    for (const n of to) if (!done.has(edgeKey(k, n))) simplify(walk(k, n));
  }

const round = (ring) => {
  const out = [];
  for (const p of ring) {
    if (!kept.has(key(p))) continue;
    const q = project(p).map(Math.round);
    const last = out[out.length - 1];
    if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
  }
  return out;
};
const tidy = (rings, min) => {
  const list = rings.map(round).filter((r) => r.length > 2);
  const top = biggest(list);
  return list
    .filter((r) => r === top || area(r) >= min)
    .sort((a, b) => area(b) - area(a));
};

/** 가장자리에서 가장 먼 안쪽 점 (이름·사진을 놓을 자리) */
function center(ring) {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  let best = [x0 + w / 2, y0 + h / 2];
  let far = -1;
  for (let i = 1; i < 30; i++)
    for (let j = 1; j < 30; j++) {
      const x = x0 + (w * i) / 30;
      const y = y0 + (h * j) / 30;
      if (!inside(x, y, ring)) continue;
      let d = Infinity;
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [px, py] = ring[a];
        const [qx, qy] = ring[b];
        const l = (qx - px) ** 2 + (qy - py) ** 2 || 1;
        const t = Math.max(
          0,
          Math.min(1, ((x - px) * (qx - px) + (y - py) * (qy - py)) / l)
        );
        d = Math.min(
          d,
          Math.hypot(x - px - t * (qx - px), y - py - t * (qy - py))
        );
      }
      if (d > far) [far, best] = [d, [x, y]];
    }
  return best.map(Math.round);
}

/** 첫 점은 그대로, 다음부터는 앞 점과의 차이 */
const encode = (ring) =>
  ring
    .map((p, i) =>
      i ? `${p[0] - ring[i - 1][0]} ${p[1] - ring[i - 1][1]}` : p.join(' ')
    )
    .join(' ');

const order = Object.keys(NAMES);
const outCities = cities
  .map((c) => {
    const rings = tidy(c.rings, MIN_ISLAND);
    return {
      name: table[c.parent].get(c.name),
      parent: order.indexOf(c.parent),
      center: center(rings[0]),
      rings,
    };
  })
  .sort((a, b) => a.parent - b.parent || a.name.localeCompare(b.name, 'ko'));
const outRegions = order.map((name) => {
  const rings = tidy(
    dissolve(cities.filter((c) => c.parent === name).flatMap((c) => c.rings)),
    MIN_ISLAND_COUNTRY
  );
  return { name, center: center(rings[0]), rings };
});
const row = (...cells) =>
  `  [${cells.map((c) => JSON.stringify(c)).join(',')}],`;
const text = `// scripts/build-korea-map.mjs가 만든 파일. 직접 고치지 않는다.
// 시·군·구 경계: geoBoundaries (CC BY 3.0)

/** [이름, 가운데 x, 가운데 y, 모양들] */
export const REGION_SHAPES: [string, number, number, string[]][] = [
${outRegions.map((r) => row(r.name, ...r.center, r.rings.map(encode))).join('\n')}
];

/** [이름, 시·도 번호(REGION_SHAPES 순서), 가운데 x, 가운데 y, 모양들] */
export const CITY_SHAPES: [string, number, number, number, string[]][] = [
${outCities.map((c) => row(c.name, c.parent, ...c.center, c.rings.map(encode))).join('\n')}
];
`;
writeFileSync(OUT, text);
console.log(
  `시·군·구 ${outCities.length}곳, 시·도 ${outRegions.length}곳, 점 ${outCities.reduce((n, c) => n + c.rings.reduce((m, r) => m + r.length, 0), 0)}개, ${Math.round(Buffer.byteLength(text) / 1024)}KB`
);
