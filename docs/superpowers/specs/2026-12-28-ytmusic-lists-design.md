# YouTube Music 다음 곡 · 플레이리스트 · 기본 앱 설계

상태: 승인됨 (2026-12-28). 승인하면서 Windows 지원을 추가했고, 재생 시험 결과를 반영했다

## 왜 하나

YouTube Music을 듣는 동안에는 현재 곡만 보인다. 다음 곡과 플레이리스트는 Spotify 것만 볼 수 있다.
앱이 받는 재생 정보(MPRIS)에 현재 곡밖에 없기 때문이다.

## 목표

1. YouTube Music의 **다음 곡**을 보고, 누르면 그 곡이 재생된다.
2. **내 YouTube Music 플레이리스트**와 그 안의 곡을 보고, 누르면 재생된다.
3. 설정에서 **기본 앱**(Spotify / YouTube Music)을 고른다.
4. Spotify·YouTube Music **아이콘을 누르면 항상** 다른 쪽으로 바뀐다.
5. Fedora에서 rpm을 설치하면 Chrome 확장까지 함께 설치된다.
6. **Windows**의 Chrome·Edge에서도 같은 기능을 쓴다. 확장은 처음 한 번 직접 추가한다.

하지 않는 것: YouTube Music의 좋아요·셔플·반복·음량·검색·담기·정렬, 플레이리스트 편집, Firefox용 확장, 웹스토어 등록.

있어서는 안 되는 것
- YouTube Music이 바뀌었다고 지금 되는 재생·멈춤·이전·다음까지 멈추는 것
- 쿠키나 로그인 정보가 페이지 밖으로 나가는 것
- 확장이 `music.youtube.com` 이외의 사이트를 읽는 것

## 검토한 방법

| 방법 | 장단점 | 결과 |
|---|---|---|
| A. 확장이 페이지 내부 데이터를 사용 | 추가 로그인이 없고 화면을 건드리지 않는다. 비공식이라 바뀔 수 있다 | **선택 (사용자 결정)** |
| B. 화면의 글자를 읽고 대신 클릭 | 단순하지만 듣던 창이 이동하고, 디자인만 바뀌어도 깨진다 | 제외 |
| C. 플레이리스트만 공식 API | 조회는 안정적이지만 Google 앱 등록과 로그인이 늘고 확장도 필요하다 | 제외 |

## 실제 페이지에서 확인한 것 (2026-12-28, 로그인된 Chrome, 읽기만 함)

- `#queue`의 저장소에서 곡 50개, 현재 위치(`selectedItemIndex`)를 읽었고 변경 구독(`subscribe`) 함수가 있다.
- 항목은 두 종류다: `playlistPanelVideoRenderer` 34개, `playlistPanelVideoWrapperRenderer` 16개. 둘 다 처리해야 한다.
- `ytmusic-app`의 `networkManager.fetch`로 `/browse` `FEmusic_liked_playlists`를 불러 플레이리스트 13개를 받았다. 제목과 그림이 모두 있다.
- `/browse` `VL<id>`는 한 번에 100곡까지 왔고 이어받기가 필요하다.
- `/music/get_queue`는 좋아요 목록에서 258곡 중 165곡만 줬다. **플레이리스트를 읽는 데 쓰지 않는다.**
- 목록에 적힌 곡 수보다 적게 오는 플레이리스트가 있다(182곡이라는데 이어받기를 끝까지 해도 46곡). YouTube Music이 재생할 수 없는 곡을 보내지 않는 것으로 보인다. 받은 뒤에는 실제로 받은 수를 보여 준다.
- 라디오(`RD…`)는 이어받다가 빈 응답으로 끝난다.
- `VLSS…`(나중에 들을 에피소드)는 곡 목록이 아니므로 뺀다.

재생 시험 (사용자 승인 후 실행)
- 대기열에 `{ type: 'SET_INDEX', payload: 번호 }`를 보내면 그 곡으로 넘어간다. 새로 연 탭에서는 `playVideo()`를 한 번 더 불러야 소리가 났다.
- 플레이리스트는 `ytmusic-app.handleNavigationEndpoint({ watchEndpoint: { videoId, playlistId } })`로 재생된다. 대기열도 그 플레이리스트로 바뀐다. 응답에 든 이동 정보를 그대로 넘기면 대기열이 비므로 **두 값만 넘긴다.**
- 플레이리스트 재생 직후 `selectedItemIndex`는 옛 값이다. 현재 위치는 재생 중인 곡 ID로 찾고, 없을 때만 이 값을 쓴다.
- 긴 플레이리스트는 대기열에 일부(50여 곡)만 먼저 들어온다.

**아직 확인하지 못한 것:** 창이 뒤에 있을 때 Chrome이 재생을 막는지, 그리고 Windows에서의 모든 동작.

## 구조

```
YouTube Music 페이지
  adapter.js   내부 이름을 아는 유일한 파일
     │  고정 규격
  content.js → worker.js          (extension/)
     │  Chrome Native Messaging
  ythost       받은 바이트를 그대로 중계 (Linux ythost.js, Windows ythost.cs)
     │  Linux 유닉스 소켓 / Windows 명명된 파이프
  ytlink.js    규격만 앎             (app/player/)
     │
  ytbridge.js  확장이 있으면 ytlink, 없으면 기존 연결 (Linux ytmpris, Windows smtc)
     │
  ytmusic.js → hub.js → 화면
```

### 추상화

- 내부 이름(`#queue`, `SET_INDEX`, `FEmusic_…`, `…Renderer`)은 `adapter.js`에만 쓴다. 다른 파일은 규격만 안다.
- 규격에는 버전이 있다. 앱과 확장의 버전이 맞지 않으면 목록 기능만 끈다.
- 기능을 따로 점검해 `can: { queue, playQueue, lists, playList }`로 알린다. 하나가 깨져도 나머지는 계속 된다.
- `ytlink`는 지금의 `Smtc`·`YtMpris`와 같은 모양(`state`·`thumb` 이벤트, `start`·`stop`·`send`)을 지킨다. 나중에 Firefox나 Windows용을 만들어도 화면 코드는 그대로 쓴다.

추상화로 YouTube Music의 변경 자체를 막을 수는 없다. 고칠 곳을 `adapter.js` 하나로 줄이고, 고칠 때까지 나머지가 동작하게 하는 것이 목적이다.

### 규격 v1

확장 → 앱
- `hello { protocol, version, can }`
- `state { track: { id, title, artist, durationMs, cover } | null, playing, positionMs }`
- `queue { index, items: [track] }` 바뀔 때만

앱 → 확장 (`id`를 붙여 보내고 `ok` 또는 `error`를 받는다. 제한 시간 10초)
- `play`, `pause`, `next`, `prev`, `seek { ms }`
- `lists`, `listTracks { listId }`
- `playQueue { index, trackId }`, `playList { listId, index, trackId }`

`playQueue`는 그 자리의 곡이 `trackId`와 다르면 가장 가까운 같은 곡을 찾고, 없으면 재생하지 않고 목록을 새로 보낸다.

### 안전

- 확장 권한은 `https://music.youtube.com/*`와 `nativeMessaging`뿐이다.
- Native Messaging은 우리 확장 ID만 허용한다. Linux 소켓은 `$XDG_RUNTIME_DIR` 아래 0600으로, Windows 파이프는 사용자마다 다른 이름으로 만든다.
- 양쪽 모두 정해진 명령만 받고 형식과 크기를 검사한다. 페이지에서 온 글자는 화면에 넣기 전에 기존 `esc`를 거친다.
- 커버는 `https:`이고 `ytimg.com`·`googleusercontent.com`인 주소만 받는다.
- 지금 화면은 Spotify 그림 주소만 허용하므로 `app/renderer/index.html`의 `img-src`에 이 두 곳을 더한다.

## 화면

- **커버에 마우스를 올렸을 때:** 지금 막아 둔 목록을 연다. 맨 위는 `다음 재생`, 그 아래는 내 YouTube Music 플레이리스트다. 처음에는 `다음 재생`이 열린다.
- **카드의 목록 버튼:** YouTube Music을 볼 때는 YouTube Music 플레이리스트를 연다. 담기·삭제·정렬·끌어서 순서 바꾸기는 숨긴다.
- **확장이 없을 때:** 목록 버튼은 지금처럼 Spotify 목록을 연다. 설정에 확장 연결 상태를 보여 준다.
- **YouTube Music에 곡이 없을 때:** `YouTube Music 열기` 버튼을 보여 준다. 설치한 YouTube Music 앱, Chrome, 기본 브라우저 순으로 연다.
- **목록을 못 읽을 때:** `YouTube Music이 바뀌어 목록을 읽지 못해요`. 빈 목록처럼 보이게 하지 않는다.

앞에서 받은 목록과 캐시는 Spotify와 YouTube Music을 따로 둔다. 전환 직후 다른 쪽 목록이 보이면 안 된다.

### 어느 쪽을 보여 주나

설정 `defaultSource`: `spotify`(처음 값) 또는 `ytmusic`

1. 앱을 켜면 기본 앱을 보여 준다.
2. 한쪽에서 재생을 시작하면 그쪽으로 넘어간다. (지금과 같음)
3. 아이콘을 누르면 바꾼다. 다음에 어느 쪽이든 재생을 시작할 때까지 유지한다. 듣던 곡은 멈추지 않는다.
4. 보던 쪽이 멈췄고 다른 쪽이 재생 중이면 그쪽을 보여 준다. (지금과 같음)
5. 잠깐 멈춘 곡은 그대로 보여 준다. 보던 쪽이 꺼져 곡이 없어지면 기본 앱으로 돌아간다.

기본 앱이 YouTube Music이면 Spotify에 로그인하지 않았어도 가짜 곡 대신 `YouTube Music 열기`를 보여 준다.

확장이 연결된 동안에는 Chrome 계열이 운영체제에 알려 주는 재생 정보를 쓰지 않는다. 그래서 다른 사이트의 소리가 YouTube Music으로 보이지 않는다. Firefox와 전용 앱의 것은 그대로 쓴다. YouTube Music 탭이 여럿이면 재생 중인 탭, 없으면 마지막에 쓴 탭을 고른다.

## rpm

- 확장: `/opt/music-on-desk/extension.crx`와 `/usr/share/google-chrome/extensions/<확장 ID>.json`
- Native Messaging: `/etc/opt/chrome/native-messaging-hosts/<이름>.json`과 실행 파일. Node를 따로 요구하지 않도록 앱의 Electron을 Node로 실행한다.
- 서명 키가 확장 ID를 정한다. **개인 키는 저장소에 넣지 않고** 배포하는 사람이 보관한다. 키 없이 빌드하면 확장을 뺀 rpm을 만들고 그 사실을 알린다.
- rpm을 지우면 이 파일들도 지워진다.
- 설치 뒤 Chrome을 한 번 다시 시작해야 한다. 안내문과 README에 적는다.

## Windows

- Chrome은 Windows에서 웹스토어 밖의 확장을 자동으로 설치하지 못하게 한다. 그래서 zip에 `extension` 폴더를 넣고, 사용자가 `chrome://extensions`(Edge는 `edge://extensions`)에서 개발자 모드를 켜고 **압축해제된 확장 프로그램을 로드**로 한 번 추가한다. 웹스토어 등록은 개발자 계정이 필요해 이번에는 하지 않는다.
- `manifest.json`의 `key`로 확장 ID를 rpm과 같게 고정한다.
- 중계는 지금의 `smtc.cs`처럼 Windows에 든 C# 컴파일러로 처음 한 번 만든다.
- 앱이 켜질 때 `HKCU\Software\Google\Chrome\NativeMessagingHosts`에 등록한다. 관리자 권한이 필요 없고 Edge도 이 위치를 함께 찾는다.
- 확장이 연결되면 앱으로 설치하지 않은 브라우저 탭도 연결된다.
- Linux tar.gz도 같은 방법(폴더 추가, 앱이 켜질 때 사용자 폴더에 등록)으로 쓴다.
- 이 작업 환경에는 Windows가 없다. 실제 Windows에서 확인하기 전까지 README에 **시험 중**으로 적는다.

## 시험

- `adapter.js`: 실제 응답과 같은 형태에 가짜 곡을 넣은 자료로 시험한다. 두 항목 종류, 빈 대기열, 이름이 없어진 경우를 포함한다.
- `ytlink`·`ythost`: 연결, 끊김, 재연결, 시간 초과, 잘못된 메시지, 버전 불일치
- `hub`: 위의 다섯 규칙과 설정 변경
- 화면: 기존 `smoke.js`에 목록, 전환, 열기 버튼, 오류 문구 추가
- 기존 시험은 모두 그대로 통과해야 한다.
- 실제 확인: rpm 설치 → Chrome 재시작 → 다음 곡과 플레이리스트를 보고 눌러 재생. 재생 시험은 사용자에게 알리고 한다.

## 순서

1. 기본 앱과 아이콘 전환 (확장 없이도 쓸 수 있음)
2. 확장, 중계, 앱 연결
3. 목록 화면
4. Windows 등록과 중계, rpm, 안내문, README, 변경 내역
5. 실제 Chrome에서 확인

## 만드는 사람이 정할 것

파일 안의 함수 구성, 재연결 간격, `다음 재생`에 한 번에 보여 줄 곡 수, crx를 묶는 도구.
