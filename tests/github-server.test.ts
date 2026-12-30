import test from 'node:test'
import assert from 'node:assert/strict'
import { companion } from '../server/github.mjs'

test('GitHub session binds state, proxies reads only and expires on logout', async t => {
  const server = companion('html','client','secret', async (url, options) => {
    if (url.endsWith('/access_token')) return Response.json({access_token:'test-token'})
    assert.equal(options.headers.Authorization, 'Bearer test-token')
    return Response.json({installations:[]})
  }, 'grove-test')
  await new Promise<void>(resolve => server.listen(0,'127.0.0.1', resolve))
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:4174'
  const { request } = await import('node:http')
  const call = (path:string, cookie='', method='GET') => new Promise<any>((resolve,reject) => {
    const req = request({host:'127.0.0.1',port:server.address().port,path,method,
      headers:{host:'127.0.0.1:4174',origin,cookie,'X-Grovescope':'1'}}, res => {
      res.resume()
      resolve({status:res.statusCode,cookie:res.headers['set-cookie']?.[0].split(';')[0],location:res.headers.location})
    })
    req.on('error',reject)
    req.end()
  })
  const start = await call('/login','','POST')
  const state = new URL(start.location).searchParams.get('state')
  assert.equal((await call('/callback?code=x&state=bad',start.cookie)).status,403)
  const login = await call('/callback?code=x&state='+state,start.cookie)
  assert.equal(login.status,303)
  assert.equal(login.location,'/connected')
  assert.equal(new URL(start.location).searchParams.get('code_challenge_method'),'S256')
  assert.equal((await call('/install',login.cookie)).location,'https://github.com/apps/grove-test/installations/new')
  assert.equal((await call('/install')).location,'/?account=1')
  assert.equal((await call('/setup?installation_id=5')).status,200)
  assert.equal((await call('/api/user/installations',login.cookie)).status,200)
  assert.equal((await call('/api/user/installations',login.cookie,'POST')).status,403)
  assert.equal((await call('/api/user/emails',login.cookie)).status,403)
  await call('/logout',login.cookie,'POST')
  assert.equal((await call('/api/user/installations',login.cookie)).status,401)
})
