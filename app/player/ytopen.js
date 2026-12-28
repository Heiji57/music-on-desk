// YouTube Music을 연다. 리눅스는 설치해 둔 YouTube Music 앱 → Chrome → 기본 브라우저 순, Windows는 기본 브라우저
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const URL = 'https://music.youtube.com/';
const PWA = /^chrome-cinhimbnkkaeohfgghhklpknlkffjgod-.*\.desktop$/; // Chrome이 설치한 YouTube Music 앱의 바로가기

// 켜진 것이 확인되면 끝낸다. 브라우저는 꺼질 때까지 끝나지 않으므로 잠깐만 지켜본다
function run(cmd, args, ms = 1500) {
  return new Promise((ok, no) => {
    const c = spawn(cmd, args, { detached: true, stdio: 'ignore' }), t = setTimeout(ok, ms);
    c.on('error', (e) => { clearTimeout(t); no(e); });
    c.on('exit', (code) => { clearTimeout(t); code ? no(new Error(`${cmd} 종료 ${code}`)) : ok(); });
    c.unref();
  });
}
// deps: openExternal(url), 시험용: platform, data(바로가기가 있는 폴더), list(폴더) → 파일 이름들, run
async function openYtm(deps) {
  const go = deps.run || run;
  if ((deps.platform || process.platform) === 'linux') {
    const dir = path.join(deps.data || process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'applications');
    const file = (await (deps.list || fs.promises.readdir)(dir).catch(() => [])).find((f) => PWA.test(f));
    if (file) try { return await go('gio', ['launch', path.join(dir, file)]); } catch (e) { console.error('YouTube Music 열기', e.message); }
    try { return await go('google-chrome', [URL]); } catch { /* Chrome이 없음 */ }
  }
  await deps.openExternal(URL);
}
module.exports = { openYtm };
