// Build a second, disconnected file:// edition without altering Vite's Pages output.
import { readFileSync, writeFileSync } from 'node:fs'
const path = '/topium-manipulator-studio/'
const asset = (name) => readFileSync('dist/' + name.slice(path.length))
const html = readFileSync('dist/index.html', 'utf8')
const script = html.match(/<script [^>]*src="([^"]+\.js)"><\/script>/)
const style = html.match(/<link rel="stylesheet" [^>]*href="([^"]+\.css)">/)
if (!script || !style) throw Error('Expected one Vite entry and stylesheet')
const js = asset(script[1])
  .toString()
  .replace(/<\/script/gi, '<\\/script')
const css = asset(style[1])
  .toString()
  .replace(/url\(([^)]+)\)/g, (_, file) => {
    const name = file.replace(/["']/g, '')
    if (!name.startsWith(path)) throw Error('Unexpected nonlocal font')
    return 'url(data:font/' + name.split('.').pop() + ';base64,' + asset(name).toString('base64') + ')'
  })
const file = html
  .replace(script[0], () => '<script type="module">' + js + '</script>')
  .replace(style[0], () => '<style>' + css + '</style>')
const notices = readFileSync('dist/THIRD-PARTY-NOTICES.txt', 'utf8')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
const portable = file.replace(
  '</body>',
  () => '<pre hidden id="third-party-notices">' + notices + '</pre></body>',
)
writeFileSync('TOPIUM-Manipulator-Studio.html', portable)
writeFileSync('dist/TOPIUM-Manipulator-Studio.html', portable)
