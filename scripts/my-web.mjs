/**
 * 내 PC에서만 여는 웹 버전: `npm run web:me` → http://localhost:7787
 * 앱을 웹으로 묶어 보여주고, 서버(Supabase)로 가는 요청을 대신 전한다.
 * (Edge Function은 브라우저가 직접 부를 수 없게 돼 있다. 여기서 전하면 서버를 바꾸지 않아도 된다)
 * 127.0.0.1에만 열어서 다른 기기에서는 들어올 수 없다. `--skip-build`면 지난번에 묶은 것을 쓴다.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { extname, join, resolve, sep } from 'node:path';

const PORT = 7787;
const ORIGIN = `http://localhost:${PORT}`;
const ROOT = resolve('dist/my-web');
const API = /^\/(auth|rest|storage|functions|realtime)\/v1(\/|$)/;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

if (existsSync('.env')) process.loadEnvFile('.env');
const server = process.env.EXPO_PUBLIC_SUPABASE_URL;
if (!server) {
  console.error('.env에 EXPO_PUBLIC_SUPABASE_URL이 없어요.');
  process.exit(1);
}
const upstream = new URL(server);
const client = upstream.protocol === 'http:' ? http : https;

if (!process.argv.includes('--skip-build')) {
  // 웹 앱은 이 서버를 Supabase로 안다
  const { status } = spawnSync(
    'npx expo export --platform web --output-dir dist/my-web',
    {
      shell: true,
      stdio: 'inherit',
      env: { ...process.env, EXPO_PUBLIC_SUPABASE_URL: ORIGIN },
    }
  );
  if (status !== 0) process.exit(status ?? 1);
}

const forward = (req) =>
  client.request({
    host: upstream.hostname,
    port: upstream.port || undefined,
    method: req.method,
    path: req.url,
    headers: { ...req.headers, host: upstream.host },
  });

/** 이 PC의 브라우저에서 이 주소로 연 것만 받는다 (다른 웹사이트가 몰래 부르지 못하게) */
const allowed = (req) =>
  req.headers.host === `localhost:${PORT}` &&
  (!req.headers.origin || req.headers.origin === ORIGIN);

const app = http.createServer((req, res) => {
  if (!allowed(req)) return void res.writeHead(403).end();
  if (API.test(req.url)) {
    const out = forward(req);
    out.on('response', (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    out.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    return void req.pipe(out);
  }
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
  } catch {
    return void res.writeHead(400).end();
  }
  const wanted = join(ROOT, path);
  const inside = wanted.startsWith(ROOT + sep);
  const file =
    inside && existsSync(wanted) && statSync(wanted).isFile()
      ? wanted
      : join(ROOT, 'index.html'); // 화면 주소로 바로 열거나 새로 고친 것
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  createReadStream(file).pipe(res);
});

// 실시간(웹소켓)
app.on('upgrade', (req, socket, head) => {
  if (!allowed(req) || !API.test(req.url)) return void socket.destroy();
  const out = forward(req);
  out.on('upgrade', (r, remote, rest) => {
    const lines = [`HTTP/1.1 101 ${r.statusMessage}`];
    for (let i = 0; i < r.rawHeaders.length; i += 2) {
      lines.push(`${r.rawHeaders[i]}: ${r.rawHeaders[i + 1]}`);
    }
    socket.write(lines.join('\r\n') + '\r\n\r\n');
    if (rest.length) socket.write(rest);
    if (head.length) remote.write(head);
    remote.pipe(socket).pipe(remote);
    remote.on('error', () => socket.destroy());
    socket.on('error', () => remote.destroy());
  });
  out.on('response', () => socket.destroy());
  out.on('error', () => socket.destroy());
  out.end();
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n브라우저에서 ${ORIGIN} 을 여세요. 끄려면 Ctrl+C`);
});
