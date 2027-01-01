const { test } = require('node:test');
const assert=require('node:assert/strict');
const { spawnSync }=require('node:child_process');

test('public demo ignores account store even with a database configured',()=>{
  const code=`
    const {createApp}=require('./server');
    const store=new Proxy({}, {get(){throw Error('Public mode must not touch account storage');}});
    const server=createApp({accountStore:store}).listen(0,'127.0.0.1',async()=>{
      try{
        const url='http://127.0.0.1:'+server.address().port;
        const status=await (await fetch(url+'/api/account')).json();
        if(status.enabled!==false) throw Error('Accounts exposed');
        const result=await fetch(url+'/api/account/signup',{method:'POST',body:'{}',headers:{'Content-Type':'application/json',Origin:url}});
        if(result.status!==404) throw Error('Signup exposed');
      }catch(err){console.error(err);process.exitCode=1;}finally{server.close();}
    });
  `;
  const result=spawnSync(process.execPath,['-e',code],{env:{...process.env,PUBLIC_DEMO:'1',DATABASE_URL:'postgresql://unused:unused@127.0.0.1:1/unused'},timeout:10000});
  assert.equal(result.status,0,result.stderr.toString());
});
