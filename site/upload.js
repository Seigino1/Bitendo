'use strict';
const form=el('form'),fields=form.elements,limit=8*1024*1024;
function uploadKind(){
 const model=fields.category.value==='models';el('layerRow').hidden=!model;fields.layers.disabled=!model;fields.file.accept=model?'image/png':'.html,.htm';
 el('fileLabel').textContent=model?'横排透明 PNG 切片条（最大 8 MiB）':fields.category.value==='games'?'单文件 HTML 游戏（最大 8 MiB）':'单文件 HTML 互动 3D 展示（最大 8 MiB）';
}
el('upload').onclick=()=>{delete form.dataset.update;fields.category.value=category();uploadKind();el('handoff').replaceChildren();el('publish').showModal();};
fields.category.onchange=uploadKind;form.oninput=()=>el('handoff').replaceChildren();
async function png(file,layers){
 const image=await createImageBitmap(file);
 try{if(!image.width||image.width%layers||image.width/layers>2048||image.height>2048||image.width*image.height>16777216)throw Error('PNG 尺寸或切片数不符合要求。');}finally{image.close();}
}
async function readForm(){
 const file=fields.file.files[0],cover=fields.cover.files[0],cat=fields.category.value,layers=cat==='models'?Number(fields.layers.value):1;
 const title=fields.title.value.trim(),description=fields.description.value.trim();if(!title||!description)throw Error('请填写作品名称和介绍。');
 if(!file||!file.size||file.size>limit)throw Error('作品文件须为 1 B 到 8 MiB。');
 if(cat==='models'){if(!/\.png$/i.test(file.name))throw Error('请选择 PNG 切片条。');await png(file,layers);}
 else if(!/\.html?$/i.test(file.name))throw Error('请选择自包含的 HTML 文件。');
 if(cover){if(cover.size>1024*1024||!/\.png$/i.test(cover.name))throw Error('封面须为 1 MiB 以内的 PNG。');await png(cover,1);}
 return {title,category:cat,description,layers,bytes:new Uint8Array(await file.arrayBuffer()),coverBytes:cover?new Uint8Array(await cover.arrayBuffer()):null};
}
el('preview').onclick=async()=>{if(!form.reportValidity())return;try{const w=await readForm();await openWork({...w,author:'本地预览'});}catch(e){el('handoff').textContent=e.message;}};
// Standard ZIP, stored entries. The server reads only these named records.
const crcTable=Uint32Array.from({length:256},(_,v)=>{for(let i=0;i<8;i++)v=v&1?(v>>>1)^0xedb88320:v>>>1;return v>>>0;});
function zip(files){
 const parts=[],directory=[],encoder=new TextEncoder();let offset=0,dirLength=0;
 function record(size,sig){const buf=new Uint8Array(size),v=new DataView(buf.buffer);v.setUint32(0,sig,true);return [buf,(i,n)=>v.setUint16(i,n,true),(i,n)=>v.setUint32(i,n,true)];}
 for(const [path,data] of files){
 const name=encoder.encode(path);let crc=0xffffffff;for(const b of data)crc=crcTable[(crc^b)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
 const [local,l16,l32]=record(30,0x04034b50);l16(4,20);l32(14,crc);l32(18,data.length);l32(22,data.length);l16(26,name.length);
 const [entry,c16,c32]=record(46,0x02014b50);c16(4,20);c16(6,20);c32(16,crc);c32(20,data.length);c32(24,data.length);c16(28,name.length);c32(42,offset);
 parts.push(local,name,data);directory.push(entry,name);offset+=30+name.length+data.length;dirLength+=46+name.length;
 }
 const [end,e16,e32]=record(22,0x06054b50);e16(8,files.length);e16(10,files.length);e32(12,dirLength);e32(16,offset);
 return new Blob([...parts,...directory,end],{type:'application/zip'});
}
const submitButton=form.querySelector('[type="submit"]');
draftConfig.then(config=>{if(config){submitButton.textContent='生成私密试玩链接';form.querySelector('p').textContent='持有链接的人可试玩。未认领的草稿会在 24 小时后过期。';}}).catch(()=>{});
form.onsubmit=async e=>{e.preventDefault();const out=el('handoff');out.textContent='正在处理作品…';submitButton.disabled=true;
 try{if(await draftConfig){
 await readForm();const data=new FormData(form);
 if(!fields.cover.files.length)data.delete('cover');
 const result=await (await draftRequest('',{method:'POST',body:data})).json();
 if(form.dataset.update){const id=form.dataset.update;await workRequest('/'+id+'/claim',{privateAccess:true,body:{token:new URL(result.url).hash.slice(7)}});el('publish').close();if(location.hash==='#manage='+id)await route();else location.hash='manage='+id;return;}
 const link=node('a','打开私密试玩');link.href=result.url;link.target='_blank';link.rel='noopener noreferrer';
 const address=document.createElement('input');address.readOnly=true;address.value=result.url;address.setAttribute('aria-label','私密试玩链接');address.onclick=()=>address.select();
 out.replaceChildren(node('p','复制链接即可在其他浏览器试玩，有效期 24 小时。'),address,link);return;
 }
 const {bytes,coverBytes,...meta}=await readForm(),files=[['manifest.json',new TextEncoder().encode(JSON.stringify(meta))],[meta.category==='models'?'slices.png':'index.html',bytes]];
 if(coverBytes)files.push(['cover.png',coverBytes]);const archive=zip(files);
 const url=new URL('https://github.com/Seigino1/Bitendo/issues/new');url.searchParams.set('title','[Bitendo] '+meta.title);
 const small=archive.size<=3000;
 url.searchParams.set('body',small?'Bitendo submission v1\n\n```bitendo\n'+encode64(new Uint8Array(await archive.arrayBuffer()))+'\n```':'Bitendo submission v1\n\n请把刚下载的 bitendo-work.zip 拖到这里，等附件链接出现后提交。');
 out.replaceChildren(node('p',small?'作品已随投稿链接打包，在 GitHub 确认提交即可。':'先保存作品包，再将它拖进 GitHub 投稿正文，等待附件上传完成后点击提交。'));
 if(!small)out.append(action('① 保存作品包',()=>downloadBlob(archive,'bitendo-work.zip')));
 const link=node('a',small?'在 GitHub 提交作品 ↗':'② 打开 GitHub 投稿 ↗');link.href=url.href;link.target='_blank';link.rel='noopener';out.append(link);
 if(!small)out.querySelector('button').type='button';
 }catch(err){out.textContent=err.message;}finally{submitButton.disabled=false;}};
