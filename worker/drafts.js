import {DurableObject} from 'cloudflare:workers';
import {InputError, readUpload} from './validation.js';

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
      CREATE TABLE IF NOT EXISTS rates (client TEXT PRIMARY KEY, hour INTEGER, count INTEGER);`);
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
  if (path === '/api/drafts/config' && request.method === 'GET') return json({sandboxOrigin:env.SANDBOX_ORIGIN});
  const ledger = env.LEDGER.getByName('drafts');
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
    const cover=path.endsWith('/cover');
    const length=cover?row.size-row.fileSize:row.fileSize;
    if (!length) return json({error:'没有封面。'},404);
    const object=await env.FILES.get('drafts/'+row.id,{range:{offset:cover?row.fileSize:0,length}});
    if(!object) return json({error:'草稿文件不可用。'},503);
    return new Response(object.body,{headers:{...noCache,'Content-Type':'application/octet-stream','Content-Disposition':'attachment', 'Content-Security-Policy':"sandbox; default-src 'none'"}});
  }
  return json({error:'接口不存在。'},404);
}
export default {async fetch(request, env) {
  if(!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  try {return await api(request,env);} catch(e) {
    if (!(e instanceof InputError)) console.error('Draft API failed', e.name, e.message);
    return json({error:e instanceof InputError?e.message:'暂时无法处理作品，请稍后重试。'}, e instanceof InputError?e.status:503);
  }
}};
