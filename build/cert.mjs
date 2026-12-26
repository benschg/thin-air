// A self-signed certificate for playing in the local network, written out by hand so that no tool is needed. Kept in .cert, made
// anew when it runs out or the address changes.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const tlv = (t, ...c) => {
    const b = Buffer.concat(c.map(x => Buffer.from(x))),
      n = b.length;
    return Buffer.concat([Buffer.from([t, ...(n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255])]), b]);
  },
  seq = (...c) => tlv(0x30, ...c),
  oid = h => tlv(6, Buffer.from(h, 'hex')),
  time = d => tlv(0x17, d.toISOString().replace(/^..|[-:T]|\.\d+/g, ''));
const make = ips => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }),
    alg = seq(oid('2a8648ce3d040302')),
    name = seq(tlv(0x31, seq(oid('550403'), tlv(0x0c, 'Thin Air')))),
    serial = crypto.randomBytes(12);
  serial[0] = (serial[0] & 0x7f) | 1;
  const day = 864e5,
    now = Date.now();
  const san = seq(tlv(0x82, 'localhost'), ...['127.0.0.1', ...ips].map(i => tlv(0x87, i.split('.').map(Number)))),
    ext = (id, v, critical) => seq(oid(id), ...(critical ? [tlv(1, [255])] : []), tlv(4, v));
  const body = seq(
    tlv(0xa0, tlv(2, [2])),
    tlv(2, serial),
    alg,
    name,
    seq(time(new Date(now - day)), time(new Date(now + 365 * day))),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, seq(ext('551d11', san), ext('551d13', seq(), true), ext('551d25', seq(oid('2b06010505070301'))))),
  );
  const der = seq(body, alg, tlv(3, [0], crypto.sign('sha256', body, privateKey)));
  return {
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    cert: `-----BEGIN CERTIFICATE-----\n${der
      .toString('base64')
      .match(/.{1,64}/g)
      .join('\n')}\n-----END CERTIFICATE-----\n`,
  };
};
export const cert = (dir, ips) => {
  const k = path.join(dir, 'key.pem'),
    c = path.join(dir, 'cert.pem');
  try {
    const o = { key: fs.readFileSync(k, 'utf8'), cert: fs.readFileSync(c, 'utf8') },
      x = new crypto.X509Certificate(o.cert);
    if (Date.parse(x.validTo) > Date.now() + 864e5 && ips.every(i => x.checkIP(i))) return o;
  } catch {}
  const o = make(ips);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(k, o.key, { mode: 0o600 });
  fs.writeFileSync(c, o.cert);
  return o;
};
