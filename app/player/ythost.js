// Chrome이 띄우는 중계(리눅스). 확장이 표준 입력으로 준 바이트를 앱에, 앱이 준 것을 표준 출력으로 그대로 넘긴다. 내용은 보지 않는다. 맨 앞에 저를 띄운 브라우저의 프로세스 번호만 알린다
// 앱이 꺼져 있으면 바로 끝난다. 확장이 잠시 뒤 다시 띄운다. Windows에서는 ythost.cs가 같은 일을 한다
const net = require('node:net');
const { encode, endpoint } = require('./frame');

const app = net.connect(endpoint());
let up = false; // 한 번 붙은 뒤에 끊긴 것은 앱이 꺼진 것이다
app.on('error', () => process.exit(up ? 0 : 1));
app.on('connect', () => { up = true; app.write(encode({ t: 'relay', pid: process.ppid })); process.stdin.pipe(app); app.pipe(process.stdout, { end: false }); });
app.on('close', () => process.exit(0));
process.stdin.on('end', () => app.end());
process.stdin.on('error', () => process.exit(0));
process.stdout.on('error', () => process.exit(0));
