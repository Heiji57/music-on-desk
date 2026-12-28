// YouTube Music과 잇는 두 길을 하나로 묶는다: Chrome 확장(ytlink.js)과 운영체제가 알려 주는 재생 상태(리눅스 ytmpris.js, Windows smtc.js).
// 확장이 붙어 있으면 확장을 쓰고, 없거나 끊기면 기존 길로 돌아간다. 목록과 대기열은 확장에만 있다
const { EventEmitter } = require('node:events');

// 확장이 도는 브라우저가 운영체제에도 알려 주는 같은 곡(또는 다른 사이트의 소리). 확장이 있으면 볼 필요가 없다
const BROWSER = /\.instance\d+$|_crx_|music\.youtube\.com/i;

class YtBridge extends EventEmitter {
  constructor({ link, fallback }) {
    super();
    Object.assign(this, { link, fallback, sess: { link: null, back: null }, art: { link: null, back: null }, cur: 'back' });
    for (const [k, b] of [['link', link], ['back', fallback]]) {
      b?.on('state', (s) => { this.sess[k] = s; this.choose(k); });
      b?.on('thumb', (t) => { this.art[k] = t; if (this.cur === k) this.emit('thumb', t); });
    }
    link.on('link', () => { this.choose(); this.emit('link'); });
    link.on('queue', () => { if (this.cur === 'link') this.emit('queue'); });
  }
  start() { this.link.start(); this.fallback?.start(); }
  stop() { this.link.stop(); this.fallback?.stop(); }
  setAnyChrome(on) { this.fallback?.setAnyChrome?.(on); }
  // 확장의 상태: ok(붙음), old(버전이 다름), none
  get status() { return this.link.status; }
  // 지금 보여 주는 곡이 확장에서 온 것일 때만 목록을 쓸 수 있다
  get lists() { return this.cur === 'link' && this.link.status === 'ok' ? this.link : null; }

  async account() { return this.link.status === 'ok' ? this.link.request('account') : null; }

  choose(from) {
    const ok = this.link.status === 'ok', l = this.sess.link, b = ok && BROWSER.test(this.sess.back?.app || '') ? null : this.sess.back;
    const to = !ok ? 'back' : l?.status === 'Playing' ? 'link' : b?.status === 'Playing' ? 'back' : l || !b ? 'link' : 'back';
    const moved = to !== this.cur, s = to === 'link' ? l : b;
    this.cur = to;
    if (moved || from === to || s !== this.shown) { this.shown = s; this.emit('state', s); }
    if (moved && s) this.emit('thumb', this.art[to] || { b64: '' });
  }
  send(cmd, arg) {
    const b = this.cur === 'link' ? this.link : this.fallback;
    if (!b || !this.shown) throw new Error('!YouTube Music이 켜져 있지 않아요');
    b.send(cmd, arg);
  }
}
module.exports = { YtBridge };
