import assert from 'node:assert/strict';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';

const origin=process.env.BITENDO_ORIGIN || 'https://bitendo-drafts-dev.hyhkjiy-491.workers.dev';
const client=new Client({name:'bitendo-acceptance',version:'1'});
const dir=await mkdtemp(join(tmpdir(),'bitendo-mcp-')),bad=join(dir,'invalid.html');
try {
  await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('server.js',import.meta.url))],env:{BITENDO_ORIGIN:origin}}));
  assert.deepEqual((await client.listTools()).tools.map(t=>t.name),['create_draft']);
  const args={title:'MCP 试玩验收',description:'潮汐来信测试版',category:'games'};
  const upload=file=>client.callTool({name:'create_draft',arguments:{...args,file}});
  await writeFile(bad,'invalid');assert.ok((await upload(bad)).isError);
  const data=new FormData();for(const [key,value] of Object.entries(args))data.set(key,value);
  data.set('file',new Blob(['invalid']),'invalid.html');assert.equal((await fetch(origin+'/api/drafts',{method:'POST',body:data})).status,400);
  const result=await upload(fileURLToPath(new URL('../examples/tide.html',import.meta.url)));assert.ok(!result.isError,result.content[0].text);
  const url=new URL(result.content[0].text);assert.equal(url.origin,origin);assert.match(url.hash,/^#draft=/);
  assert.equal((await fetch(origin+'/api/drafts/current')).status,404);
  if(process.argv[2])await writeFile(process.argv[2],url.href,{mode:0o600});
  console.log('MCP stdio upload passed; only create_draft exposed; invalid file rejected by both clients; anonymous access denied.');
}finally{await client.close();await unlink(bad).catch(()=>{});await rmdir(dir);}
