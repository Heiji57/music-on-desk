// Chrome·Edge가 띄우는 중계(Windows). ythost.js와 같은 일을 한다: 확장이 준 바이트를 앱에, 앱이 준 것을 확장에 그대로 넘긴다
using System;
using System.IO;
using System.IO.Pipes;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

static class YtHost {
  // frame.js의 endpoint와 같은 이름: 사용자 이름의 SHA-256 앞 12자
  static string PipeName() {
    using (SHA256 sha = SHA256.Create()) {
      StringBuilder hex = new StringBuilder();
      foreach (byte b in sha.ComputeHash(Encoding.UTF8.GetBytes(Environment.UserName))) hex.Append(b.ToString("x2"));
      return "music-on-desk-" + hex.ToString().Substring(0, 12);
    }
  }
  static void Copy(Stream from, Stream to) {
    byte[] buf = new byte[65536];
    int n;
    try { while ((n = from.Read(buf, 0, buf.Length)) > 0) { to.Write(buf, 0, n); to.Flush(); } }
    catch (IOException) { }
    catch (ObjectDisposedException) { }
  }
  static int Main() {
    // Asynchronous가 아니면 한쪽이 읽는 동안 다른 쪽이 쓰지 못한다
    NamedPipeClientStream app = new NamedPipeClientStream(".", PipeName(), PipeDirection.InOut, PipeOptions.Asynchronous);
    try { app.Connect(2000); } catch (Exception) { return 1; } // 앱이 꺼져 있다. 확장이 잠시 뒤 다시 띄운다
    Stream input = Console.OpenStandardInput(), output = Console.OpenStandardOutput();
    Thread up = new Thread(delegate() { Copy(input, app); Environment.Exit(0); });
    up.IsBackground = true;
    up.Start();
    Copy(app, output);
    return 0;
  }
}
