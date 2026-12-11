import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import test from 'node:test';

registerHooks({resolve(specifier,context,next) {
  if (specifier === 'cloudflare:workers') return {shortCircuit:true,url:'data:text/javascript,export class DurableObject { constructor(ctx,env){this.ctx=ctx;this.env=env} }'};
  return next(specifier,context);
}});
const {default:worker,DraftLedger}=await import('./drafts.js');
const origin='https://test.example';

export function fixture() {
  const db=new DatabaseSync(':memory:'),files=new Map();
  const env={SITE_ORIGIN:origin,SANDBOX_ORIGIN:'https://player.example',MAX_STORED_BYTES:'100000',HOURLY_UPLOADS:'12',FILES:{
    put:(id,data)=>files.set(id,data),delete:id=>files.delete(id),get:(id,{range})=>({body:files.get(id).slice(range.offset,range.offset+range.length)})
  }};
  const sql={exec(query,...args){if(query.includes(';')){db.exec(query);return;} const rows=db.prepare(query).all(...args);return {toArray:()=>rows};}};
  const ledger=new DraftLedger({storage:{sql,setAlarm:async()=>{}}},env);env.LEDGER={getByName:()=>ledger};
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
test('private access and physical cleanup at the 24 hour boundary',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,1,1)});
  const f=fixture(),result=await (await f.upload()).json();const secret=result.url.split('=')[1];
  const read=token=>f.request('/api/drafts/file',{headers:{Authorization:'Bearer '+token}});
  assert.equal((await read([...f.files.keys()][0].split('/')[1])).status,404);
  assert.equal(await (await read(secret)).text(),'<html>game');
  t.mock.timers.tick(24*3600000);assert.equal((await read(secret)).status,404);await f.ledger.alarm();assert.equal(f.files.size,0);
});
