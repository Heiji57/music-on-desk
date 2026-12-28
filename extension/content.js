// 페이지와 확장 뒤쪽(worker.js) 사이를 잇는다. 뒤쪽은 쉬었다 깨어나므로 끊기면 다시 붙는다
function startContent(win, chrome, delay = 1000) {
  let port = null;
  function join() {
    if (!chrome.runtime?.id) return; // 확장이 지워졌거나 새로 깔렸다. 페이지를 새로 고치면 다시 붙는다
    const p = port = chrome.runtime.connect({ name: 'ytm' });
    p.onMessage.addListener((m) => win.postMessage({ mod: 1, to: 'page', m }, win.location.origin));
    p.onDisconnect.addListener(() => { if (port === p) { port = null; win.setTimeout(join, delay); } });
    win.postMessage({ mod: 1, to: 'page', m: { cmd: 'sync' } }, win.location.origin); // 처음부터 다시 알려 달라고 한다
  }
  win.addEventListener('message', (e) => {
    if (e.source !== win || e.data?.mod !== 1 || e.data.to !== 'ext') return;
    try { port?.postMessage(e.data.m); } catch { /* 막 끊겼다. 다시 붙으면 처음부터 온다 */ }
  });
  join();
}
if (typeof window === 'undefined') module.exports = { startContent };
else startContent(window, chrome);
