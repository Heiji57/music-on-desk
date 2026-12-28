# YouTube Music 다음 곡 · 플레이리스트 · 기본 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chrome 확장으로 YouTube Music의 다음 곡과 플레이리스트를 보고 눌러 재생하며, 기본 앱을 고르고 아이콘으로 언제나 전환한다.

**Architecture:** 확장의 `adapter.js`만 YouTube Music 내부를 알고, 고정 규격 메시지를 Native Messaging → 중계 → 소켓으로 앱의 `ytlink.js`에 보낸다. `ytbridge.js`가 확장과 기존 연결(MPRIS/SMTC) 중 하나를 골라 `YtMusicPlayer`에 넘긴다. `다음 재생`은 id가 `queue`인 플레이리스트로 다뤄 기존 목록 화면을 그대로 쓴다.

**Tech Stack:** Electron 45.7.0, Node 내장 모듈, Chrome Manifest V3, C#(.NET Framework 4 csc), rpmbuild. 새 npm 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-28-ytmusic-lists-design.md`

## Global Constraints

- 내부 이름(`#queue`, `SET_INDEX`, `FEmusic_…`, `…Renderer`)은 `extension/adapter.js`와 그 시험에만 쓴다.
- 확장 권한: `nativeMessaging`, `alarms`(재연결용, 설치 경고 없음), 사이트는 `https://music.youtube.com/*`만.
- 규격 버전 `protocol: 1`. 요청 제한 시간 10초. 프레임 최대 4MB. Native Messaging 호스트 이름 `io.github.music_on_desk`.
- 확장이 없거나 깨져도 재생·멈춤·이전·다음은 기존 연결로 된다.
- 서명 개인 키는 저장소에 넣지 않는다.
- 문구와 주석은 한국어, 기존 코드 모양(빽빽한 한 줄 스타일, 의존성 주입 `deps`)을 따른다.
- 시험은 `node test/x.js` 꼴로 추가하고 `package.json`의 `test`에 잇는다. 기존 시험은 모두 통과해야 한다(Task 1에서 뜻이 바뀐 두 줄 제외).
- 커밋은 이 브랜치에만 하고 push하지 않는다.

## Review Focus

1. 목록을 본 뒤 대기열이 바뀐 상태에서 누름 → 누른 그 곡이 나오거나, 재생하지 않고 새 목록을 보여 준다. (Task 2)
2. 대기열에 같은 곡이 두 번 있음 → 누른 자리의 곡이 나온다. (Task 2)
3. YouTube Music 탭이 두 개 → 재생 중인 탭을 조종한다. (Task 4)
4. 앱이나 Chrome을 껐다 켬 → 사용자가 하는 일 없이 다시 연결된다. (Task 3, 4)
5. 목록을 받는 중에 아이콘으로 전환 → 다른 쪽 목록이 보이거나 다른 쪽에서 재생되지 않는다. (Task 6)

---

### Task 1: 기본 앱과 아이콘 전환

**Files:**
- Modify: `app/player/hub.js`, `app/main.js` (`DEFAULTS`, `VALID`, `createPlayer`, `registerIpc`), `app/renderer/components.js` (`srcMark`, `MSG`, `miniBar`/카드의 메시지 화면, `settings`), `app/renderer/app.js` (`acts.action`)
- Create: `app/player/ytopen.js`, `app/test/hub.js`
- Test: `app/test/hub.js`, `app/test/smoke.js`

**Interfaces:**
- Produces: `new Hub(main, ytm, commands, { preferred })`, `hub.setPreferred('spotify'|'ytmusic')`; 설정 `defaultSource`; YouTube Music에 곡이 없을 때 상태 `{ source: 'ytmusic', status: 'ytoff', track: null, playing: false }`; `state.sources`는 항상 `['spotify','ytmusic']`, `state.ytmOn: boolean`; 명령 `openYtm`; `openYtm(deps): Promise<void>` (`deps: { platform, home, exists, list, run, openExternal }`)

- [ ] **Step 1:** `app/test/hub.js`에 실패하는 시험을 쓴다. `EventEmitter`로 만든 가짜 `main`·`ytm`을 쓰고 이름과 단언은 다음과 같다.
  - 기본 앱이 ytmusic이고 둘 다 쉼 → `state().source === 'ytmusic'`, `status === 'ytoff'`
  - 기본 앱이 spotify → `state().source === 'spotify'`
  - ytm 없이 `source('ytmusic')` → 던지지 않고 `status === 'ytoff'`, `main`에 멈춤 명령이 가지 않음
  - 그 뒤 Spotify가 재생 시작 → `source === 'spotify'`
  - 기본 앱 ytmusic, Spotify 재생 후 일시정지 → `spotify` 유지
  - 기본 앱 spotify, 보던 ytm의 곡이 사라짐 → `spotify`; 기본 앱 ytmusic, Spotify `track: null` → `ytoff`
  - 둘 다 쉴 때 `setPreferred('ytmusic')` → 바로 바뀜; Spotify 재생 중이면 그대로
  - `ytoff`에서 `toggle()` → `!YouTube Music 앱에서 곡을 틀어 주세요`
- [ ] **Step 2:** `cd app && node test/hub.js` → FAIL
- [ ] **Step 3:** `hub.js`에 구현한다. `changed()` 끝의 `if (!this.ytm.present) this.cur = 'main'`을 "보던 쪽에 곡이 없고 다른 쪽이 재생 중이 아니며 `manual`이 아니면 `preferred`로"로 바꾼다. 가짜 플레이어(`demo`)는 곡이 없는 것으로 친다.
- [ ] **Step 4:** `ytopen.js`: Linux는 `~/.local/share/applications/chrome-cinhimbnkkaeohfgghhklpknlkffjgod-*.desktop`이 있으면 `gio launch <파일>`, 없으면 `google-chrome https://music.youtube.com`, 실패하면 `openExternal`. Windows는 `openExternal`. 세 경로를 `test/hub.js`에서 가짜 `deps`로 확인한다.
- [ ] **Step 5:** 화면. `srcMark`는 항상 버튼이고 메시지 화면(로그인, 기기 없음, `ytoff`)에도 나온다. `MSG.ytoff`: 제목 `YouTube Music이 꺼져 있어요`, 설명 `열어서 곡을 틀면 여기에 보여요`, 버튼 `YouTube Music 열기`, 아이콘 `ytm`. 설정의 `계정` 위에 `seg('기본 앱', 'defaultSource', [['spotify','Spotify'],['ytmusic','YouTube Music']])`. 설정이 바뀌면 `player.setPreferred(b)`.
- [ ] **Step 6:** `smoke.js`: "YouTube Music이 없으면 조종할 곳을 바꾸는 버튼이 없음"과 "앱이 꺼지면 바꾸는 버튼이 사라짐"을 "버튼이 있고 누르면 `YouTube Music 열기`가 보임"으로 고치고, 설정에서 기본 앱을 바꾸면 저장되는 시험을 더한다.
- [ ] **Step 7:** `cd app && npm install && npm test` → 모두 PASS
- [ ] **Step 8:** Commit `기본 앱 설정을 추가하고 아이콘으로 언제나 전환`

### Task 2: 페이지 내부를 읽는 adapter

**Files:** Create: `extension/adapter.js`, `app/test/ytadapter.js`, `app/test/fixtures/ytm.js`

**Interfaces:**
- Produces: `createAdapter(win)` →
  - `can(): { queue, playQueue, lists, playList }`
  - `state(): { track: Track|null, playing, positionMs }`
  - `queue(): { index, items: Track[] }`
  - `lists(): Promise<{ id, name, count, cover, liked }[]>`
  - `listTracks(listId): Promise<Track[]>`
  - `playQueue({ index, trackId }): { ok: boolean }`, `playList({ listId, trackId }): void`
  - `play()`, `pause()`, `next()`, `prev()`, `seek(ms)`, `subscribe(fn): () => void`
  - `Track = { id, title, artist, durationMs, cover }`
- Node 시험을 위해 `if (typeof module !== 'undefined') module.exports = { createAdapter }`

- [ ] **Step 1:** 고정 자료를 만든다. 실제 형태에 **가짜 곡 이름**만 넣는다: 두 항목 종류가 섞인 대기열, 플레이리스트 3개(`VLLM`, `VLPL…` `139곡`, `VLSS…`), 100곡 + `continuationItemRenderer.continuationEndpoint.continuationCommand.token` + 나머지 39곡, 재생할 수 없는 행 1개(`playlistItemData` 없음).
- [ ] **Step 2:** 실패하는 시험:
  - `queue()`가 두 항목 종류를 모두 읽음; 길이 `'4:05'` → `245000`, `'1:02:03'` → `3723000`
  - `selectedItemIndex`가 옛 값이어도 재생 중 영상 ID로 위치를 찾음; `counterpart`의 ID로 재생 중이어도 찾음
  - `lists()`가 `VLSS`를 빼고 `VL`을 뗀 id를 주며 `LM`은 `liked: true`, `count: 139`; 개수가 없으면 `count: null`
  - `listTracks()`가 이어받아 138곡 반환(재생할 수 없는 행 제외), `/music/get_queue`를 부르지 않음
  - `playQueue({ index: 2, trackId })`가 `SET_INDEX` 2를 보냄; 같은 곡이 2·5번에 있고 5를 누르면 5; 곡이 4로 밀렸으면 4; 없으면 `{ ok: false }`이고 명령 없음
  - `playList`가 `{ watchEndpoint: { videoId, playlistId } }` 두 값만 넘김
  - `#queue`가 없으면 `can().queue === false`, `can().lists === true`; `networkManager`가 없으면 반대
- [ ] **Step 3:** `node test/ytadapter.js` → FAIL
- [ ] **Step 4:** 구현한다. 이어받기는 같은 토큰이 다시 오거나 5000곡이면 멈춘다. `playQueue`와 `playList`는 700ms 뒤 재생 중이 아니면 `playVideo()`를 부른다. `subscribe`는 저장소 구독, `onStateChange`, `video`의 `seeked`·`durationchange`를 묶고 100ms로 모은다.
- [ ] **Step 5:** `node test/ytadapter.js` → PASS
- [ ] **Step 6:** Commit `YouTube Music 페이지를 읽는 어댑터 추가`

### Task 3: 앱 쪽 연결과 중계

**Files:** Create: `app/player/frame.js`, `app/player/ytlink.js`, `app/player/ythost.js`, `app/player/ythost.cs`, `app/test/ytlink.js`

**Interfaces:**
- Produces:
  - `frame.encode(obj): Buffer`, `frame.decoder(onMessage, onError): (chunk) => void` (4바이트 LE 길이 + JSON)
  - `endpoint({ platform, env, user }): string` → Linux `$XDG_RUNTIME_DIR/music-on-desk.sock`(없으면 `~/.config/music-on-desk/link.sock`), Windows `\\.\pipe\music-on-desk-<사용자 이름 SHA-256 앞 12자>`
  - `class YtLink extends EventEmitter`: `start()`, `stop()`, `send(cmd, arg)`, `request(cmd, args): Promise`, 이벤트 `state`(기존 세션 모양 + `id`)·`thumb`·`queue`·`link`, 속성 `status: 'none'|'ok'|'old'`, `can`, `items`, `index`
- Consumes: `ytmpris.js`의 `readArt`를 내보내 커버에 쓴다. 주소가 `*.ytimg.com`·`*.googleusercontent.com`일 때만.

- [ ] **Step 1:** 실패하는 시험(실제 소켓과 `ythost.js` 자식 프로세스 사용): 나뉘거나 붙어 온 프레임 해석; 4MB 초과면 연결 끊음; `hello` 후 `status === 'ok'`; `protocol: 2`면 `'old'`이고 `can`이 모두 false; 요청 응답 짝 맞춤; 시간 초과(시험에서는 50ms 주입)와 끊김에서 `!YouTube Music이 응답하지 않아요`; 끊기면 `state` null; 다시 붙으면 복구; 앞서 비정상 종료로 남은 소켓 파일이 있어도 시작; 소켓 권한 0600; 모르는 메시지와 잘못된 형식은 버림; `ythost.js`가 바이트를 양방향으로 그대로 전달하고 앱이 없으면 바로 종료
- [ ] **Step 2:** `node test/ytlink.js` → FAIL
- [ ] **Step 3:** 구현한다. 중계 두 개는 내용을 해석하지 않는다. `ythost.cs`는 `Console.OpenStandardInput/Output` 스트림과 `NamedPipeClientStream`(연결 2초)을 두 스레드로 잇고, 파이프 이름을 첫 줄 설정 파일이 아니라 `ythost.js`와 같은 규칙으로 계산한다.
- [ ] **Step 4:** `node test/ytlink.js` → PASS
- [ ] **Step 5:** Commit `확장과 앱을 잇는 연결부 추가`

### Task 4: 확장 묶음

**Files:** Create: `extension/manifest.json`, `extension/content.js`, `extension/worker.js`, `extension/icon128.png`(`app/assets/app.png`를 128px로), `release/crx.js`, `app/test/ytext.js`

**Interfaces:**
- Consumes: `createAdapter` (Task 2), 규격 메시지 (Task 3)
- Produces: `worker.js`의 `pickTab(tabs: Map<id, { playing, at }>): id|null`; `node release/crx.js <zip> <pem> <out.crx>`; `extensionId(publicKeyDer): string`; `manifest.json`의 고정 `key`

- [ ] **Step 1:** 키를 한 번 만든다: `~/.config/music-on-desk-release/extension.pem` (RSA 2048, 0600). 있으면 다시 쓴다. 공개 키만 `manifest.json`의 `key`에 넣는다.
- [ ] **Step 2:** 실패하는 시험: `pickTab`이 재생 중인 탭 → 마지막에 쓴 탭 순으로 고르고 빈 목록이면 null; 가짜 `chrome`으로 재생 중인 탭에만 명령이 감; 네이티브 연결이 끊기면 `alarms`로 30초마다 다시 시도하고 연결되면 `hello`·`state`·`queue`를 다시 보냄; 탭이 모두 닫히면 시도를 멈춤; manifest 권한이 정확히 `['nativeMessaging','alarms']`이고 사이트가 `https://music.youtube.com/*` 하나; `crx.js` 결과의 서명을 공개 키로 검증하고 ID가 `extensionId`와 같음
- [ ] **Step 3:** `node test/ytext.js` → FAIL
- [ ] **Step 4:** 구현한다. `adapter.js`와 시작 코드는 `"world": "MAIN"`, `content.js`는 격리된 쪽에서 `window.postMessage`(같은 origin, 표식 `mod:1`)로 잇는다. `minimum_chrome_version: "111"`. CRX3 서명 대상은 `"CRX3 SignedData\0"` + LE32 길이 + signed_header_data + zip.
- [ ] **Step 5:** `node test/ytext.js` → PASS
- [ ] **Step 6:** Commit `Chrome 확장 추가`

### Task 5: 연결 고르기와 목록 명령

**Files:**
- Create: `app/player/ytbridge.js`, `app/test/ytbridge.js`
- Modify: `app/player/ytmusic.js`, `app/player/hub.js`, `app/main.js`

**Interfaces:**
- Consumes: `YtLink` (Task 3), `Hub` (Task 1)
- Produces: `new YtBridge({ link, fallback })`는 기존 bridge 모양 + `setAnyChrome`; `YtMusicPlayer`의 `playlists()`, `playlistTracks(id)`, `nextTracks()`, `upNext()`, `playList(id, index, posMs, trackId)`; 상태에 `can.lists`, `can.queue`, `link`, `queueRev`, `context.listId`(`'queue'`); 목록 `{ id: 'queue', name: '다음 재생', count, cover, own: false }`이 맨 앞

- [ ] **Step 1:** 실패하는 시험: 확장이 연결되면 `*.instance123`·`Chrome._crx_…` 세션을 무시; Firefox가 재생 중이고 확장 쪽이 쉬면 Firefox; 확장이 끊기면 기존 연결의 마지막 상태로 돌아감; 명령은 지금 고른 쪽으로 감; `playlistTracks('queue')`는 지금 곡부터; `playList('queue', i, _, id)` → 원래 대기열 번호로 `playQueue`; 다른 id → `playList`; `playQueue`가 `ok: false`면 `!목록이 바뀌었어요. 다시 눌러 주세요`; `can.lists`가 false면 `!YouTube Music이 바뀌어 목록을 읽지 못해요`; `Hub`가 ytm을 볼 때 확장이 있으면 목록 명령을 ytm으로, 없으면 지금처럼 Spotify로 보냄; `add`·`like`·`search`는 바뀌지 않음
- [ ] **Step 2:** `node test/ytbridge.js` → FAIL
- [ ] **Step 3:** 구현한다. `feed`의 곡 id는 `sess.id || 기존 방식`. YouTube Music 곡을 틀 때 Spotify가 재생 중이면 Spotify를 멈춘다(`toSpotify`의 반대).
- [ ] **Step 4:** `node test/ytbridge.js && node test/hub.js && node test/ytmusic.js && node test/ytmpris.js` → PASS
- [ ] **Step 5:** Commit `YouTube Music 목록과 다음 곡을 플레이어에 연결`

### Task 6: 목록 화면

**Files:** Modify: `app/renderer/app.js`, `app/renderer/components.js`, `app/renderer/index.html`(`img-src`에 `https://*.ytimg.com https://*.googleusercontent.com`), `app/test/smoke.js`

**Interfaces:** Consumes: Task 5의 상태와 목록

- [ ] **Step 1:** `smoke.js`에 실패하는 시험: YouTube Music에서 커버에 올리면 `.bar-pan`이 열리고 첫 목록이 `다음 재생`; 곡을 누르면 그 id로 `playQueue`; 플레이리스트를 누르면 재생되고 `다음 재생`을 누르면 재생 없이 열리기만 함; 정렬·담기·삭제·끌기·`멜론에서 가져오기`가 없음; `count: null`이면 개수를 비움; 곡이 바뀌면(`queueRev`) 열린 `다음 재생`이 새로 그려짐; 늦게 온 YouTube Music 목록이 전환 뒤 Spotify 화면에 나타나지 않음; `can.lists: false`면 `YouTube Music이 바뀌어 목록을 읽지 못해요`; 확장이 없으면 지금과 같음
- [ ] **Step 2:** `npm test` → 새 시험만 FAIL
- [ ] **Step 3:** 구현한다. `source`가 바뀌면 `ui.lists·list·tracks·panList·panTracks·panOrder·panReal`과 `panCache`를 비우고 `listSeq`·`openSeq`를 올린다. YouTube Music일 때 정렬은 `S.trackSort` 대신 `'default'`. 목록 머리의 `LOGO`는 출처에 맞는 아이콘으로 바꾼다.
- [ ] **Step 4:** 설정의 YouTube Music 줄: 확장 연결됨 `확장 연결됨 · 다음 곡과 플레이리스트를 볼 수 있어요`, 없음 `다음 곡과 플레이리스트를 보려면 Chrome 확장이 필요해요`, 버전 다름 `확장을 새 버전으로 바꿔 주세요`.
- [ ] **Step 5:** `npm test` → 모두 PASS. `test/shots`의 그림으로 바와 카드를 눈으로 확인한다.
- [ ] **Step 6:** Commit `YouTube Music 다음 곡과 플레이리스트 화면 추가`

### Task 7: 확장 연결 등록 (Windows, Linux tar.gz)

**Files:** Create: `app/player/ytregister.js`, `app/test/ytregister.js`; Modify: `app/player/smtc.js`(`build`를 소스·이름을 받게), `app/main.js`

**Interfaces:** Produces: `register(deps): Promise<'system'|'user'|'skipped'>` (`deps: { platform, home, userData, execPath, appDir, run, fs, build }`), `build(dir, { source, name, refs })`

- [ ] **Step 1:** 실패하는 시험: Windows에서 manifest의 `path`가 만든 exe, `allowed_origins`가 우리 ID 하나, `reg.exe add HKCU\Software\Google\Chrome\NativeMessagingHosts\io.github.music_on_desk /ve /t REG_SZ /d <파일> /f` 실행; 값이 같으면 다시 쓰지 않음; Linux에 `/etc/opt/chrome/native-messaging-hosts/io.github.music_on_desk.json`이 있으면 `'system'`이고 쓰지 않음; 없으면 `~/.config/google-chrome/NativeMessagingHosts/`에 쓰고 실행 스크립트는 0755; Chrome 폴더가 없으면 `'skipped'`; 실패해도 앱은 켜짐; 공백과 한글이 든 경로 처리
- [ ] **Step 2:** `node test/ytregister.js` → FAIL → 구현 → PASS
- [ ] **Step 3:** `node test/ytmusic.js` → PASS (`build` 변경 확인)
- [ ] **Step 4:** Commit `Windows와 Linux에서 확장 연결 등록`

### Task 8: 배포와 문서

**Files:** Modify: `release.sh`, `release/music-on-desk.spec`, `release/{fedora,linux,windows}.txt`, `README.md`, `CHANGELOG.md`, `app/package.json`(`test`)

- [ ] **Step 1:** `release.sh`: `extension` 폴더를 두 꾸러미에 넣는다. `EXT_KEY`(기본 `~/.config/music-on-desk-release/extension.pem`)가 있으면 crx를 만들고, 없으면 `서명 키가 없어 확장을 뺀 rpm을 만듭니다`를 알리고 계속한다.
- [ ] **Step 2:** spec에 crx, `/usr/share/google-chrome/extensions/<id>.json`(`external_crx`, `external_version`), `/etc/opt/chrome/native-messaging-hosts/io.github.music_on_desk.json`, 실행 스크립트 `/opt/music-on-desk/ythost`(`ELECTRON_RUN_AS_NODE=1`)를 넣는다.
- [ ] **Step 3:** `./release.sh` 후 `rpm -qpl dist/*.rpm`에 네 파일이 있고, `rpm2cpio`로 푼 crx의 ID가 json 파일 이름과 같으며, 꾸러미에 `.pem`이 없는지 확인한다. `EXT_KEY=/없음 ./release.sh`도 성공해야 한다.
- [ ] **Step 4:** 문서: Fedora(설치 후 Chrome 다시 시작), Windows·tar.gz(확장 폴더 추가 방법), 기본 앱, 되는 것과 안 되는 것, 확장이 읽는 범위, 내부가 바뀌면 `extension/adapter.js`를 고친다는 안내, Windows는 **시험 중**.
- [ ] **Step 5:** `npm test` → 모두 PASS. Commit `확장을 배포에 포함하고 안내 추가`

### Task 9: 실제 확인

- [ ] **Step 1:** 사용자에게 알리고, 새 rpm 설치(`sudo` 필요)와 Chrome 다시 시작을 부탁한다.
- [ ] **Step 2:** 설정에 `확장 연결됨`이 나오는지, 다음 곡·플레이리스트 보기와 눌러 재생, 좋아요 목록과 긴 플레이리스트가 YouTube Music 화면과 같은 곡 수로 보이는지, 다른 사이트의 소리가 섞이지 않는지 본다.
- [ ] **Step 3:** YouTube Music 창을 최소화한 채 눌러 재생한다. 막히면 `YouTube Music 창을 한 번 눌러 주세요`를 보여 주도록 고친다.
- [ ] **Step 4:** 앱만, Chrome만 각각 껐다 켜서 30초 안에 다시 연결되는지 본다.
- [ ] **Step 5:** Windows PC에서 zip으로 같은 확인을 한다. 확인할 PC가 없으면 README의 **시험 중**을 유지하고 그대로 보고한다.
