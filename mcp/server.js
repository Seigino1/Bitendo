import {open} from 'node:fs/promises';
import {basename} from 'node:path';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';

const endpoint=new URL('/api/drafts',process.env.BITENDO_ORIGIN || 'https://bitendo-drafts-dev.hyhkjiy-491.workers.dev');
const server=new McpServer({name:'bitendo',version:'1.0.0'});
async function localFile(path,limit){
  const handle=await open(path,'r');
  try{
    const stat=await handle.stat();
    if(!stat.isFile() || !stat.size || stat.size>limit)throw Error('请选择大小符合限制的普通文件。');
    const bytes=Buffer.alloc(stat.size);let offset=0;
    while(offset<bytes.length){const {bytesRead}=await handle.read(bytes,offset,bytes.length-offset);if(!bytesRead)throw Error('文件在上传前已变更。');offset+=bytesRead;}
    if((await handle.stat()).size!==stat.size)throw Error('文件在上传前已变更。');
    return new Blob([bytes]);
  }finally{await handle.close();}
}
server.registerTool('create_draft',{
  description:'从本机文件创建 24 小时私密试玩链接，交给作者在网页认领。',
  inputSchema:{file:z.string(),cover:z.string().optional(),title:z.string(),description:z.string(),category:z.enum(['games','models','other']),layers:z.number().int().min(1).max(128).default(1)}
},async({file,cover,...meta})=>{
  try{
    const form=new FormData();for(const [key,value] of Object.entries(meta))form.set(key,String(value));
    form.set('file',await localFile(file,8*1024*1024),basename(file));
    if(cover)form.set('cover',await localFile(cover,1024*1024),basename(cover));
    const response=await fetch(endpoint,{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(60000)});
    const data=await response.json();if(!response.ok)throw Error(data.error||'上传失败。');
    return {content:[{type:'text',text:data.url}]};
  }catch(error){return {isError:true,content:[{type:'text',text:error.message}]};}
});
await server.connect(new StdioServerTransport());
