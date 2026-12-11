(() => {
  'use strict';
  const canvas = document.querySelector('canvas');
  const g = canvas.getContext('2d');
  const status = document.querySelector('#status');
  const room = document.querySelector('#room');
  const furniture = document.querySelector('#furniture');
  const moku = document.querySelector('#moku');
  const TAU = 2 * Math.PI;
  const keys = new Set();
  const stations = {
    shelf: {name:'书柜', at:[88,134], art:[53,47,61,81], depth:126},
    desk: {name:'书桌', at:[176,136], art:[135,74,78,55], depth:128},
    lamp: {name:'床头灯', at:[240,124], art:[229,82,21,36], depth:117},
    bed: {name:'小床', at:[248,152], art:[252,86,70,74], depth:158},
    plant: {name:'盆栽', at:[288,188], art:[3,136,42,58], offset:286, depth:192},
    chest: {name:'玩具箱', at:[92,184], art:[44,155,40,30], depth:184},
    train: {name:'小火车', at:[153,176]},
  };
  const blocks = [[50,115,117,130],[131,115,215,132],[225,115,251,118],
    [251,115,323,162],[293,174,333,195],[40,167,86,187]];
  const pet = {x:178,y:169,angle:-.30,walk:0,action:'',age:0,poseX:0,poseY:0};
  let route = [], arrival = '', carriedBook = false, idle = 0, clock = 0, previous = 0;
  let page = 0, stars = 0, night = false, typedAt = -5, wateredAt = -5;
  let railAngle = Math.PI / 2, trainStart = railAngle, pushedAt = -8, marker = null;
  const rail = {x:176,y:178,rx:29,ry:10};
  const distance = (x,y,a,b) => Math.hypot(x-a,y-b);
  const inside = (x,y,[a,b,c,d]) => x>=a && y>=b && x<=c && y<=d;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const ease = v => {v=clamp(v,0,1); return v*v*(3-2*v)};
  function walkable(x,y) {
    const edge = 55-(y-119)*.36;
    return y>=120 && y<=207 && x>=edge && x<=360-edge && !blocks.some(b=>inside(x,y,b));
  }
  // Four-pixel floor grid. Route to the nearest reachable cell, including taps at a wall.
  function pathTo(tx,ty) {
    const cell = (x,y) => Math.round(y/4)*90+Math.round(x/4);
    const coords = id => [(id%90)*4,Math.floor(id/90)*4];
    let start = cell(pet.x,pet.y);
    if (!walkable(...coords(start))) {
      const candidates = [start-90,start+90,start-1,start+1,start-91,start+91,start-89,start+89];
      start = candidates.find(id=>walkable(...coords(id)));
      if (start === undefined) return [];
    }
    const queue = [start], parent = new Map([[start,-1]]);
    let best=start, closest=Infinity;
    for(let i=0;i<queue.length;i++) {
      const id=queue[i], [x,y]=coords(id), gap=distance(x,y,tx,ty);
      if(gap<closest){closest=gap;best=id}
      if(gap<2)break;
      for(const [dx,dy] of [[0,4],[4,0],[0,-4],[-4,0],[4,4],[-4,4],[4,-4],[-4,-4]]) {
        const next=cell(x+dx,y+dy);
        if(parent.has(next)||!walkable(x+dx,y+dy)||!walkable(x+dx,y)||!walkable(x,y+dy))continue;
        parent.set(next,id);queue.push(next);
      }
    }
    const path=[];
    for(let id=best;id!==start;id=parent.get(id))path.push(coords(id));
    path.reverse();
    if(closest<=3 && walkable(tx,ty))path.push([tx,ty]);
    return path;
  }
  function leave() {
    pet.action='';pet.age=0;arrival='';route=[];carriedBook=false;marker=null;
  }
  function go(x,y,then='') {
    leave(); idle=0;route=pathTo(x,y);arrival=then;
    marker=route.length?{point:route.at(-1),time:clock}:null;
    if(!then)status.textContent='Moku 在房间里散步。';
  }
  function startTrain() {
    trainStart=railAngle;pushedAt=clock;pet.age=0;
    status.textContent='Moku 推了一把，小火车出发了。';
  }
  function water() { wateredAt=clock;status.textContent='水珠落在叶子上，又弹了起来。' }
  function typeStar() { stars=(stars%8)+1;typedAt=clock;status.textContent=`屏幕上亮起了 ${stars} 颗星。` }
  function turnPage() { page=(page+1)%3;status.textContent=['这一页画着小火车。','这一页画着窗边的花。','这一页画着睡着的 Moku。'][page] }
  function use(id) {
    idle=0;
    if(id==='lamp') {night=!night;status.textContent=night?'灯熄了，窗边还留着一点光。':'床头灯亮了。';return}
    if(pet.action===id) {
      if(id==='desk')typeStar();
      if(id==='plant')water();
      if(id==='bed') {go(236,164);status.textContent='Moku 伸了个懒腰，起床了。'}
      if(id==='train' && clock-pushedAt>4)go(...trainApproach(),'train');
      return;
    }
    if(id==='shelf'&&pet.action==='read') {turnPage();return}
    const target=id==='chest'?'train':id;
    const point=target==='train'?trainApproach():stations[target].at;
    go(...point,target);status.textContent=`Moku 走向${stations[target].name}。`;
  }
  function trainPoint(angle) {return [rail.x+rail.rx*Math.cos(angle),rail.y+rail.ry*Math.sin(angle)]}
  function trainApproach() {const [x,y]=trainPoint(railAngle);return [x-10,y+3]}
  function arrive() {
    if(!arrival)return;
    pet.action=arrival;arrival='';pet.age=0;marker=null;
    switch(pet.action) {
      case 'train': startTrain();break;
      case 'desk': pet.angle=.36;typeStar();break;
      case 'bed': pet.angle=-.3;status.textContent='Moku 钻进了被窝。';break;
      case 'plant': pet.angle=-1.2;water();break;
      case 'shelf': pet.angle=Math.PI;status.textContent='Moku 挑了一本绘本。';break;
      case 'read': carriedBook=false;pet.angle=.15;page=2;turnPage();break;
      case 'watch': pet.angle=2.8;status.textContent='Moku 在窗前看了一会儿晚霞。';break;
      case 'chase': pet.angle=-.45;status.textContent='Moku 追上了小火车。';break;
    }
  }
  function nearest() {
    if(pet.action==='read')return 'shelf';
    if(stations[pet.action])return pet.action;
    let best='', gap=32;
    for(const [id,s] of Object.entries(stations)) {
      const [x,y]=id==='train'?trainApproach():s.at;
      const d=distance(x,y,pet.x,pet.y);if(d<gap){best=id;gap=d}
    }
    return best;
  }
  function move(dx,dy,dt) {
    if(!dx&&!dy)return false;
    const oldX=pet.x,oldY=pet.y;
    if(walkable(pet.x+dx,pet.y))pet.x+=dx;
    if(walkable(pet.x,pet.y+dy))pet.y+=dy;
    if(distance(oldX,oldY,pet.x,pet.y)<.001)return false;
    const desired=Math.atan2(-(pet.x-oldX),(pet.y-oldY)*1.7);
    pet.angle+=Math.atan2(Math.sin(desired-pet.angle),Math.cos(desired-pet.angle))*Math.min(1,dt*18);
    pet.walk+=distance(oldX,oldY,pet.x,pet.y)*.44;return true;
  }
  function update(dt) {
    clock+=dt;pet.age+=dt;idle+=dt;
    const held=(...codes)=>codes.some(c=>keys.has(c));
    const dx=+held('ArrowRight','KeyD')-held('ArrowLeft','KeyA');
    const dy=+held('ArrowDown','KeyS')-held('ArrowUp','KeyW');
    let moving=false;
    if(dx||dy) {
      if(pet.action||arrival||route.length){leave();status.textContent='Moku 在房间里散步。'}
      idle=0;const step=dt*46/Math.hypot(dx,dy);moving=move(dx*step,dy*step*.78,dt);
    } else if(route.length) {
      const [x,y]=route[0], gap=distance(pet.x,pet.y,x,y), step=Math.min(gap,dt*46);
      if(gap) moving=move((x-pet.x)/gap*step,(y-pet.y)/gap*step,dt);
      if(gap<.01||!moving||gap<=step)route.shift();
      idle=0;
    } else if(arrival)arrive();
    const sincePush=clock-pushedAt;
    if(sincePush>=0 && sincePush<=4.1)railAngle=trainStart+(1-Math.pow(1-clamp((sincePush-.22)/3.7,0,1),1.6))*Math.PI;
    if(pet.action==='train') {
      const [x,y]=trainPoint(railAngle);pet.angle=Math.atan2(pet.x-x,(y-pet.y)*1.7);
      if(sincePush>4)go(...trainApproach(),'chase');
    }
    if(pet.action==='shelf'&&pet.age>.65) {go(178,164,'read');carriedBook=true}
    if(idle>25&&!route.length&&!arrival && ['', 'chase','watch'].includes(pet.action)) {
      if(pet.action==='watch')go(178,163,'read');else go(208,137,'watch');
    }
    // Keep the floor anchor reachable while climbing, settling or getting back down.
    const climb=ease(pet.age/.88);
    let targetX=0,targetY=0;
    if(pet.action==='bed'){targetX=33*climb;targetY=-38*climb-5*Math.sin(climb*Math.PI)}
    if(pet.action==='desk'){targetX=-2*climb;targetY=-22*climb-3*Math.sin(climb*Math.PI)}
    pet.poseX+=(targetX-pet.poseX)*Math.min(1,dt*15);pet.poseY+=(targetY-pet.poseY)*Math.min(1,dt*15);
    return moving;
  }
  function rect(x,y,w,h,color) {g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h)}
  function ellipse(x,y,rx,ry,color) {g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill()}
  function track() {
    for(let i=0;i<34;i++) {
      const a=i*TAU/34,[x,y]=trainPoint(a);rect(x-1,y-1,3,3,'#906e58');
    }
    g.strokeStyle='#ad8b70';g.beginPath();g.ellipse(rail.x,rail.y,rail.rx,rail.ry,0,0,TAU);g.stroke();
  }
  function drawTrain() {
    const bodies=[['#8caaa1','#617e78'],['#d1aa65','#997f53'],['#ce7d61','#9a5648']];
    const cars=bodies.map(([color,shade],i)=>{
      const a=railAngle-(2-i)*.36,[x,y]=trainPoint(a);return {x:Math.round(x),y:Math.round(y),color,shade,i,a};
    });
    for(const {x,y,color,shade,i,a} of cars.sort((a,b)=>a.y-b.y)) {
      const w=Math.round(4+5*Math.abs(Math.sin(a)));
      rect(x-w/2,y-3,w,4,shade);rect(x-w/2,y-4,w,2,color);
      rect(x-w/2,y,2,2,'#464348');rect(x+w/2-2,y,2,2,'#464348');
      if(i===2) {
        const front=-Math.sign(Math.sin(a)||1);
        rect(x-front*2-1,y-8,4,5,'#b66554');rect(x-front*2,y-7,2,2,'#ffe0a8');
        rect(x-front*2-2,y-9,6,2,'#52675e');rect(x+front*2,y-7,2,3,'#50434a');
        rect(x+front*2-1,y-7,4,1,'#d7b17c');
      }
    }
  }
  function book(x,y) {
    rect(x-8,y-4,16,8,'#865e52');rect(x-7,y-5,6,7,'#f6dfae');rect(x,y-5,7,7,'#ebc999');
    rect(x-5,y-3,3,2,['#c16f55','#729375','#474652'][page]);rect(x+2,y-3,4,1,'#b69272');rect(x+2,y,3,1,'#b69272');
  }
  function drawPet(moving) {
    const x=pet.x+pet.poseX, y=pet.y+pet.poseY;
    const asleep=pet.action==='bed', atDesk=pet.action==='desk';
    const blink=(clock+1)%4.1<.13, stride=Math.sin(pet.walk);
    let row=blink?7:0;
    if(moving)row=stride>0?1:2;
    if(atDesk)row=clock-typedAt<.38?4:3;
    if(pet.action==='chase'&&pet.age<1.2)row=5;
    if(asleep)row=6;
    let squash=1+.012*Math.sin(clock*2.5),lift=moving?Math.abs(stride)*1.8:0;
    if(pet.action==='train'&&pet.age<.45)squash-=.12*Math.sin(pet.age/.45*Math.PI);
    if(pet.action==='read')squash=.84;
    if(asleep)squash=1-ease(pet.age/1.1)*.47+.014*Math.sin(clock*2);
    const turn=(Math.round(pet.angle/TAU*16)%16+16)%16;
    const width=Math.round(43/Math.sqrt(squash)),height=Math.round(50*squash);
    if(!asleep&&!atDesk)ellipse(x,y+2,11,3,'#896855');
    g.drawImage(moku,turn*48,row*56,48,56,Math.round(x-width/2),Math.round(y-height*44/56-lift),width,height);
    if(carriedBook || pet.action==='read')book(Math.round(x),Math.round(y)-4);
    if(asleep&&pet.age>.5) {
      // Quilt foreground covers the tucked-in body while its ears stay above the hem.
      const top=120-Math.round(ease((pet.age-.5)/.8)*10);
      g.drawImage(furniture,263,115,40,19,263,top,40,20);
      rect(264,top,38,2,'#efc49a');
      if(pet.age>2) {const h=Math.floor(clock*2)%4;rect(297+h,91-h,4,1,'#f7e1ba');rect(299+h,92-h,1,1,'#f7e1ba');rect(297+h,93-h,4,1,'#f7e1ba')}
    }
    if(pet.action==='plant') {
      const t=clock-wateredAt,tilt=t<1.2?2:0;
      rect(x+6,y-8,9,7,'#719992');rect(x+12,y-8,4,3,'#517e79');rect(x+15,y-9+tilt,3,2,'#91b6a3');
      if(t<1.15)for(let i=0;i<4;i++){const u=(t*1.6+i/4)%1;rect(x+18+u*7,y-7-u*4+u*u*9,1,2,'#c0dfd1')}
    }
  }
  function drawProp(id) {
    const s=stations[id], [x,y,w,h]=s.art, dest=x+(s.offset||0);
    const sway=id==='plant'&&clock-wateredAt<1.7?Math.round(Math.sin((clock-wateredAt)*13)):0;
    if(sway){g.drawImage(furniture,x,y,w,34,dest+sway,y,w,34);g.drawImage(furniture,x,y+34,w,h-34,dest,y+34,w,h-34)}
    else g.drawImage(furniture,x,y,w,h,dest,y,w,h);
    if(id==='desk')for(let i=0;i<stars;i++) {
      const xx=159+i%4*5, yy=80+Math.floor(i/4)*5;
      rect(xx+1,yy,1,3,'#f8db9d');rect(xx,yy+1,3,1,'#f8db9d');
    }
  }
  function draw(moving) {
    g.drawImage(room,0,0);track();
    if(marker&&clock-marker.time<1){const [x,y]=marker.point;rect(x-3,y,2,2,'#ffe3b2');rect(x+1,y-2,2,2,'#ffe3b2')}
    const layers=Object.entries(stations).filter(([,s])=>s.art).map(([id,s])=>[s.depth,()=>drawProp(id)]);
    layers.push([trainPoint(railAngle)[1]+1,drawTrain]);
    const depth=pet.action==='desk'?130:pet.action==='bed'?160:pet.y;
    layers.push([depth,()=>drawPet(moving)]);
    layers.sort((a,b)=>a[0]-b[0]).forEach(([,paint])=>paint());
    if(night) {
      g.fillStyle='rgba(30,39,77,.46)';g.fillRect(0,0,360,228);
      rect(231,92,16,2,'#a99b84');
    }
    for(let i=0;i<4;i++) {
      const t=clock*.21+i*1.7;
      rect(149+i*14+Math.sin(t)*6,53+((t*3+i*13)%48),1,1,night?'#a39e91':'#ffdb9e');
    }
  }
  function hitAt(x,y) {
    if(pet.action==='read' && distance(x,y,pet.x,pet.y-7)<15)return 'shelf';
    const [tx,ty]=trainPoint(railAngle);
    if(distance(x,y,tx,ty-3)<13 || Math.abs(x-rail.x)<rail.rx+3 && Math.abs(y-rail.y)<rail.ry+2)return 'train';
    for(const [id,s] of Object.entries(stations).filter(([,s])=>s.art).sort((a,b)=>b[1].depth-a[1].depth)) {
      const [a,b,w,h]=s.art, left=a+(s.offset||0);
      if(inside(x,y,[left,b,left+w,b+h]))return id;
    }
    return '';
  }
  canvas.addEventListener('pointerdown',e=>{
    canvas.focus();document.querySelector('details').open=false;
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*360/r.width,y=(e.clientY-r.top)*228/r.height;
    const id=hitAt(x,y);
    if(id)use(id);else if(y>=115)go(x,y);
  });
  const movement=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS'];
  window.addEventListener('keydown',e=>{
    if(e.target.closest('summary,details'))return;
    if(movement.includes(e.code)){e.preventDefault();keys.add(e.code)}
    if(e.code==='Space'){e.preventDefault();if(!e.repeat){const id=nearest();if(id)use(id);else status.textContent='走近家具，再按空格。'}}
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
  document.addEventListener('visibilitychange',()=>{keys.clear();previous=0});
  function frame(now) {
    const dt=previous?Math.min((now-previous)/1000,.05):0;previous=now;
    draw(update(dt));requestAnimationFrame(frame);
  }
  Promise.all([room,furniture,moku].map(im=>im.decode())).then(()=>{
    g.imageSmoothingEnabled=false;requestAnimationFrame(frame);
  }).catch(()=>{status.textContent='小屋图片未能载入，请重新打开作品。'});
})();
