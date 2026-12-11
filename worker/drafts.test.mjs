import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {createServer} from 'node:http';
import {exportJWK,generateKeyPair,SignJWT} from 'jose';

registerHooks({resolve(specifier,context,next) {
  if (specifier === 'cloudflare:workers') return {shortCircuit:true,url:'data:text/javascript,export class DurableObject { constructor(ctx,env){this.ctx=ctx;this.env=env} }'};
  return next(specifier,context);
}});
const {default:worker,DraftLedger}=await import('./drafts.js');
const origin='https://test.example';

export function fixture() {
  const db=new DatabaseSync(':memory:'),files=new Map();
  const env={SITE_ORIGIN:origin,SANDBOX_ORIGIN:'https://player.example',MAX_STORED_BYTES:'100000',HOURLY_UPLOADS:'12',FILES:{
    put:(id,data)=>files.set(id,data),head:id=>files.has(id),delete:id=>files.delete(id),get:(id,{range})=>({body:files.get(id).slice(range.offset,range.offset+range.length)})
  }};
  const sql={exec(query,...args){if(query.includes(';')){db.exec(query);return;} const rows=db.prepare(query).all(...args);return {toArray:()=>rows};}};
  const ledger=new DraftLedger({storage:{sql,setAlarm:async()=>{},transactionSync:fn=>{db.exec('BEGIN');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}}}},env);env.LEDGER={getByName:()=>ledger};
  const request=(path,options)=>worker.fetch(new Request(origin+path,options),env);
  async function upload(file='<html>game', fields={}) {
    const form=new FormData();
    for(const [k,v] of Object.entries({title:'Example',description:'Description',category:'games',...fields}))form.set(k,v);
    form.set('file',new Blob([file]),'work');return request('/api/drafts',{method:'POST',body:form});
  }
  return {db,env,files,ledger,request,upload};
}

test('invalid input is rejected without storing files; both quotas hold',async()=>{
  const f=fixture();const model=await readFile('site/assets/launch.png');
  for(const [bytes,fields] of [[new Uint8Array(8*1024*1024+1),{}],['invalid',{category:'models'}],[model,{category:'models',layers:'127'}],['invalid',{}]]) {
    assert.equal((await f.upload(bytes,fields)).status,400);
  }
  assert.equal(f.files.size,0);f.env.MAX_STORED_BYTES='10';
  assert.equal((await f.upload()).status,201);assert.equal((await f.upload()).status,429);
  f.env.MAX_STORED_BYTES='100000';f.env.HOURLY_UPLOADS='6';assert.equal((await f.upload()).status,429);assert.equal(f.files.size,1);
});
test('only one author claims; publication swaps the reviewed version atomically',async()=>{
  const f=fixture();async function draft(content){const {url}=await(await f.upload(content)).json();const hash=Buffer.from(await crypto.subtle.digest('SHA-256',Buffer.from(url.split('=')[1]))).toString('hex');return hash;}
  const first=await draft('<html>first');const [id,other]=await Promise.all(['alice','bob'].map(async owner=>f.ledger.claim(first,owner,null)));
  assert.ok(id);assert.equal(other,null);assert.equal(f.ledger.lookup(first),null);assert.equal(f.ledger.version(id,null),null);
  const v1=f.ledger.version(id,'alice').id;assert.equal(f.ledger.publish(id,'bob',v1),false);assert.equal(f.ledger.withdraw(id,'bob'),false);
  assert.ok(f.ledger.publish(id,'alice',v1));assert.ok(f.ledger.publish(id,'alice',v1));
  const second=await draft('<html>second');assert.equal(f.ledger.claim(second,'bob',id),null);assert.equal(f.ledger.claim(second,'alice',id),id);
  const v2=f.ledger.version(id,'alice').id;assert.equal(f.ledger.publish(id,'alice',v1),false);assert.equal(f.ledger.version(id,null).id,v1);
  assert.ok(f.ledger.publish(id,'alice',v2));assert.equal(f.ledger.version(id,null).id,v2);assert.ok(f.ledger.withdraw(id,'alice'));assert.equal(f.ledger.version(id,null),null);
});
test('signed sessions compete to claim; a failed storage check preserves the public version',async()=>{
 const f=fixture(),keys=await generateKeyPair('RS256'),key=await exportJWK(keys.publicKey);
 const jwks=createServer((_,res)=>res.end(JSON.stringify({keys:[{...key,kid:'test'}]})));
 await new Promise(resolve=>jwks.listen(0,'127.0.0.1',resolve));
 try{
  f.env.CLERK_ISSUER='http://127.0.0.1:'+jwks.address().port;
  async function jwt(user,azp=origin){return new SignJWT({sid:'session',azp}).setSubject('user_'+user).setIssuedAt().setExpirationTime('5m').setIssuer(f.env.CLERK_ISSUER).setProtectedHeader({alg:'RS256',kid:'test'}).sign(keys.privateKey);}
  const sessions=await Promise.all(['one','two'].map(name=>jwt(name)));
  const call=(path,token,data)=>f.request('/api/works'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
  async function token(body){return (await (await f.upload(body)).json()).url.split('=')[1];}
  const first=await token('<html>one');assert.equal((await call('/claim',await jwt('one','https://other.example'),{token:first})).status,401);
  const claims=await Promise.all(sessions.map(s=>call('/claim',s,{token:first})));assert.deepEqual(claims.map(r=>r.status).sort(),[200,409]);
  const winner=claims.findIndex(r=>r.ok),owner=sessions[winner],other=sessions[1-winner];const {id}=await claims[winner].json();
  const path='/'+id;const revision=async()=>(await (await call(path+'/manage',owner)).json()).revision;
   const manage=async()=>(await call(path+'/manage',owner)).json();
   const v1=await revision();assert.equal((await call(path,other)).status,404);
   assert.equal((await manage()).hasPublishedVersion,false);
  assert.equal((await call(path+'/publish',other,{revision:v1})).status,403);assert.equal((await call(path+'/withdraw',other,{})).status,403);
  const publish=rev=>call(path+'/publish',owner,{revision:rev});const link=(await (await publish(v1)).json()).url;assert.equal((await (await publish(v1)).json()).url,link);
  const second=await token('<html>two');assert.equal((await call(path+'/claim',other,{token:second})).status,409);assert.ok((await call(path+'/claim',owner,{token:second})).ok);
   const newerDraft=await manage();assert.equal(newerDraft.published,false);assert.equal(newerDraft.hasPublishedVersion,true);
   const v2=await revision(),head=f.env.FILES.head;f.env.FILES.head=()=>null;assert.equal((await publish(v2)).status,409);assert.equal(await (await call(path+'/file',other)).text(),'<html>one');
  f.env.FILES.head=head;
  f.env.ADMIN_USERS='user_reviewer';const reviewer=await jwt('reviewer');
  const moderate=(op,rev,session=reviewer)=>f.request('/api/admin/works'+path+'/'+op,{method:'POST',headers:{Authorization:'Bearer '+session,'Content-Type':'application/json'},body:JSON.stringify({revision:rev})});
  const catalog=async()=>(await (await f.request('/api/catalog')).json()).map(work=>work.revision);
  assert.equal((await moderate('feature',v1,owner)).status,403);assert.ok((await moderate('feature',v1)).ok);assert.deepEqual(await catalog(),[v1]);
  assert.equal((await (await publish(v2)).json()).url,link);assert.equal(await (await call(path+'/file',other)).text(),'<html>two');
  assert.deepEqual(await catalog(),[]);assert.equal((await moderate('feature',v1)).status,409);assert.ok((await moderate('feature',v2)).ok);
  assert.deepEqual(await catalog(),[v2]);const old=path+'/file?version='+v2;const cached=await call(old,other);assert.match(cached.headers.get('cache-control'),/no-store/);
  assert.ok((await moderate('block',v2)).ok);assert.deepEqual(await catalog(),[]);
  for(const address of [path,path+'/file',old,path+'/file?version='+v1,path+'/cover'])assert.equal((await call(address,other)).status,404);
  const third=await token('<html>three');assert.ok((await call(path+'/claim',owner,{token:third})).ok);const v3=await revision();assert.ok((await publish(v3)).ok);
  assert.equal((await call(path+'/file',other)).status,404);assert.equal((await moderate('restore',v3,owner)).status,403);assert.ok((await moderate('restore',v3)).ok);
  assert.equal(await (await call(path+'/file',other)).text(),'<html>three');assert.deepEqual(await catalog(),[]);
   assert.ok((await call(path+'/withdraw',owner,{})).ok);assert.equal((await call(path+'/file',other)).status,404);assert.equal((await manage()).hasPublishedVersion,false);
 }finally{await new Promise(resolve=>jwks.close(resolve));}
});
test('private access and physical cleanup at the 24 hour boundary',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,1,1)});
  const f=fixture(),result=await (await f.upload()).json();const secret=result.url.split('=')[1];
  const read=token=>f.request('/api/drafts/file',{headers:{Authorization:'Bearer '+token}});
  assert.equal((await read([...f.files.keys()][0].split('/')[1])).status,404);
  assert.equal(await (await read(secret)).text(),'<html>game');
  t.mock.timers.tick(24*3600000);assert.equal((await read(secret)).status,404);await f.ledger.alarm();assert.equal(f.files.size,0);
});
