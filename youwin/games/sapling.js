// ---------- Sapling ----------
// It withers for as long as you watch it. Refreshing a withering tree revives it, and refreshing a healthy one makes it grow.
GAMES.sapling=(()=>{
const SAVE='you-win-sapling',STAGES=10,LIFE=20,HEALTHY=.2; // refreshes to grow, seconds until the last leaves are down, how much withering still counts as healthy
const box=$('#sapling'),cv=$('#sapling canvas');
// g: times grown. w: how withered, 0 to 1. down: the leaves on the ground.
const fresh=()=>({g:0,w:0,dead:false,won:false,down:[]});
const LAST=.72,BEAT=.8; // when the last leaf starts to fade, and the seconds between the last landing and "You lose"
const FADE=.13; // how much withering it takes a leaf to go from full color to gray
let s=fresh(),raf=0,then=0,saved=0,from=null,W=0,H=0,drawn=0,rest=0;
let held=null; // the fallen leaf in the player's hand
let air=[],seen=0,left=1,quiet=0,kind=null,view={}; // leaves on their way down, how many still hang on the tree, seconds since the last one landed, how withered it was when last drawn, which plan was drawn, the space around the tree
const save=()=>{try{store.setItem(SAVE,JSON.stringify({...s,down:[...s.down,...[...air,...held?[held]:[]].map(flatten)]}))}catch{}}; // a leaf in the air is saved where it will land
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);

// The level is drawn in ink (ink.js). Its look comes from the design panel (design.js).
const design=Design.level('The Tree Game',{ink2:'green',shift:3.5},()=>{dress();paintNow(performance.now())},'sapling');

// The full tree is worked out once, from a fixed seed. Growing plays its branches in. A thick pen gets a simpler tree with fewer, larger leaves.
const S=500; // the full tree's height in drawing units
function plan(big){
  let seed=11;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const vary=(a,b)=>a+(b-a)*rnd(),branches=[],leaves=[];
  const LEN=[.5,.3,.19],KIDS=big?[5,2,0]:[6,3,0],BORN=[[-1,-1],[.02,.4],[.35,.78]],LEAVES=big?[4,3,2]:[5,5,5];
  (function grow(parent,at,turn,d,side,n){
    const early=d===1&&(n===1||n===2),b={parent,at,turn,d,len:LEN[d]*(d?vary(.85,1.12):1)*(d===1&&at===1?.85:1),bend:d?vary(-.25,.25)-side*.16:.05,born:early?-.12:vary(...BORN[d]),sway:vary(0,6.28),id:branches.length};
    branches.push(b);
    for(let i=0,m=LEAVES[d];i<m;i++){
      const tip=i===m-1;
      leaves.push({b,tip,at:tip?1:mix(d?.3:.45,1,(i+1)/m),turn:tip?vary(-.2,.2):(i%2?1:-1)*vary(.7,1.1),size:vary(.88,1.12),wilt:.02+.71*rnd(),id:leaves.length});
    }
    for(let i=0,m=KIDS[d];i<m;i++){
      const lead=i===m-1,k=lead?0:(i%2?1:-1);
      grow(b,lead?1:mix(d?.4:.45,.95,(i+rnd()*.5)/(m-1)),lead?vary(-.15,.15):k*vary(.6,1),d+1,k,i);
    }
  })(null,0,0,0,0,0);
  leaves.sort((a,b)=>b.tip-a.tip||a.b.d-b.b.d); // the tips get their leaf first, the rest go where there's room
  const T={branches,leaves,rooms:{}};fill(T,big,rnd);return T;
}
// The branches above leave gaps, so the full tree is checked spot by spot across a round crown, and a leaf grows into every gap, on a new twig if no branch is near.
function fill(T,big,rnd){
  const z=leafSize(1,big),step=z*(big?.62:.6),put=[...room(T,STAGES,big,big?9:6)].map(f=>{const q=point(f.b,f.at),a=q.a+f.turn;return[q.x+Math.cos(a)*z*.5,q.y+Math.sin(a)*z*.5]}),spots=[];
  for(let y=-S*1.04,k=0;y<-S*.24;y+=step*.87,k++)for(let x=-S*.5+(k%2)*step/2;x<S*.5;x+=step){
    const X=x+(rnd()-.5)*step*.4,Y=y+(rnd()-.5)*step*.4,a=Math.atan2(Y+S*.6,X),r=1+.05*Math.sin(5*a+1)+.03*Math.sin(8*a);
    const d=Math.hypot(X/(S*.42),(Y+S*.6)/(S*(Y<-S*.6?.425:.33)))/r;
    if(d<1)spots.push([X,Y,d]);
  }
  spots.sort((a,b)=>a[2]-b[2]); // from the middle out, so new twigs can carry the next ones
  for(const[x,y]of spots){
    if(put.some(o=>Math.hypot(o[0]-x,o[1]-y)<step*.62))continue;
    let n=null;
    for(const b of T.branches)for(let u=b.d?.25:.55;u<=1;u+=.125){const q=point(b,u),d=Math.hypot(q.x-x,q.y-y);if(!n||d<n.d)n={d,b,u,q}}
    let{b,u,q,d}=n;const to=Math.atan2(y-q.y,x-q.x);
    if(d>z*.95){ // too far for a leaf's stem: a twig goes most of the way
      const t={parent:b,at:u,turn:to-q.a,d:2,len:(d-z*.45)/S,bend:0,born:Math.min(.86,Math.max(.4+.35*rnd(),b.born+.08)),sway:6.28*rnd(),id:T.branches.length};
      T.branches.push(t);Object.assign(t,{x:q.x,y:q.y,a:to,c:0,l:t.len*S,on:true});b=t;u=1;
    }
    q=point(b,u);const a=Math.atan2(y-q.y,x-q.x)+(rnd()-.5)*.5;
    T.leaves.push({b,at:u,turn:a-q.a,size:.9+.22*rnd(),wilt:.02+.71*rnd(),id:T.leaves.length,more:Math.max(b.born+.05,.42+.5*rnd())});
    put.push([q.x+Math.cos(a)*z*.5,q.y+Math.sin(a)*z*.5]);
  }
  T.rooms={};
}
const PLANS={};
// Where every branch is right now. The ground is at y = 0 and the trunk at x = 0.
function pose(T,g,sick,time){
  for(const b of T.branches){
    const early=b.born<0&&b.d,x=early?1:b.d?clamp((g-b.born)/(1-b.born)):1;
    b.on=x>0;if(!b.on)continue;
    const p=b.parent;
    if(p&&!p.on){b.on=false;continue}
    const size=early?mix(.3,1,ease(clamp(g*1.15))):b.d?ease(clamp(x*1.15))**.6:mix(.5,1,g**.9);
    b.l=b.len*S*size;b.th=S*mix(.012,.078,g**1.3)*[1,.25,.15][b.d]*Math.sqrt(size);
    if(p){const q=point(p,b.at);b.x=q.x;b.y=q.y;b.a=q.a+b.turn}else{b.x=b.y=0;b.a=-Math.PI/2+.03}
    // A dying plant sags: soft young wood most, the old trunk hardly at all.
    const sag=sick**1.6*(b.d?.28:(1-g)**2*.55);
    b.a+=Math.sin(time*1.1+b.sway)*(.006+.012*b.d)*(1-sick*.6)+Math.cos(b.a)*sag*1.3+(b.d?0:sag*.7);b.c=b.bend+(b.d?Math.cos(b.a)*sag:sag*1.9);
  }
}
const leafSize=(g,big)=>S*(big?mix(.17,.135,g):mix(.135,.09,clamp(g*1.4)));
// Which leaves fit on the tree at a given size. The first ones never touch; the ones that fill the crown tuck in behind them.
function room(T,stage,big,pen){
  const key=stage+'|'+Math.round(pen);if(T.rooms[key])return T.rooms[key];
  const g=stage/STAGES,z=leafSize(g,big),on=new Set(),put=[];pose(T,g,0,0);
  for(const f of T.leaves){
    if(f.more){
      if(f.b.on&&g>=f.more-1e-6&&f.b.l>z*.2&&point(f.b,f.at).y<-z*1.2)on.add(f);
      continue;
    }
    if(!f.b.on||(f.b.d===0&&stage>4)||f.b.l<z*.3)continue;
    const q=point(f.b,f.at),a=q.a+f.turn,n=z*f.size,r=n*.2,dots=[.22,.52,.82].map(u=>[q.x+Math.cos(a)*n*u,q.y+Math.sin(a)*n*u]);
    if(dots.some(d=>d[1]>-r-pen*2)||put.some(o=>dots.some(d=>Math.hypot(d[0]-o[0],d[1]-o[1])<r+o[2]+pen*.6)))continue;
    dots.forEach(d=>put.push([...d,r]));
    on.add(f);
  }
  on.late=(LAST-.02)/(Math.max(...[...on].map(f=>f.wilt))-.02); // every size of tree drops its last leaf at the same time
  return T.rooms[key]=on;
}
// How a leaf's color ages: it darkens, then goes gray.
const GRAY=[86,87,91],hex=v=>({hex:'#'+v.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('')});
function aged(ink,h){
  const c=[1,3,5].map(i=>parseInt(ink.hex.slice(i,i+2),16)),d=c.map(x=>x*.5);
  return hex(h<.6?c.map((x,i)=>mix(x,d[i],h/.6)):d.map((x,i)=>mix(x,GRAY[i],(h-.6)/.4)));
}
// One leaf with its stem at x, y, pointing along angle a. h: how withered it is. With no color to lose, it curls up instead.
function leaf(p,id,x,y,a,z,h){
  if(z<4)return;
  const st=design.style,color=p.spots?st.ink2:p.solid?st.ink:null,w=(color?1:1-.45*h)*z,q=(u,v)=>[u*z,v*w],at={x,y,a};
  p.n=5000+id*8;p.shape([q(0,0),q(.22,.2),q(.52,.27),q(.82,.14),q(1,0),q(.82,-.14),q(.52,-.27),q(.22,-.2)],{curve:1,spot:1,solid:1,w:.85,amp:.7,at,gap:p.solid&&!p.spots?.5:0,tint:color?aged(color,h):null});
  if(z>38&&!p.coarse&&!(p.solid&&!p.spots)){p.n=5004+id*8;p.line(...q(.1,0),...q(.66,0),{w:.55,amp:.5,at})}
}
// Where a fallen leaf's middle lies. deep: 0 to 1, how far below the ground line, so leaves pile up instead of lining up.
function lie(x,deep,z){
  const m=view.base-z*.6,X=clamp(x,-m,m),top=(X/view.base)**2*S*.03+view.pen*1.4+z*.32,low=view.low-z*.32-view.pen;
  return[X,Math.min(low,mix(top,Math.max(top,low),deep))];
}
// A falling leaf: it picks up speed until the air holds it, rocks from side to side, tips up at the end of each swing, and levels out as it lands.
function fly(o){
  const[X,Y]=lie(o.to,o.deep,o.z),{t,T}=o,u=clamp(t/T),drop=Y-o.y,k=.4,run=q=>q-k*(1-Math.exp(-q/k)),v=drop/run(T);
  const sway=ease(clamp(t/.7))*ease(clamp((T-t)/.8)),f=t/o.beat*Math.PI*2*o.phase;
  return{x:mix(o.x,X,ease(u))+Math.sin(f)*o.wide*sway,y:o.y+v*run(t)+Math.sin(2*f)*o.phase*o.wide*.2*sway,a:mix(o.a,o.rest,ease(clamp(t/Math.min(T,1.5))))-Math.sin(f)*.42*sway};
}
const middle=(x,y,a,z)=>[x+Math.cos(a)*z/2,y+Math.sin(a)*z/2];
// g: growth 0 to 1. w: withering. back: 0 to 1 while it recovers from that withering.
function draw(g,w,back,time){
  if(!W||!H)return;
  const px=Math.min(H*.87-66,W*.9)/S*.95,sick=w*(1-back),base=W/2/px,ground=H*.87/px;
  Ink.spread(cv,{w:W/px,h:H/px,ref:1200*px,draw(p){
    const big=p.coarse,T=PLANS[big]||(PLANS[big]=plan(big)),lo=Math.floor(g*STAGES+1e-6),hi=Math.min(STAGES,Math.ceil(g*STAGES-1e-6)),A=room(T,lo,big,p.w),B=room(T,hi,big,p.w),grown=clamp(g*STAGES-lo);
    view={base,ground,px,low:H/px-ground,pen:p.w};
    for(const c of[p.m,p.s])c.translate(base,ground);
    const half=Math.ceil((base-26)/60),z0=leafSize(g,big);
    pose(T,g,sick,calm?0:time);
    // Thin wood is one stroke. Once the trunk is thick enough it opens up into an outline.
    for(const b of T.branches.slice().reverse()){
      if(!b.on||(b.d&&b.l<z0*.4))continue;p.n=100+b.id*8;
      const n=8,q=Array.from({length:n+1},(_,i)=>point(b,i/n));
      if(b.th<p.w*2.3){p.curve(q.map(o=>[o.x,o.y]),{w:clamp(b.th/p.w,.9,1.8),amp:.6});continue}
      const side=k=>q.map((o,i)=>{const t=i/n,r=Math.max(p.w*.5,b.th*(1-.75*t)*(1+.7*(1-t)**7)/2);return[o.x-Math.sin(o.a)*r*k,o.y+Math.cos(o.a)*r*k]});
      const e=p.hand([...side(-1),...side(1).reverse()],false,.5);p.erase(e);if(p.solid&&!p.spots)p.fill(e);p.trace(e);
    }
    p.n=1;p.curve(Array.from({length:half*2+1},(_,i)=>{const x=(i-half)/half*(base-26);return[x,(x/base)**2*S*.03+p.w*.3]}),{w:1.05});
    if(kind!==big){if(kind!==null)seen=w;kind=big} // another weight is another tree, whose leaves fell just as long ago
    let hang=0;
    for(const f of T.back||(T.back=[...T.leaves.filter(f=>f.more).reverse(),...T.leaves.filter(f=>!f.more)])){
      const a0=A.has(f),b0=B.has(f);if(!f.b.on||!(a0||b0))continue;
      const z=z0*f.size*mix(+a0,+b0,ease(grown)),wilt=.02+(f.wilt-.02)*A.late,h=clamp((w-wilt)/FADE),off=wilt+FADE+.01,q=point(f.b,f.at),a=q.a+f.turn+(calm?0:Math.sin(time*2.1+f.id)*.05*(1-h));
      if(w>=off){
        if(!from&&seen<off)drop(f.id,q,a+Math.cos(a)*.7,z,g,(w-off)*LIFE); // it lets go exactly where it hung
        if(back)leaf(p,f.id,q.x,q.y,a,z*ease(back),0);
      }else hang++,leaf(p,f.id,q.x,q.y,a+Math.cos(a)*h*.7*(1-back),z,h*(1-back));
    }
    if(!from){seen=w;left=hang}
    // The ones lower on the screen are nearer, so they're drawn last.
    const down=pile();
    for(const o of air){const q=fly(o);down.push([o.up?1e4+o.up:lie(o.to,o.deep,o.z)[1],o.id,q.x,q.y,q.a,o.z])}
    down.sort((a,b)=>a[0]-b[0]);if(held)down.push([0,held.id,held.x,held.y,held.rest+held.tilt,held.z]);
    for(const[,id,x,y,a,z]of down)leaf(p,id,x-Math.cos(a)*z/2,y-Math.sin(a)*z/2,a,z,1);
  }},design.style,'tb');
}
// The leaves on the ground as [nearness, id, x, y, angle, size, entry], farthest first. One that was moved by hand stays on top of the others.
const pile=()=>s.down.map(e=>{const[id,x,deep,a,z,up]=e,[X,Y]=lie(x,deep,z);return[up?1e4+up:Y,id,X,Y,a,z,e]}).sort((a,b)=>a[0]-b[0]);
// Fallen leaves can be dragged around. It never matters: a leaf dropped by hand doesn't hold off losing.
const spot=e=>{const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left-W/2)/view.px,y:(e.clientY-r.top)/view.px-view.ground}};
function under(e,finger){
  if(!view.px||s.dead)return;
  const p=spot(e);let best,near=finger?16/view.px:0;
  for(const o of pile().reverse()){
    const[,,x,y,a,z]=o,c=Math.cos(a),n=Math.sin(a),u=Math.abs((p.x-x)*c+(p.y-y)*n),v=Math.abs((p.y-y)*c-(p.x-x)*n);
    if((u/(z*.52))**2+(v/(z*.27))**2<1)return o;
    const d=Math.hypot(Math.max(0,u-z*.5),Math.max(0,v-z*.24));if(d<near){near=d;best=o}
  }
  return best;
}
function letGo(){
  if(!held)return;
  const o=held,[X,top]=lie(o.x,0,o.z),low=lie(o.x,1,o.z)[1],high=o.y<top-o.z*.15;held=null;cv.style.cursor='';
  Object.assign(o,{a:o.rest+o.tilt,to:high?o.x+(Math.random()-.5)*S*.12:X,deep:high?Math.random():clamp((o.y-top)/Math.max(1,low-top)),phase:Math.random()<.5?-1:1,beat:1.6,t:0,T:high?.5+(top-o.y)/S*2.6:.25,byHand:true});
  o.wide=high?S*.06*Math.min(1,o.T/2):0;if(calm)land(o);else air.push(o);save();drawn=0;
}
cv.addEventListener('pointerdown',e=>{
  if(held||e.button)return;
  const hit=under(e,e.pointerType==='touch');if(!hit)return;
  const p=spot(e),[,id,x,y,a,z,entry]=hit;e.preventDefault();cv.setPointerCapture(e.pointerId);cv.style.cursor='grabbing';
  s.down.splice(s.down.indexOf(entry),1);
  held={id,x,y,z,rest:a,tilt:0,was:x,to:entry[1],deep:entry[2],up:Math.max(0,...s.down.map(o=>o[5]||0),...air.map(o=>o.up||0))+1,dx:x-p.x,dy:y-p.y,pointer:e.pointerId};drawn=0;
});
cv.addEventListener('pointermove',e=>{
  if(!held){if(e.pointerType==='mouse')cv.style.cursor=under(e)?'grab':'';return}
  if(e.pointerId!==held.pointer)return;
  const p=spot(e),m=held.z*.3;held.x=clamp(p.x+held.dx,m-view.base,view.base-m);held.y=clamp(p.y+held.dy,m-view.ground+Ink.reach(cv,W/view.px).t,view.low);
});
for(const t of['pointerup','pointercancel'])cv.addEventListener(t,e=>{if(held?.pointer===e.pointerId)letGo()});
// Only a touch that lands on a leaf is taken over, so pulling down to refresh still works everywhere else.
cv.addEventListener('touchstart',e=>{if(held||under(e.changedTouches[0],true))e.preventDefault()},{passive:false});
// A leaf comes off the tree. late: seconds since it should have.
function drop(id,q,a,z,g,late){
  const r=Math.random,[x,y]=middle(q.x,q.y,a,z),side=r()<.5?-1:1,flat=Math.round(a/Math.PI)*Math.PI,T=1.1-y/S*2.4;
  const o={id,x,y,a,z,to:x+(r()-.5)*S*(.3+.4*g),deep:r(),rest:flat+(r()-.5)*.36,phase:side,beat:1.5+r()*.5,wide:S*(.05+.035*r())*Math.min(1,T/2),t:late,T};
  if(calm||seen<0||late>=T)land(o);else air.push(o);
}
const round=v=>Math.round(v*1000)/1000,flatten=o=>[o.id,round(o.to),round(o.deep),round(o.rest),round(o.z),...o.up?[o.up]:[]],land=o=>s.down.push(flatten(o));
// Leaves stay on the ground for good, even after the tree dies; only Reset clears them. Past 260, the ones buried deepest under others go, and only on a refresh.
function rake(){
  const extra=s.down.length-260;if(extra<=0)return;
  const under=s.down.map(([,x,d,,z],i)=>[s.down.filter(o=>o[2]>d&&Math.abs(o[1]-x)<z*.4&&Math.abs(o[2]-d)<.4).length,i]).sort((a,b)=>b[0]-a[0]).slice(0,extra).map(o=>o[1]);
  s.down=s.down.filter((_,i)=>!under.includes(i));
}
// A point part way along a branch, which bends evenly by its curve.
function point(b,t){
  const a=b.a+b.c*t/2;return{x:b.x+Math.cos(a)*b.l*t,y:b.y+Math.sin(a)*b.l*t,a:b.a+b.c*t};
}

const size=()=>{const r=box.getBoundingClientRect();if(!r.width)return;W=r.width;H=r.height;paintNow(performance.now())};
// A refresh first shows the tree as it was left, then lets it recover and grow.
function paintNow(now){
  let g=s.g/STAGES,w=s.w,back=0;
  if(from){
    const t=calm?1:clamp((now-from.at-250)/1700);
    if(t<1){g=mix(from.g/STAGES,g,ease(t));w=from.w;back=ease(t)}else from=null;
  }
  const t0=performance.now();draw(g,w,back,now/1000);drawn=now;const cost=performance.now()-t0;rest=air.length||held?Math.min(100,cost*1.3):Math.max(calm?250:30,Math.min(400,cost*2.5)); // every frame while leaves fall, otherwise about 30 times a second, less on slow machines
}
function frame(now){
  raf=requestAnimationFrame(frame);
  if(now-then<(air.length||held?6:30))return;
  const dt=Math.min(1,(now-then)/1000);then=now;
  if(!from&&!s.won&&!s.dead&&!Design.open&&!Archive.shown){ // it waits while its design is being changed, or the archive is open
    s.w=Math.min(1,s.w+dt/LIFE);
    quiet=left||air.some(o=>!o.byHand)?0:quiet+dt;
    if(quiet>=BEAT){s.dead=true;letGo();save();checkLost()}
    else if(now-saved>400){saved=now;save()}
  }
  for(const o of air)if(!Design.open||o.byHand)o.t+=dt;
  if(held){const v=(held.x-held.was)/Math.max(dt,.004);held.was=held.x;held.tilt+=(clamp(v*.0012,-.4,.4)-held.tilt)*(1-Math.exp(-dt*9))} // it swings a little as it's pulled along
  if(air.some(o=>o.t>=o.T)){air.forEach(o=>o.t>=o.T&&land(o));air=air.filter(o=>o.t<o.T);save()}
  if(now-drawn>=rest||(from&&now-from.at>1950))paintNow(now); // never late with the end of a growth
}
function refreshed(){
  if(s.won)return;
  rake();if(s.dead){air.forEach(land);s={...fresh(),down:s.down};air=[];held=null;seen=0;left=1;save();return} // a new sapling grows among the old leaves
  seen=0;left=1;from={g:s.g,w:s.w,at:performance.now()};
  if(s.w<HEALTHY)s.g++;
  s.w=0;s.won=s.g===STAGES;save();
}
let known=false;
try{const v=JSON.parse(store.getItem(SAVE));if(v){s=v;known=true;seen=s.w;if(!Array.isArray(s.down)){s.down=[];if(s.w)seen=-1}}}catch{} // a save from before leaves were kept: put the fallen ones on the ground
addEventListener('pagehide',()=>{if(current==='sapling')save()});
new ResizeObserver(size).observe(box);
return{
  show(loaded){if(loaded&&known)refreshed();save();size();cancelAnimationFrame(raf);then=performance.now();raf=requestAnimationFrame(frame)},
  design,
  hide(){letGo();cancelAnimationFrame(raf)},
  won:()=>s.won,settle:()=>from?Math.max(0,from.at+1950-performance.now()):0,
  lost:()=>s.dead,
  refresh:refreshed,
  reset(){s=fresh();from=null;air=[];held=null;seen=0;left=1;save();checkLost();paintNow(performance.now())}
};
})();

