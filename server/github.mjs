// Single-user loopback companion. No access token is returned to the browser.
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const origin = 'http://127.0.0.1:4174'
const nonce = () => randomBytes(32).toString('hex')
export function companion(html, id, secret, send = fetch, slug = process.env.GITHUB_APP_SLUG) {
  const sessions = new Map()
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    function end(status, body = '', type = 'text/plain') {
      res.writeHead(status, { 'Content-Type': type })
      res.end(body)
    }
    function redirect(url) {
      res.setHeader('Location', url)
      end(303)
    }
    try {
      if (req.headers.host !== '127.0.0.1:4174' || !req.url.startsWith('/')) return end(403)
      const url = new URL(req.url, origin)
      if (url.origin !== origin) return end(403)
      const path = url.pathname
      const key = req.headers.cookie?.match(/(?:^|; *)grove=([a-f0-9]{64})(?:;|$)/)?.[1]
      const session = sessions.get(key)
      for (const [k, v] of sessions) if (v.until <= Date.now()) sessions.delete(k)
      if (path === '/' && req.method === 'GET') return end(200, html, 'text/html; charset=utf-8')
      if (path === '/install' && req.method === 'GET') {
        if (!sessions.has(key) || !session.token) return redirect('/?account=1')
        if (!slug || !/^[a-z0-9-]+$/i.test(slug)) return end(503, 'Configure GITHUB_APP_SLUG')
        return redirect('https://github.com/apps/' + slug + '/installations/new')
      }
      if (['/connected', '/setup', '/cancelled'].includes(path) && req.method === 'GET') {
        const cancelled = path === '/cancelled'
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'")
        return end(200, `<!doctype html><html lang="ja"><meta charset="utf-8">
          <title>Grovescope · GitHub</title><p>${cancelled ? '連携を完了できませんでした。' : 'GitHub の操作が終了しました。'}</p>
          <a href="/?account=1">Grovescope に戻る</a>
          <script>
            const channel = new BroadcastChannel('grovescope.github')
            channel.onmessage = event => { if (event.data === 'received') window.close() }
            channel.postMessage('${cancelled ? 'cancelled' : 'refresh'}')
          </script></html>`, 'text/html; charset=utf-8')
      }
      if (path === '/login' && req.method === 'POST' && req.headers.origin === origin) {
        sessions.delete(key)
        const state = nonce(), sid = nonce(), verifier = nonce()
        sessions.set(sid, { state, verifier, until: Date.now() + 600000 })
        res.setHeader('Set-Cookie', 'grove=' + sid + '; HttpOnly; SameSite=Lax; Path=/')
        return redirect('https://github.com/login/oauth/authorize?' + new URLSearchParams({
          client_id: id, state, code_challenge_method: 'S256',
          code_challenge: createHash('sha256').update(verifier).digest('base64url'), redirect_uri: origin + '/callback'
        }))
      }
      if (path === '/callback' && req.method === 'GET') {
        const code = url.searchParams.get('code')
        if (url.searchParams.has('error') && session?.state && session.state === url.searchParams.get('state')) {
          sessions.delete(key)
          return redirect('/cancelled')
        }
        if (!code || !sessions.has(key) || !session.state || session.state !== url.searchParams.get('state'))
          return end(403, 'Authorization cancelled or expired. Return to Grovescope and retry.')
        sessions.delete(key)
        const response = await send('https://github.com/login/oauth/access_token', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
          headers: { Accept: 'application/json' },
          body: new URLSearchParams({ client_id: id, client_secret: secret, code, code_verifier: session.verifier, redirect_uri: origin + '/callback' })
        })
        const data = await response.json()
        if (!response.ok || !data.access_token) return redirect('/cancelled')
        const sid = nonce()
        sessions.set(sid, { token: data.access_token, until: Date.now() + 1000 * Math.min(data.expires_in || 28800, 28800) })
        res.setHeader('Set-Cookie', 'grove=' + sid + '; HttpOnly; SameSite=Lax; Path=/')
        return redirect('/connected')
      }
      if (req.headers['x-grovescope'] !== '1' || !sessions.has(key) || !session.token) return end(401)
      if (path === '/logout' && req.method === 'POST') {
        sessions.delete(key)
        res.setHeader('Set-Cookie', 'grove=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax')
        return end(204)
      }
      if (req.method !== 'GET' || !path.startsWith('/api/')) return end(403)
      const route = path.slice(4)
      if (!/^\/user(?:\/installations(?:\/\d+\/repositories)?)?$/.test(route) &&
          !/^\/repos\/[\w.-]+\/[\w.-]+\/(?:contents(?:\/.*)?|branches|git\/blobs\/[a-f0-9]{40,64})$/.test(route))
        return end(403)
      const response = await send('https://api.github.com' + route + url.search, {
        headers: { Authorization: 'Bearer ' + session.token, Accept: req.headers.accept },
        redirect: 'error', signal: AbortSignal.timeout(20000)
      })
      if (response.status === 401) sessions.delete(key)
      if (!response.ok) return end(response.status)
      return end(200, Buffer.from(await response.arrayBuffer()), 'application/octet-stream')
    } catch { end(502, 'GitHub request failed') }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET } = process.env
  if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) throw Error('Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET')
  if (!/^[a-z0-9-]+$/i.test(process.env.GITHUB_APP_SLUG || '')) throw Error('Set GITHUB_APP_SLUG')
  companion(readFileSync('dist/index.html'), GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET)
    .listen(4174, '127.0.0.1', () => console.log(origin))
}
