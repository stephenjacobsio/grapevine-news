import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const port = 38091;
const origin = 'http://127.0.0.1:' + port;
const project = 'grapevine-smoke-' + randomBytes(4).toString('hex');
const env = { ...process.env, POSTGRES_PASSWORD:randomBytes(24).toString('hex'), GRAPEVINE_PORT:String(port), COOKIE_SECURE:'0', PUBLIC_ORIGIN:origin };
const compose = (...args) => execFileSync('docker',['compose','-p',project,'-f','compose.release.yml',...args],{env,stdio:'inherit'});
const call = (path,method='GET',data,cookie) => fetch(origin+'/api/account'+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
async function wait() {
  for (let attempt=0;attempt<60;attempt++){
    try { const r=await fetch(origin+'/api/account');if(r.ok && (await r.json()).enabled)return; }catch{}
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw new Error('Self-hosted account service did not start');
}
try {
  compose('up','-d','--no-build');
  await wait();
  const password=randomBytes(24).toString('hex');
  const first=await call('/signup','POST',{username:'smoke-user',password});
  assert.equal(first.status,200);
  const cookie=first.headers.get('set-cookie').split(';')[0];
  const article={title:'Compose test article',url:'https://example.org/compose-test',source:{name:'Test'}};
  assert.equal((await call('/bookmarks','PUT',article,cookie)).status,200);
  compose('restart','grapevine');
  await wait();
  const bookmarks=await call('/bookmarks','GET',undefined,cookie);
  assert.equal(bookmarks.status,200);
  assert.equal((await bookmarks.json()).articles[0].title,article.title);
  console.log('Self-hosted Compose smoke passed: account, persistent session and saved article.');
} finally { compose('down','-v'); }
