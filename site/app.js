'use strict';
const el=id=>document.getElementById(id);
const sections={
  games:{label:'游戏体验',en:'GAME ARCADE',intro:'把一叠像素切片，玩成一个世界。',action:'▶ 在线游玩'},
  models:{label:'像素模型',en:'MODEL LIBRARY',intro:'转动每一层，找到下一件作品需要的像素素材。',action:'↻ 旋转模型'},
  other:{label:'其他像素',en:'INTERACTIVE EXHIBITS',intro:'用切片讲解结构，探索可以亲手转动的 3D 展览。',action:'◈ 进入展示'}
};
let catalog=[],activeWork=null,loaded=null,session=0,ready=false;
const draftConfig=fetch('/api/drafts/config').then(async response=>{
 if(response.status===404 || !response.headers.get('Content-Type')?.includes('application/json'))return null;
 if(!response.ok)throw Error('草稿服务暂时不可用。');
 return response.json();
});
draftConfig.catch(()=>{});
async function draftRequest(path, options){
 const response=await fetch('/api/drafts'+path,options);
 if(!response.ok)throw Error((await response.json()).error||'无法读取草稿。');
 return response;
}
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function action(text,fn,cls){const b=node('button',text,cls);b.onclick=fn;return b;}
function category(){const hash=location.hash.slice(1);return Object.hasOwn(sections,hash)?hash:'games';}
function visit(work){
 if(work.category!=='games')return openWork(work);
 const hash=(work.revision?'#work=':'#game=')+work.id;
 if(location.hash===hash)return route();
 location.hash=hash;
}
function art(work){
 const b=action('',()=>visit(work),'art');b.setAttribute('aria-label','打开《'+work.title+'》');
 if(work.cover){const image=node('img');image.src=work.cover;image.alt=work.title+'封面';b.append(image);}
 else b.append(node('div','◇','placeholder'));
 return b;
}
function feature(work){
 const box=node('article',null,'feature'),info=node('div',null,'hero-info'),buttons=node('div',null,'actions');
 buttons.append(action(sections[work.category].action,()=>visit(work),'primary'));
 if(!work.onlineOnly)buttons.append(action('↓ 下载',()=>downloadWork(work),'secondary'));
 info.append(node('small','BY '+work.author),node('h2',work.title),node('p',work.description),buttons);box.append(art(work),info);return box;
}
function card(work){
 const box=node('article',null,'card'),body=node('div',null,'body');
 body.append(node('small',sections[work.category].label+' / '+work.author),node('h3',work.title),action(sections[work.category].action+' →',()=>visit(work),'text-button'));
 box.append(art(work),body);return box;
}
function list(title,items){
 if(!items.length)return;
 const head=node('div',null,'subhead'),grid=node('div',null,'grid');head.append(node('h2',title));
 for(const item of items)grid.append(card(item));
 el('more').append(head,grid);
}
function render(){
  const hash=location.hash;
  if(hash==='#mine'||hash==='#review'||hash.startsWith('#manage=')){
    const review=hash==='#review',title=review?'审核公开作品':'我的作品';
    document.title=title+' · Bitendo';el('heading').textContent=title;el('sectionEn').textContent=review?'REVIEW':'MY WORKS';
    el('intro').textContent=review?'试玩公开版本，管理首页收录和公开访问。':'管理已认领作品的版本和公开状态。';
    for(const link of document.querySelectorAll('nav a')){
      if(link.hash==='#mine')link.setAttribute('aria-current',hash==='#mine'?'page':'location');else link.removeAttribute('aria-current');
    }
    el('feature').replaceChildren();el('more').replaceChildren();return;
  }
 const key=category(),section=sections[key],items=catalog.filter(w=>w.category===key);
 document.title=section.label+' · Bitendo';el('sectionEn').textContent=section.en;el('heading').textContent=section.label;el('intro').textContent=section.intro;
 for(const link of document.querySelectorAll('nav a')){if(link.hash==='#'+key)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
 el('feature').replaceChildren();el('more').replaceChildren();
 if(!ready)return;
 if(items.length)el('feature').append(feature(items[0]));else el('feature').append(node('p','这个分区正在等待第一件作品。','empty'));
 list('更多'+section.label,items.slice(1));if(key==='games')list('模型与互动展览',Object.keys(sections).filter(k=>k!==key).map(k=>catalog.find(w=>w.category===k)).filter(Boolean));
}
function encode64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
function bytes64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function getBytes(work){
 if(work.bytes)return work.bytes;
 if(work.review){const response=await adminRequest('/'+work.id+'/preview?version='+work.revision);return new Uint8Array(await response.arrayBuffer());}
 if(work.revision){const response=await workRequest('/'+work.id+'/'+(work.manage?'preview':'file')+'?version='+work.revision,{privateAccess:work.manage});return new Uint8Array(await response.arrayBuffer());}
 if(work.draftToken){const response=await draftRequest('/file',{headers:{Authorization:'Bearer '+work.draftToken}});return new Uint8Array(await response.arrayBuffer());}
 if(work.onlineOnly){
  const base='works/'+encodeURIComponent(work.id)+'/';
  const [page,media]=await Promise.all(['player','media'].map(async name=>{
   const response=await fetch(base+name+'.json',{cache:'no-store'});
   if(!response.ok)throw Error('请联网后重新打开作品。');
   return response.json();
  }));
  // Keep the entry as bytes. Only the isolated player interprets it as markup.
  return new TextEncoder().encode(page.replace(/@@asset-(\d+)@@/g,(_,i)=>media[i]));
 }
 const response=await fetch('works/'+encodeURIComponent(work.id)+'.json');if(!response.ok)throw Error('读取作品失败，请刷新重试。');
 return bytes64((await response.json()).data);
}
function downloadBlob(blob,name){
 const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function downloadWork(work){
 if(work.onlineOnly)return;
 try{const data=activeWork===work&&loaded&&!work.revision&&!work.draftToken?loaded:await getBytes(work),model=work.category==='models';
 downloadBlob(new Blob([data],{type:model?'image/png':'text/html'}),work.title+(model?'-'+work.layers+'层.png':'.html'));WorkActivity.record(activityId(work),'downloads');}
 catch(e){el('notice').textContent=e.message;}
}
function showModel(data,count,token){
 const img=new Image(),canvas=node('canvas'),g=canvas.getContext('2d'),ctrl=node('div',null,'model-controls');
 canvas.width=390;canvas.height=225;canvas.id='modelCanvas';canvas.setAttribute('aria-label','像素模型，左右拖动可旋转');
 let angle=-.55,last=0,spin=!matchMedia('(prefers-reduced-motion: reduce)').matches,drag=null;
 function draw(){
  const w=img.width/count,h=img.height,scale=Math.min(290/Math.hypot(w,h),185/(Math.hypot(w,h)*.6+count*.85));
  g.fillStyle='#cadacf';g.fillRect(0,0,390,225);g.fillStyle='#abc1b5';g.beginPath();g.ellipse(195,146,Math.hypot(w,h)*scale*.39,Math.hypot(w,h)*scale*.13,0,0,Math.PI*2);g.fill();
  g.imageSmoothingEnabled=false;
  for(let z=0;z<count;z++){g.save();g.translate(195,Math.round(112+(count/2-z)*scale*.85));g.scale(scale,scale*.6);g.rotate(angle);g.drawImage(img,z*w,0,w,h,-w/2,-h/2,w,h);g.restore();}
 }
 const toggle=action('',()=>{spin=!spin;toggle.textContent=spin?'暂停旋转':'自动旋转';});
 toggle.textContent=spin?'暂停旋转':'自动旋转';ctrl.append(action('↶ 左转',()=>{angle-=Math.PI/8;}),toggle,action('右转 ↷',()=>{angle+=Math.PI/8;}));
 canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId);};canvas.onpointermove=e=>{if(drag!==null){angle+=(e.clientX-drag)*.014;drag=e.clientX;}};
 canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
 img.onload=()=>{if(token!==session)return;if(img.width%count){el('stage').textContent='切片数量与图片宽度不匹配。';return;}
 function tick(t){if(session!==token)return;if(last&&spin&&drag===null)angle+=Math.min(80,t-last)*.00048;last=t;draw();requestAnimationFrame(tick);}requestAnimationFrame(tick);};
 img.onerror=()=>{if(token===session)el('stage').textContent='无法读取切片 PNG。';};
 el('stage').replaceChildren(canvas,ctrl);img.src='data:image/png;base64,'+encode64(data);
}
function showStories(shots){
 const rows=el('viewStoryRows');
 rows.replaceChildren();
 for(const shot of shots){
  if(!shot.src)continue;
  const row=node('article'),img=node('img'),copy=node('div');
  img.src=shot.src;img.alt=shot.label+'实机画面';
  copy.append(node('h3',shot.label));
  if(shot.description)copy.append(node('p',shot.description));
  row.append(img,copy);rows.append(row);
 }
 mountWorkGallery(el('viewStory'));
}
function activityId(work){return work.id || 'preview:'+work.title;}
function showCreator(work){
 const name=work.author || '尚未署名';
 el('creatorName').textContent=name;
 const avatar=el('creatorAvatar');
 avatar.replaceChildren();
 if(work.authorAvatar){
  const img=node('img');img.src=work.authorAvatar;img.alt='';avatar.append(img);
 }else avatar.textContent=Array.from(name)[0];
 const link=el('creatorLink');
 link.removeAttribute('href');
 if(isPublic(work))link.href=work.revision?'creator.html?work='+encodeURIComponent(work.id):'creator.html?author='+encodeURIComponent(name);
 WorkActivity.bind(el('creatorCard'),activityId(work));
}
function showControls(work){
 const controls=el('viewControls'),dl=controls.querySelector('dl');
 dl.replaceChildren();
 for(const [key,label] of Object.entries(work.controls || {})){
  dl.append(node('dt',key),node('dd',label));
 }
 controls.hidden=!dl.childElementCount;
 controls.open=matchMedia('(min-width:821px)').matches;
}
el('viewShare').onclick=()=>{
 const work=activeWork;
 if(!work || !isPublic(work))return;
 const link=new URL(location.pathname,location.origin);
 link.hash=(work.revision?'work=':'game=')+work.id;
 const url=link.href;
 const onShared=()=>WorkActivity.record(activityId(work),'shares');
 const share=matchMedia('(pointer:coarse)').matches ? shareWork : options=>options.openFallback();
 share({title:work.title,text:work.description,url,onShared,openFallback(){
  const dialog=el('shareDialog'),field=dialog.querySelector('textarea'),status=dialog.querySelector('p');
  field.value=url;
  status.textContent='';
  el('copyShare').textContent='复制作品链接';
  el('copyShare').onclick=async()=>{
   if(await copyShareText(field)){onShared();status.textContent='已复制';}
   else status.textContent='请手动复制已选中的内容。';
  };
  dialog.showModal();
 }});
};

function isPublic(work){
 return Boolean(work.id && !work.manage && !work.draftToken && !work.review && !work.bytes);
}
function presentWork(work){
 const game=work.category==='games';
 el('viewer').classList.toggle('game-view',game);
 el('viewer').classList.toggle('private-view',!isPublic(work));
 el('viewShare').hidden=!isPublic(work);
 const icon=el('viewIcon');
 icon.hidden=!game || !work.icon;
 if(!icon.hidden)icon.src=work.icon;else icon.removeAttribute('src');
 showCreator(work);
 showControls(work);
 const tags=Array.isArray(work.tags)?work.tags.filter(t=>typeof t==='string' && t.trim()).map(t=>t.trim()):[];
 el('viewTags').replaceChildren(...Array.from(new Set(tags),tag=>node('li',tag)));
 const cover=el('viewCover');
 const source=game&&(work.cover || (work.coverBytes && 'data:image/png;base64,'+encode64(work.coverBytes)));
 cover.hidden=!source;
 if(source){cover.src=source;cover.alt=work.title+'封面';}else cover.removeAttribute('src');
 showStories(game?(work.screenshots || []):[]);
 return source;
}
let closeBitBoy;
async function openWork(work){
 closeBitBoy?.();closeBitBoy=null;
 el('save').hidden=!!work.onlineOnly;
 el('creatorCard').querySelector('[data-count="downloads"]').parentElement.hidden=!!work.onlineOnly;
 el('playHeader').textContent=work.onlineOnly?'仅限在线游玩':'在线体验';

 const token=++session;activeWork=work;loaded=null;el('save').disabled=true;el('viewTitle').textContent=work.title;el('viewType').textContent=sections[work.category].label+' / '+work.author;
 el('viewDesc').textContent=work.description;el('stage').textContent='正在载入…';if(!el('viewer').open)el('viewer').showModal();
  el('viewer').scrollTop=0;
  el('viewer').classList.toggle('game-view',work.category==='games');
  el('viewShare').hidden=!isPublic(work);
  el('viewer').classList.add('loading-work');
  ownerControls({});
  try{const data=await getBytes(work);if(token!==session)return;loaded=work.onlineOnly?null:data;el('save').disabled=!!work.onlineOnly;ownerControls(work);
 const details=work.category==='games'?readGameDetails(data):{};
 const info={...work,...details};
 if(work.draftToken && work.category==='games'){
   const response=await fetch('/api/drafts/cover',{headers:{Authorization:'Bearer '+work.draftToken}});
   if(response.ok)info.coverBytes=new Uint8Array(await response.arrayBuffer());
   if(token!==session)return;
 }
 if(work.revision && !work.manage && !work.review && !work.cover)
   info.cover='/api/works/'+work.id+'/cover?version='+work.revision;
 const source=presentWork(info);
 el('viewCover').onerror=()=>{el('viewCover').hidden=true;};
 el('viewer').classList.remove('loading-work');
 if(work.category==='models')showModel(data,work.layers,token);
 else{
 const frame=node('iframe');frame.title=work.title;frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
  const config=await draftConfig;if(token!==session)return;
  frame.onload=()=>frame.contentWindow.postMessage(data.slice().buffer,'*');
  frame.src=config?config.sandboxOrigin+'/player.html':'player.html';
 el('stage').replaceChildren(frame);
 if(work.category==='games')closeBitBoy=mountBitBoy({
   frame,root:el('viewer'),anchor:el('viewer').querySelector('.viewer-actions'),
   shellURL:'game-boy/index.html',title:work.title,nested:true,
   cover:details.icon || (source?new URL(source,location.href).href:'')
 });
 }}catch(e){if(token===session)el('stage').textContent=e.message;}
}
el('viewer').onclose=()=>{closeBitBoy?.();closeBitBoy=null;session++;activeWork=null;loaded=null;el('stage').replaceChildren();};
el('save').onclick=()=>activeWork&&downloadWork(activeWork);
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
function exitViewer(){
 if(el('viewer').classList.contains('bb-playing')){el('viewer').dispatchEvent(new Event('bitboy-info'));return;}
 if(/^#(?:game|work)=/.test(location.hash))history.replaceState(null,'',location.pathname+'#'+category());
 if(activeWork?.manage && location.hash==='#manage='+activeWork.id)location.hash='mine';
 el('viewer').close();
}
el('viewer').querySelector('.close').onclick=exitViewer;
el('viewer').oncancel=e=>{e.preventDefault();exitViewer();};
async function route(){
 render();const hash=location.hash;el('notice').textContent='';
 if(el('viewer').open){const closed=new Promise(resolve=>el('viewer').addEventListener('close',resolve,{once:true}));el('viewer').close();await closed;}
 if(hash.startsWith('#game=')){
  const work=catalog.find(w=>!w.revision && w.id===hash.slice(6));
  if(work)await openWork(work);
  else if(ready)el('notice').textContent='找不到这件作品。';
  return;
 }
 if(hash==='#mine'){try{await listMine();}catch(e){el('notice').textContent=e.message;}return;}
 if(hash==='#review'){try{await listReview();}catch(e){el('notice').textContent=e.message;}return;}
 const shared=hash.match(/^#(work|manage)=([0-9a-f-]{36})$/);
 if(shared){const manage=shared[1]==='manage';try{const work=await (await workRequest('/'+shared[2]+(manage?'/manage':''),{privateAccess:manage})).json();if(location.hash===hash)await openWork({...work,manage,author:manage?'我的作品':'分享作品'});}catch(e){el('notice').textContent=e.message;}return;}
 if(!hash.startsWith('#draft='))return;
 const draftToken=hash.slice(7);
 try{const response=await draftRequest('/current',{headers:{Authorization:'Bearer '+draftToken}});
 const work=await response.json();if(location.hash===hash)await openWork({...work,draftToken,author:'私密试玩'});
 }catch(error){if(location.hash===hash)el('notice').textContent=error.message;}
}
onhashchange=route;route();
let catalogRequest=0;
function renderCatalogPage(){if(!['#mine','#review'].includes(location.hash)&&!location.hash.startsWith('#manage='))render();}
// A first-party release may point to a specific published account version.
// Always fetch the public record before listing it. A blocked, withdrawn or
// superseded version must disappear, including when the API is unavailable.
async function releasedWork(entry){
 try{
  const record=await (await workRequest('/'+entry.id)).json();
  if(record.published && !record.blocked && record.id===entry.id && record.revision===entry.revision)
   return {...entry,...record};
 }catch{}
 return null;
}
async function refreshCatalog(){
 const request=++catalogRequest;
 try{const response=await fetch('catalog.json',{cache:'no-cache'});if(!response.ok)throw Error();const entries=await response.json();
 const legacy=entries.filter(work=>!work.revision);
 if(request!==catalogRequest)return;
 if(!ready){
  catalog=legacy;ready=true;renderCatalogPage();
  const id=new URLSearchParams(location.search).get('work');
  if(id && legacy.some(w=>w.id===id) && !location.hash.includes('='))history.replaceState(null,'',location.pathname+'#game='+id);
  if(location.hash.startsWith('#game='))await route();
 }
 if(await draftConfig){
  const [dynamic,releases]=await Promise.all([
   fetch('/api/catalog',{cache:'no-store'}),
   Promise.all(entries.filter(work=>work.revision).map(releasedWork))
  ]);
  if(!dynamic.ok)throw Error();
  const works=await dynamic.json();
  if(request!==catalogRequest)return;
  const published=releases.filter(Boolean);
  const ids=new Set(published.map(work=>work.id));
  catalog=[...published,...works.filter(work=>!ids.has(work.id)),...legacy];
  renderCatalogPage();
 }
 }catch{if(request===catalogRequest)el('notice').textContent='作品目录载入失败，请刷新页面重试。';}
}
refreshCatalog();
draftConfig.then(config=>{if(config?.clerkIssuer){const mine=node('a','我的作品');mine.href='#mine';document.querySelector('nav').append(mine);
 if(location.hash==='#mine')mine.setAttribute('aria-current','page');else if(location.hash==='#review'||location.hash.startsWith('#manage='))mine.setAttribute('aria-current','location');}}).catch(()=>{});
