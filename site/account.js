'use strict';
let clerkReady;
async function clerkClient(){
 if(!clerkReady)clerkReady=(async()=>{
  const config=await draftConfig,issuer=new URL(config.clerkIssuer);
  const script=document.createElement('script');script.crossOrigin='anonymous';
  script.dataset.clerkPublishableKey=config.clerkPublishableKey;
  script.src=issuer.origin+'/npm/@clerk/clerk-js@6.50.2/dist/clerk.browser.js';
  await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=()=>reject(Error('登录服务未能加载。'));document.head.append(script);});
  await window.Clerk.load();return window.Clerk;
 })().catch(error=>{clerkReady=null;throw error;});
 return clerkReady;
}
async function sessionHeaders(){
 const clerk=await clerkClient();
 if(!clerk.session){
  sessionStorage.setItem('bitendo-return',location.hash);
  await clerk.redirectToSignIn({redirectUrl:location.origin+'/?resume=1',signInForceRedirectUrl:location.origin+'/?resume=1',signUpForceRedirectUrl:location.origin+'/?resume=1'});
  throw Error('正在前往登录…');
 }
 return {Authorization:'Bearer '+await clerk.session.getToken()};
}
async function workRequest(path,{privateAccess=false,body}={}){
 const headers=privateAccess?await sessionHeaders():{};
 const options={headers,cache:'no-store'};
 if(body!==undefined){headers['Content-Type']='application/json';options.method='POST';options.body=JSON.stringify(body);}
 const response=await fetch('/api/works'+path,options);
 if(!response.ok)throw Error((await response.json()).error||'作品操作失败。');return response;
}
function ownerControls(work,showLink=false){
 el('ownerControls')?.remove();
 if(!work.manage&&!work.review&&!work.draftToken)return;
 const controls=node('section'),status=node('p'),buttons=node('div',null,'actions');
 controls.id='ownerControls';status.setAttribute('role','status');controls.append(status,buttons);el('viewer').append(controls);
 function button(label,fn,style){
  const b=action(label,async()=>{
   const group=controls.querySelectorAll('button');for(const item of group)item.disabled=true;
   try{await fn();}catch(error){status.textContent=error.message;}finally{for(const item of group)item.disabled=false;}
  },style);
  if(style==='danger'){const row=node('div',null,'danger-row');row.append(b);controls.append(row);}else buttons.append(b);
 }
 function confirmRemoval(){return window.confirm('下架《'+work.title+'》？公开分享链接将失效，首页也会移除这件作品。');}
 if(work.draftToken)button('登录并认领草稿',async()=>{
  const result=await (await workRequest('/claim',{privateAccess:true,body:{token:work.draftToken}})).json();
  location.replace('#manage='+result.id);
 });
 if(work.review){
  async function moderate(op){
   if(op==='block'&&!confirmRemoval())return;
   await adminRequest('/'+work.id+'/'+op,{revision:work.revision});
   if(activeWork===work)el('viewer').close();
   await Promise.all([refreshCatalog(),location.hash==='#review'&&listReview()]);
  }
  status.textContent=work.blocked?'已下架，公开链接已停用。':work.featured?'此版本已收录到首页。':'此版本已公开，等待首页收录。';
  if(work.blocked)button('恢复公开访问',()=>moderate('restore'),'primary');
  else{if(!work.featured)button('将此版本收录到首页',()=>moderate('feature'),'primary');button('管理员下架',()=>moderate('block'),'danger');}
 }
 if(!work.manage)return;
 status.textContent=work.blocked?'管理员已下架此作品，恢复访问前无法分享。':work.published?'此版本已发布。':work.hasPublishedVersion?'新版草稿已保存，分享链接仍指向上一版。':'此版本为私密草稿。';
 if(!work.published)button(work.blocked?'提交此版本供复核':'确认发布此版本',async()=>{
  const result=await (await workRequest('/'+work.id+'/publish',{privateAccess:true,body:{revision:work.revision}})).json();
  Object.assign(work,{published:true,hasPublishedVersion:true,blocked:result.blocked});
  if(activeWork===work)ownerControls(work,!result.blocked);await refreshCatalog();
 },'primary');
 if(work.hasPublishedVersion&&!work.blocked){
  const link=node('a','打开已发布作品 ↗');link.href=location.origin+'/#work='+work.id;link.target='_blank';link.rel='noopener';
  const field=node('input');field.readOnly=true;field.value=link.href;field.setAttribute('aria-label','分享链接');field.onclick=()=>field.select();
  const share=node('div',null,'share-link');share.append(field,link);share.hidden=!showLink;controls.append(share);
  button('查看分享链接',()=>{share.hidden=false;field.focus();field.select();});
 }
 button('上传新版',()=>{el('viewer').close();openUpload(work);});
 if(work.hasPublishedVersion)button('下架作品',async()=>{
  if(!confirmRemoval())return;
  await workRequest('/'+work.id+'/withdraw',{privateAccess:true,body:{}});
  Object.assign(work,{published:false,hasPublishedVersion:false});if(activeWork===work)ownerControls(work);await refreshCatalog();
 },'danger');
}
async function listMine(){
 const response=await workRequest('/mine',{privateAccess:true});const works=await response.json();
 if(location.hash!=='#mine')return;
 const box=el('feature');box.replaceChildren();
 if(response.headers.get('X-Bitendo-Admin')==='true'){const admin=node('a','审核公开作品 →','button');admin.href='#review';box.append(admin);}
 for(const work of works){const link=node('a',work.title,'work-link');link.href='#manage='+work.id;box.append(link);}
 if(!works.length)box.append(node('p','还没有认领的作品。'));
}
async function adminRequest(path,data){
 const headers=await sessionHeaders();const options={headers,cache:'no-store'};
 if(data){headers['Content-Type']='application/json';options.method='POST';options.body=JSON.stringify(data);}
 const response=await fetch('/api/admin/works'+path,options);if(!response.ok)throw Error((await response.json()).error);return response;
}
async function listReview(){
 const items=await (await adminRequest('')).json();if(location.hash!=='#review')return;
 const box=el('feature');box.replaceChildren();
 for(const work of items){const row=node('p'),label=work.blocked?'已下架':work.featured?'首页已收录':'待收录';row.append(action(work.title+' · '+label,()=>openWork({...work,review:true})));box.append(row);}
 if(!items.length)box.append(node('p','暂时没有已发布作品。'));
}
if(location.search.includes('resume=1')){
 const hash=sessionStorage.getItem('bitendo-return')||'#mine';sessionStorage.removeItem('bitendo-return');const url=new URL(location.href);url.searchParams.delete('resume');url.hash=hash;history.replaceState(null,'',url);
}
