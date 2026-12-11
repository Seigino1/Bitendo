import {DurableObject} from 'cloudflare:workers';
import {InputError, readUpload} from './validation.js';
import {sessionUser} from './identity.js';

const HOUR = 3600000;
const noCache = {'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'};
const json = (body, status = 200) => Response.json(body, {status, headers: noCache});
async function digest(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2, '0')).join('');
}

export class DraftLedger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, secret TEXT UNIQUE, expires INTEGER, ready INTEGER, meta TEXT, size INTEGER, fileSize INTEGER);
      CREATE INDEX IF NOT EXISTS expiry ON drafts(expires);
      CREATE TABLE IF NOT EXISTS rates (client TEXT PRIMARY KEY, hour INTEGER, count INTEGER);
      CREATE TABLE IF NOT EXISTS works (id TEXT PRIMARY KEY, owner TEXT NOT NULL, latest TEXT NOT NULL, published TEXT);
      CREATE INDEX IF NOT EXISTS work_owner ON works(owner);
      CREATE TABLE IF NOT EXISTS moderation (workId TEXT PRIMARY KEY, featured TEXT, blocked INTEGER NOT NULL DEFAULT 0);`);
  }
  async admit(client) {
    const hour = Math.floor(Date.now() / HOUR);
    await this.ctx.storage.setAlarm((hour + 1) * HOUR);
    const [{count}] = this.sql.exec(`INSERT INTO rates VALUES(?,?,1) ON CONFLICT(client) DO UPDATE SET
      count=CASE WHEN rates.hour=excluded.hour THEN count+1 ELSE 1 END,hour=excluded.hour RETURNING count`,client,hour).toArray();
    return count <= Number(this.env.HOURLY_UPLOADS);
  }
  reserve(id, hash, meta, fileSize, size) {
    const [{used}] = this.sql.exec('SELECT COALESCE(SUM(size),0) AS used FROM drafts').toArray();
    if (used + size > Number(this.env.MAX_STORED_BYTES)) return null;
    const expires = Date.now() + 24 * HOUR;
    this.sql.exec('INSERT INTO drafts VALUES(?,?,?,0,?,?,?)',id,hash,expires,JSON.stringify(meta),size,fileSize);
    return expires;
  }
  finish(id) { this.sql.exec('UPDATE drafts SET ready=1 WHERE id=?', id); }
  lookup(hash) {return this.sql.exec('SELECT * FROM drafts WHERE secret=? AND ready=1 AND expires>?',hash,Date.now()).toArray()[0] ?? null;}
  claim(hash, owner, target) {
    return this.ctx.storage.transactionSync(()=>{
      if(target && !this.sql.exec('SELECT 1 FROM works WHERE id=? AND owner=?',target,owner).toArray().length)return null;
      const draft=this.lookup(hash);
      if(!draft)return null;
      const id=target || crypto.randomUUID();
      this.sql.exec('UPDATE drafts SET secret=NULL, expires=? WHERE id=?',Number.MAX_SAFE_INTEGER,draft.id);
      if(target)this.sql.exec('UPDATE works SET latest=? WHERE id=?',draft.id,id);
      else this.sql.exec('INSERT INTO works(id,owner,latest) VALUES(?,?,?)',id,owner,draft.id);
      return id;
    });
  }
  owned(owner){return this.sql.exec('SELECT w.id,d.meta FROM works w JOIN drafts d ON d.id=w.latest WHERE w.owner=? ORDER BY w.rowid DESC',owner).toArray().map(row=>({id:row.id,title:JSON.parse(row.meta).title}));}
  version(id,owner,review=false) {
    const column=owner?'latest':'published';
    return this.sql.exec(`SELECT d.*,w.id AS workId,w.published,m.blocked,m.featured FROM works w JOIN drafts d ON d.id=w.${column}
      LEFT JOIN moderation m ON m.workId=w.id WHERE w.id=? AND d.ready=1 ${owner?'AND w.owner=?':review?'':'AND COALESCE(m.blocked,0)=0'}`,id,...(owner?[owner]:[])).toArray()[0]??null;
  }
  publish(id,owner,revision){return this.sql.exec('UPDATE works SET published=latest WHERE id=? AND owner=? AND latest=? RETURNING id',id,owner,revision).toArray().length===1;}
  withdraw(id,owner){return this.ctx.storage.transactionSync(()=>{
    const changed=this.sql.exec('UPDATE works SET published=NULL WHERE id=? AND owner=? RETURNING id',id,owner).toArray().length===1;
    if(changed)this.sql.exec('UPDATE moderation SET featured=NULL WHERE workId=?',id);return changed;
  });}
  listing(review){
    return this.sql.exec(`SELECT w.id,d.id AS revision,d.meta,d.size>d.fileSize AS hasCover,m.featured,m.blocked FROM works w JOIN drafts d ON d.id=w.published
      LEFT JOIN moderation m ON m.workId=w.id ${review?'':'WHERE m.featured=w.published AND m.blocked=0'} ORDER BY w.rowid DESC`).toArray().map(row=>({
      ...JSON.parse(row.meta),id:row.id,revision:row.revision,featured:row.featured===row.revision,blocked:Boolean(row.blocked),
      cover:row.hasCover?'/api/works/'+row.id+'/cover?version='+row.revision:'',author:'社区作者'
    }));
  }
  moderate(id,op,revision){
    return this.ctx.storage.transactionSync(()=>{
      const row=this.version(id,null,true);
      if(!row || row.id!==revision || (op==='feature' && row.blocked))return false;
      this.sql.exec('INSERT OR IGNORE INTO moderation(workId) VALUES(?)',id);
      if(op==='feature')this.sql.exec('UPDATE moderation SET featured=? WHERE workId=?',revision,id);
      else this.sql.exec('UPDATE moderation SET featured=NULL,blocked=? WHERE workId=?',op==='block'?1:0,id);
      return true;
    });
  }
  async alarm() {
    const now = Date.now();
    const expired = this.sql.exec('SELECT id FROM drafts WHERE expires<=? LIMIT 200',now).toArray();
    for (const {id} of expired) {
      await this.env.FILES.delete('drafts/'+id);
      this.sql.exec('DELETE FROM drafts WHERE id=? AND expires<=?',id,now);
    }
    this.sql.exec('DELETE FROM rates WHERE hour<?',Math.floor(now/HOUR));
    if (this.sql.exec('SELECT 1 FROM drafts LIMIT 1').toArray().length) await this.ctx.storage.setAlarm(now + (expired.length===200?1000:HOUR));
  }
}

async function api(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (url.origin !== env.SITE_ORIGIN || !env.SANDBOX_ORIGIN || env.SANDBOX_ORIGIN === url.origin) return json({error:'站点配置未就绪。'},503);
  if (path === '/api/drafts/config' && request.method === 'GET') return json({sandboxOrigin:env.SANDBOX_ORIGIN,clerkIssuer:env.CLERK_ISSUER,clerkPublishableKey:env.CLERK_PUBLISHABLE_KEY});
  const ledger = env.LEDGER.getByName('drafts');
  if(path==='/api/catalog'&&request.method==='GET')return json(await ledger.listing(false));
  if(path.startsWith('/api/admin/'))return admin(request,env,ledger);
  if(path.startsWith('/api/works'))return works(request,env,ledger);
  if (path === '/api/drafts' && request.method === 'POST') {
    const origin=request.headers.get('Origin');
    if (origin && origin !== url.origin) return json({error:'上传来源无效。'},403);
    if (!await ledger.admit(await digest(request.headers.get('CF-Connecting-IP') || 'local'))) return json({error:'上传过于频繁，请稍后重试。'},429);
    const {meta,bytes,cover} = await readUpload(request);
    const id = crypto.randomUUID(), token = crypto.randomUUID()+crypto.randomUUID();
    const blob = new Blob(cover ? [bytes,cover] : [bytes]);
    const expires = await ledger.reserve(id,await digest(token),meta,bytes.length,blob.size);
    if (!expires) return json({error:'草稿存储已满，请稍后重试。'},429);
    await env.FILES.put('drafts/'+id,blob);
    await ledger.finish(id);
    return json({url:url.origin+'/#draft='+token,expires},201);
  }
  if (request.method==='GET' && ['/api/drafts/current','/api/drafts/file','/api/drafts/cover'].includes(path)) {
    const token = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
    const row = token && await ledger.lookup(await digest(token));
    if (!row) return json({error:'私密链接无效或已过期。'},404);
    if(path.endsWith('/current')) return json({...JSON.parse(row.meta),expires:row.expires});
    return fileResponse(env,row,path.endsWith('/cover'));
  }
  return json({error:'接口不存在。'},404);
}
async function fileResponse(env,row,cover=false){
  const length=cover?row.size-row.fileSize:row.fileSize;
  if (!length) return json({error:'没有封面。'},404);
  const object=await env.FILES.get('drafts/'+row.id,{range:{offset:cover?row.fileSize:0,length}});
  if(!object) return json({error:'作品文件不可用。'},503);
  return new Response(object.body,{headers:{...noCache,'Content-Type':cover?'image/png':'application/octet-stream','Content-Disposition':cover?'inline':'attachment','Content-Security-Policy':"sandbox; default-src 'none'"}});
}
function isAdmin(env,user){return Boolean(user) && (env.ADMIN_USERS||'').split(',').map(id=>id.trim()).includes(user);}
async function admin(request,env,ledger){
  if(!isAdmin(env,await sessionUser(request,env)))return json({error:'需要管理员权限。'},403);
  const url=new URL(request.url);
  if(url.pathname==='/api/admin/works' && request.method==='GET')return json(await ledger.listing(true));
  const match=url.pathname.match(/^\/api\/admin\/works\/([0-9a-f-]{36})\/(preview|feature|block|restore)$/);
  if(!match)return json({error:'接口不存在。'},404);
  const [,id,op]=match;
  if(op==='preview' && request.method==='GET'){
    const row=await ledger.version(id,null,true);
    if(!row||row.id!==url.searchParams.get('version'))return json({error:'当前版本已变更。'},409);
    return fileResponse(env,row);
  }
  if(op!=='preview'&&request.method==='POST'){
    const {revision}=await request.json();
    if(!await ledger.moderate(id,op,revision))return json({error:'作品状态或版本已改变，请重新审核。'},409);
    return json({id});
  }
  return json({error:'请求方法无效。'},405);
}
async function works(request,env,ledger){
  const url=new URL(request.url),path=url.pathname;
  if(request.method==='GET' && path==='/api/works/mine'){
    const user=await sessionUser(request,env);const response=json(await ledger.owned(user));response.headers.set('X-Bitendo-Admin',String(isAdmin(env,user)));return response;
  }
  const route=path.match(/^\/api\/works(?:\/([0-9a-f-]{36}))?(?:\/(claim|manage|preview|publish|withdraw|file|cover))?$/);
  if(!route)return json({error:'作品不存在。'},404);
  const [,id,op]=route;
  if(request.method==='POST'){
    const owner=await sessionUser(request,env);
    if(op==='claim'){
      const {token}=await request.json();
      if(typeof token!=='string'||token.length!==72)return json({error:'认领凭证无效。'},400);
      const workId=await ledger.claim(await digest(token),owner,id??null);
      return workId?json({id:workId}):json({error:'草稿已失效或无权更新这件作品。'},409);
    }
    if(id&&op==='withdraw')return await ledger.withdraw(id,owner)?json({id}):json({error:'无权管理作品。'},403);
    if(id&&op==='publish'){
      const {revision}=await request.json();const row=await ledger.version(id,owner);
      if(!row)return json({error:'无权管理作品。'},403);
      if(revision!==row.id || !await env.FILES.head('drafts/'+row.id))return json({error:'版本尚未就绪，请重新检查。'},409);
      return await ledger.publish(id,owner,revision)?json({url:url.origin+'/#work='+id,blocked:Boolean(row.blocked)}):json({error:'版本已变更，请重新检查。'},409);
    }
  }
  if(request.method==='GET'&&id&&[undefined,'manage','preview','file','cover'].includes(op)){
    const owner=['manage','preview'].includes(op)?await sessionUser(request,env):null;
    const row=await ledger.version(id,owner);
    if(!row || (url.searchParams.has('version') && url.searchParams.get('version')!==row.id))return json({error:'作品尚未公开或已下架。'},404);
    if(['preview','file','cover'].includes(op))return fileResponse(env,row,op==='cover');
    return json({...JSON.parse(row.meta),id,revision:row.id,published:row.published===row.id,blocked:Boolean(row.blocked),
      ...(op==='manage'?{hasPublishedVersion:Boolean(row.published)}:{})});
  }
  return json({error:'接口不存在。'},404);
}
export default {async fetch(request, env) {
  if(!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : new Response(null,{status:404});
  try {return await api(request,env);} catch(e) {
    if (!(e instanceof InputError)) console.error('Draft API failed', e.name, e.message);
    return json({error:e instanceof InputError?e.message:'暂时无法处理作品，请稍后重试。'}, e instanceof InputError?e.status:503);
  }
}};
