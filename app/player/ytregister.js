// Chrome(과 Edge)이 확장의 부름에 띄울 중계(ythost)를 찾을 수 있게 적어 둔다. rpm은 설치할 때 /etc에 적어 두므로 손대지 않는다
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build: compile } = require('./smtc');

const HOST = 'io.github.music_on_desk';
const EXT_ID = 'pfbnnoeglncbcfhabdgppbjhebhmfjbl'; // extension/manifest.json의 key에서 나온 확장 ID
const SYSTEM = `/etc/opt/chrome/native-messaging-hosts/${HOST}.json`;

const card = (exe) => JSON.stringify({ name: HOST, description: 'music on desk', path: exe, type: 'stdio', allowed_origins: [`chrome-extension://${EXT_ID}/`] }, null, 2) + '\n';
function write(file, text, mode) {
  try { if (fs.readFileSync(file, 'utf8') === text) return; } catch { /* 아직 없음 */ }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  if (mode) fs.chmodSync(file, mode);
}
const exec = (cmd, args) => new Promise((ok, no) => execFile(cmd, args, { windowsHide: true, timeout: 10000 }, (e) => (e ? no(e) : ok())));
const quote = (s) => `'${s.replace(/'/g, `'\\''`)}'`;

// deps: userData, 시험용: platform, home, system, execPath, appDir, build, run. 돌려주는 값: system(rpm이 해 둠), user(여기서 함), skipped
async function register({ userData, platform = process.platform, home = os.homedir(), system = SYSTEM, execPath = process.execPath, appDir = path.join(__dirname, '..'), build = compile, run = exec }) {
  if (platform === 'win32') { // Edge도 Chrome의 자리를 함께 찾는다. 관리자 권한은 필요 없다
    const exe = await build(userData, { source: path.join(appDir, 'player', 'ythost.cs'), name: 'ythost', refs: [] }), file = path.join(userData, HOST + '.json');
    write(file, card(exe));
    await run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), ['add', `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST}`, '/ve', '/t', 'REG_SZ', '/d', file, '/f']);
    return 'user';
  }
  if (platform !== 'linux') return 'skipped';
  if (fs.existsSync(system)) return 'system';
  const chrome = path.join(home, '.config', 'google-chrome');
  if (!fs.existsSync(chrome)) return 'skipped';
  const sh = path.join(userData, 'ythost');
  write(sh, `#!/bin/sh\n# music on desk가 만든 파일: Chrome 확장과 앱을 잇는다\nELECTRON_RUN_AS_NODE=1 exec ${quote(execPath)} ${quote(path.join(appDir, 'player', 'ythost.js'))} "$@"\n`, 0o755);
  write(path.join(chrome, 'NativeMessagingHosts', HOST + '.json'), card(sh));
  return 'user';
}
module.exports = { register, EXT_ID, HOST };
