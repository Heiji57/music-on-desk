// 확장 폴더를 묶은 zip에 서명해 .crx(CRX3)를 만든다: node release/crx.js <zip> <개인 키 pem> <결과.crx>. 확장 ID를 출력한다
const crypto = require('node:crypto');
const fs = require('node:fs');

const le32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const varint = (n) => { const out = []; while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); } return Buffer.from([...out, n]); };
const field = (no, body) => Buffer.concat([varint(no * 8 + 2), varint(body.length), body]); // protobuf의 바이트 필드
const der = (key) => crypto.createPublicKey(key).export({ type: 'spki', format: 'der' });
const idBytes = (pub) => crypto.createHash('sha256').update(pub).digest().subarray(0, 16);
// 확장 ID: 공개 키 해시의 앞 16바이트를 a~p로 적은 것. manifest.json의 key에서도 같은 값이 나온다
const extensionId = (pub) => idBytes(pub).toString('hex').replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));

function buildCrx(zip, pem) {
  const pub = der(pem), signed = field(1, idBytes(pub));
  const sig = crypto.sign('sha256', Buffer.concat([Buffer.from('CRX3 SignedData\0'), le32(signed.length), signed, zip]), pem);
  const head = Buffer.concat([field(2, Buffer.concat([field(1, pub), field(2, sig)])), field(10000, signed)]);
  return Buffer.concat([Buffer.from('Cr24'), le32(3), le32(head.length), head, zip]);
}
module.exports = { buildCrx, extensionId };
if (require.main === module) {
  const [zip, pem, out] = process.argv.slice(2), key = fs.readFileSync(pem, 'utf8');
  fs.writeFileSync(out, buildCrx(fs.readFileSync(zip), key));
  console.log(extensionId(der(key)));
}
