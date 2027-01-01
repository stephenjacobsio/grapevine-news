const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { createApp } = require('../server');
const { createAccountStore, savedArticle, credentials } = require('../services/accounts');

test('account inputs and saved articles reject invalid or unsafe values', () => {
  assert.equal(credentials({username:'ab',password:'1234567890'}),null);
  assert.equal(credentials({username:'user',password:'short'}),null);
  assert.equal(savedArticle({url:'javascript:alert(1)',title:'unsafe'}),null);
  assert.deepEqual(savedArticle({url:'https://example.org/story', title:'Headline', urlToImage:'data:text/html,unsafe', source:{name:'Publisher'}}).urlToImage,'');
});

test('DB-free mode exposes no account mutations', async () => {
  const server=createApp().listen(0,'127.0.0.1');
  try {
    await new Promise(resolve=>server.once('listening',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    assert.deepEqual(await (await fetch(base+'/api/account')).json(),{enabled:false});
    const response=await fetch(base+'/api/account/signup',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{}'});
    assert.equal(response.status,404);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});

test('real PostgreSQL: sign up, persist and isolate saved articles, log out, login again', {skip:!process.env.TEST_DATABASE_URL}, async () => {
  const pool=new Pool({connectionString:process.env.TEST_DATABASE_URL});
  const store=await createAccountStore(pool);
  const server=createApp({accountStore:store}).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const name1='test-'+randomUUID(),name2='test-'+randomUUID();
  const password='Test-only-password!123';
  const article={url:'https://example.org/article',title:'Test article',source:{id:'example',name:'Example'}};
  async function call(path,method='GET',body,cookie='',origin=base) {
    return fetch(base+'/api/account'+path,{method,headers:{Origin:origin,...(body!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  }
  try {
    assert.equal((await call('/bookmarks')).status,401);
    assert.equal((await call('/signup','POST',{username:name1,password},'','https://other.example')).status,403);
    const signup=await call('/signup','POST',{username:name1,password});
    assert.equal(signup.status,200);
    const session=signup.headers.get('set-cookie');
    assert.match(session,/HttpOnly/i);assert.match(session,/SameSite=Strict/i);
    const cookie=session.split(';')[0];
    assert.equal((await call('/signup','POST',{username:name1,password})).status,409);
    assert.equal((await call('/bookmarks','PUT',article,cookie)).status,200);
    assert.equal((await call('/bookmarks','PUT',article,cookie)).status,200);
    assert.equal((await (await call('/bookmarks','GET',undefined,cookie)).json()).articles.length,1);
    const second=await call('/signup','POST',{username:name2,password});
    const secondCookie=second.headers.get('set-cookie').split(';')[0];
    assert.equal((await (await call('/bookmarks','GET',undefined,secondCookie)).json()).articles.length,0);
    await call('/bookmarks','DELETE',{url:article.url},secondCookie);
    assert.equal((await (await call('/bookmarks','GET',undefined,cookie)).json()).articles.length,1);
    assert.equal((await call('/logout','POST',undefined,cookie)).status,200);
    assert.equal((await call('/bookmarks','GET',undefined,cookie)).status,401);
    assert.equal((await call('/login','POST',{username:name1,password:'wrong-password'})).status,401);
    const login=await call('/login','POST',{username:name1,password});
    const newCookie=login.headers.get('set-cookie').split(';')[0];
    assert.notEqual(newCookie,cookie);
    assert.equal((await (await call('/bookmarks','GET',undefined,newCookie)).json()).articles[0].title,'Test article');
    const saved=await pool.query('SELECT password_hash FROM grapevine_users WHERE username=$1',[name1]);
    assert.notEqual(saved.rows[0].password_hash,password);
    assert.equal((await call('/bookmarks','DELETE',{url:article.url},newCookie)).status,200);
    assert.equal((await (await call('/bookmarks','GET',undefined,newCookie)).json()).articles.length,0);
  } finally {
    await pool.query('DELETE FROM grapevine_users WHERE username IN ($1,$2)',[name1,name2]);
    await new Promise(resolve=>server.close(resolve));await pool.end();
  }
});
