'use strict';
let clerkReady;
async function clerkClient(){
 if(!clerkReady)clerkReady=(async()=>{
  const config=await draftConfig,issuer=new URL(config.clerkIssuer);
  const script=document.createElement('script');script.crossOrigin='anonymous';
  script.dataset.clerkPublishableKey='pk_test_'+btoa(issuer.host+'$').replace(/=+$/,'');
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
function ownerControls(work){
 const controls=el('ownerControls') || node('div',null,'actions');controls.id='ownerControls';controls.replaceChildren();el('viewer').append(controls);
 function button(label,fn){const b=action(label,async()=>{b.disabled=true;try{await fn();}catch(error){el('viewDesc').textContent=error.message;}finally{b.disabled=false;}});controls.append(b);}
 if(work.draftToken)button('登录并认领草稿',async()=>{
  const result=await (await workRequest('/claim',{privateAccess:true,body:{token:work.draftToken}})).json();
  location.replace('#manage='+result.id);
 });
 if(work.review){
  async function moderate(op){await adminRequest('/'+work.id+'/'+op,{revision:work.revision});el('viewer').close();await listReview();}
  if(work.blocked)button('恢复公开访问',()=>moderate('restore'));
  else{if(!work.featured)button('将此版本收录到首页',()=>moderate('feature'));button('管理员下架',()=>moderate('block'));}
 }
 if(!work.manage)return;
 button(work.published?'查看分享链接':'确认发布此版本',async()=>{
  const result=await (await workRequest('/'+work.id+'/publish',{privateAccess:true,body:{revision:work.revision}})).json();
  if(result.blocked){el('viewDesc').textContent='已提交此版本，等待管理员恢复公开访问。';return;}
  const link=node('a','打开已发布作品');link.href=result.url;link.target='_blank';link.rel='noopener';
  const field=document.createElement('input');field.readOnly=true;field.value=result.url;field.setAttribute('aria-label','分享链接');field.onclick=()=>field.select();controls.append(field,link);
 });
 button('上传新版',()=>{el('viewer').close();el('upload').click();form.dataset.update=work.id;});
 button('下架作品',async()=>{await workRequest('/'+work.id+'/withdraw',{privateAccess:true,body:{}});await route();el('viewDesc').textContent='作品已下架。';});
}
async function listMine(){
 const response=await workRequest('/mine',{privateAccess:true});const works=await response.json();
 const box=el('feature');box.replaceChildren(node('h2','我的作品'));
 for(const work of works){const link=node('a',work.title);link.href='#manage='+work.id;box.append(link,document.createElement('br'));}
 if(!works.length)box.append(node('p','还没有认领的作品。'));
 if(response.headers.get('X-Bitendo-Admin')==='true'){const admin=node('a','审核公开作品');admin.href='#review';box.append(admin);}
}
async function adminRequest(path,data){
 const headers=await sessionHeaders();const options={headers,cache:'no-store'};
 if(data){headers['Content-Type']='application/json';options.method='POST';options.body=JSON.stringify(data);}
 const response=await fetch('/api/admin/works'+path,options);if(!response.ok)throw Error((await response.json()).error);return response;
}
async function listReview(){
 const items=await (await adminRequest('')).json();if(location.hash!=='#review')return;
 const box=el('feature');box.replaceChildren(node('h2','审核公开作品'));el('more').replaceChildren();
 for(const work of items){const row=node('p'),label=work.blocked?'已下架':work.featured?'首页已收录':'待收录';row.append(action(work.title+' · '+label,()=>openWork({...work,review:true})));box.append(row);}
 if(!items.length)box.append(node('p','暂时没有已发布作品。'));
}
if(location.search.includes('resume=1')){
 const hash=sessionStorage.getItem('bitendo-return')||'#mine';sessionStorage.removeItem('bitendo-return');const url=new URL(location.href);url.searchParams.delete('resume');url.hash=hash;history.replaceState(null,'',url);
}
