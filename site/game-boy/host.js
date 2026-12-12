// Keep exactly one game frame, with its existing sandbox, across both views.
function mountBitBoy({frame, root, anchor, shellURL, title, cover, nested=false}) {
  const mobile = matchMedia('(max-width:820px), (pointer:coarse) and (max-height:540px)');
  let shell, menu, controls, screen, playing=false;
  // The production player wraps the game in a second, opaque sandbox.
  let innerGame;
  function send(target,type,data={}){
    const receiver=target===frame && nested ? innerGame : target?.contentWindow;
    receiver?.postMessage({type:'bitboy:'+type,...data},'*');
  }
  const abort = new AbortController();
  const options = {signal:abort.signal};
  function sync() {
    if(!menu)return;
    const visible = playing && screen?.visible && !document.hidden;
    frame.classList.toggle('bb-screen',Boolean(visible));
    if (visible) {
      for (const key of ['left','top','width','height']) frame.style.setProperty('--bb-'+key,screen[key]+'px');
    }
    const paused = playing ? !visible : mobile.matches || document.hidden;
    send(frame,'state',{active:playing,paused});
  }
  function select(play) {
    playing=play;
    root.classList.toggle('bb-playing',play);
    document.documentElement.classList.toggle('bb-lock',play);
    if(play) {
      if(!shell) {
        shell=document.createElement('iframe');
        shell.className='bb-shell';
        shell.title='BitBoy · '+title;
        shell.src=shellURL+'?player';
        shell.setAttribute('sandbox','allow-scripts');
        root.append(shell);
      }
      shell.hidden=false;
      send(shell,'sync');
      shell.focus({preventScroll:true});
    } else {
      if(shell) { send(shell,'hide');shell.hidden=true; }
      if(!matchMedia('(pointer:coarse)').matches) menu.querySelector('button').focus({preventScroll:true});
      root.scrollTop=0;
      if(root===document.body) window.scrollTo(0,0);
    }
    sync();
  }
  function configure(labels) {
    if(menu || !labels || typeof labels!=='object')return;
    controls={};
    for(const key of ['方向键','A','B','X','Y','SELECT','START']){
      if(typeof labels[key]==='string')controls[key]=labels[key].slice(0,120);
    }
    if(!Object.keys(controls).length)return;
    menu=document.createElement('div');
    menu.className='bb-entry';
    const play=document.createElement('button');
    play.textContent='进入 BitBoy';
    play.onclick=()=>select(true);
    menu.append(play);
    anchor.prepend(menu);
    root.classList.add('bb-ready');
    if(mobile.matches || location.hash==='#bitboy')select(true);
    else send(frame,'state',{active:false,paused:false});
  }
  function receive(event) {
    const data=event.data;
    if(data?.type==='bitboy:available' && event.source && !menu) {
      if(nested){
        if(event.source.parent!==frame.contentWindow)return;
        innerGame=event.source;
      }else if(event.source!==frame.contentWindow)return;
      configure(data.controls);
      return;
    }
    if(!shell || event.source!==shell.contentWindow || !data)return;
    if(data.type==='bitboy:ready')send(shell,'load',{title,cover,controls});
    if(data.type==='bitboy:screen'){screen=data;sync();}
    if(!playing)return;
    if(data.type==='bitboy:volume')send(frame,'volume',{muted:!!data.muted});
    if(data.type==='bitboy:info')select(false);
    if(data.type==='bitboy:key' && screen?.visible)send(frame,'key',{key:data.key,down:data.down});
  }
  root.addEventListener('bitboy-info',()=>select(false),options);
  window.addEventListener('message',receive,options);
  document.addEventListener('visibilitychange',sync,options);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape' && playing){e.preventDefault();select(false);}
  },options);
  mobile.addEventListener('change',()=>{if(menu)select(mobile.matches);},options);
  const probe=()=>send(frame,'probe');
  frame.addEventListener('load',probe,options);
  probe();
  return ()=>{
    abort.abort();
    shell?.remove();menu?.remove();
    root.classList.remove('bb-ready','bb-playing');
    document.documentElement.classList.remove('bb-lock');
  };
}
