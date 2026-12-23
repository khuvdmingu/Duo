// 음성 주소 하나를 WebKit 으로 열어 재생할 수 있는지 한 줄로 알린다 (Actions 의 맥에서만): swift ogg.swift <주소>
import AppKit
import WebKit

final class Reply: NSObject, WKScriptMessageHandler {
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    print(m.body)
    exit(0)
  }
}

let app = NSApplication.shared
let config = WKWebViewConfiguration()
config.userContentController.add(Reply(), name: "r")
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 200, height: 200), configuration: config)
web.loadHTMLString("""
<script>
const say = (s) => webkit.messageHandlers.r.postMessage(s)
const a = new Audio('\(CommandLine.arguments[1])')
a.oncanplaythrough = () => say('재생할 수 있어요 (' + a.duration.toFixed(2) + '초)')
a.onerror = () => say('재생할 수 없어요 (오류 ' + a.error.code + ')')
a.load()
</script>
""", baseURL: URL(string: "https://khuvdmingu.github.io/"))
DispatchQueue.main.asyncAfter(deadline: .now() + 40) {
  print("40초 안에 답이 없어요")
  exit(0)
}
app.run()
