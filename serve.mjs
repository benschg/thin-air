// A small file server for the game, nothing to install: node serve.mjs [port] [--lan] [--quiet] [--debug]
// --lan: other devices in the network can play too. browsers only allow WebGPU over https there, so it makes itself a certificate (build/cert.mjs)
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
const ARG = process.argv.slice(2),
  LAN = ARG.includes('--lan'),
  DEBUG = ARG.includes('--debug'),
  ROOT = path.dirname(fileURLToPath(import.meta.url)),
  PORT = +(ARG.find(a => /^\d+$/.test(a)) || process.env.PORT || 5180),
  T = {
    html: 'text/html',
    js: 'text/javascript',
    json: 'application/json',
    jpg: 'image/jpeg',
    webp: 'image/webp',
    png: 'image/png',
    bin: 'application/octet-stream',
    css: 'text/css',
  };
// only what the game needs is given out: the page, src and assets
const file = url => {
  let p;
  try {
    p = decodeURIComponent(new URL(url, 'http://x').pathname);
  } catch {
    return null;
  }
  if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(ROOT, p)),
    r = path.relative(ROOT, f).split(path.sep);
  return p.includes('\0') || !(['index.html', 'style.css'].includes(r.join('/')) || r[0] === 'src' || r[0] === 'assets')
    ? null
    : f;
};
// --debug: the headset writes down how the flight goes (src/tell.js), one line of JSON each, in vr.log. only our own page may do that
const LOG = path.join(ROOT, 'vr.log'),
  MOST = 2e7;
let size = 0;
if (DEBUG)
  try {
    size = fs.statSync(LOG).size;
  } catch {}
const write = (q, r) => {
  const no = c => {
    r.writeHead(c).end();
    q.destroy();
  };
  if (!/^application\/json/.test(q.headers['content-type'] || '') || size > MOST) return no(403);
  let b = '';
  q.setEncoding('utf8');
  q.on('data', d => {
    b += d;
    if (b.length > 65536) no(413);
  })
    .on('end', () => {
      let o;
      try {
        o = JSON.parse(b);
      } catch {
        return no(400);
      }
      const l =
        JSON.stringify({
          at: new Date().toLocaleTimeString('de-CH'),
          from: q.socket.remoteAddress?.replace('::ffff:', ''),
          ...o,
        }) + '\n';
      size += l.length;
      fs.appendFile(LOG, l, () => r.writeHead(204).end());
    })
    .on('error', () => {});
};
const answer = (q, r) => {
  if (DEBUG && q.method === 'POST' && q.url === '/log') return write(q, r);
  const f = file(q.url),
    no = () => r.writeHead(404).end('not here');
  if (!f) return no();
  fs.stat(f, (e, s) => {
    if (e || !s.isFile()) return no();
    if (DEBUG && path.basename(f) === 'index.html')
      return fs.readFile(f, 'utf8', (e, t) =>
        e
          ? no()
          : r
              .writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-cache' })
              .end(t.replace(/<html/i, '<html data-log')),
      );
    r.writeHead(200, {
      'content-type': T[path.extname(f).slice(1)] || 'application/octet-stream',
      'content-length': s.size,
      'cache-control': 'no-cache',
    });
    if (q.method === 'HEAD') return r.end();
    fs.createReadStream(f)
      .on('error', () => r.destroy())
      .pipe(r);
  });
};
const open = u => {
  if (!ARG.includes('--quiet'))
    exec(process.platform === 'win32' ? `start "" "${u}"` : process.platform === 'darwin' ? `open ${u}` : `xdg-open ${u}`);
};
const bad = e => {
  console.error(
    e.code === 'EADDRINUSE'
      ? `Port ${PORT} is in use. Try another one: node serve.mjs ${PORT + 1}${LAN ? ' --lan' : ''}`
      : e.message,
  );
  process.exit(1);
};
if (!LAN)
  http
    .createServer(answer)
    .on('error', bad)
    .listen(PORT, '127.0.0.1', () => {
      const u = `http://localhost:${PORT}/`;
      console.log('Thin Air is at ' + u);
      open(u);
    });
else {
  const ips = Object.entries(os.networkInterfaces())
      .filter(([n]) => !/vEthernet|WSL|docker|VirtualBox|VMware/i.test(n))
      .flatMap(([, a]) => a)
      .filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
      .map(a => a.address),
    { cert } = await import('./build/cert.mjs'),
    safe = https.createServer(cert(path.join(ROOT, '.cert'), ips), answer);
  // somebody who types http:// at the same port is sent on to https://
  const plain = http.createServer((q, r) => {
    const h = String(q.headers.host || '').replace(/[^\w.:\-[\]]/g, '');
    r.writeHead(302, { location: `https://${h || 'localhost:' + PORT}/` }).end();
  });
  net
    .createServer(s => {
      s.on('error', () => {});
      s.setTimeout(15000, () => s.destroy());
      s.once('data', b => {
        s.setTimeout(0);
        s.pause();
        s.unshift(b);
        (b[0] === 22 ? safe : plain).emit('connection', s);
        process.nextTick(() => s.resume());
      });
    })
    .on('error', bad)
    .listen(PORT, '0.0.0.0', () => {
      console.log(
        'Thin Air is in the network at\n' +
          ips.map(i => `  https://${i}:${PORT}/`).join('\n') +
          '\nThe browser warns once, because the certificate is home-made: choose "Advanced", then "Proceed".',
      );
      open(`https://localhost:${PORT}/`);
    });
}
