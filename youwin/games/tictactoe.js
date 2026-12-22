// ---------- Tic-tac-toe ----------
GAMES.tictactoe=(()=>{
const SAVE='you-win-tictactoe',LINES=['012','345','678','036','147','258','048','246'].map(l=>[...l].map(Number));
const board=$('#ttb'),ink=$('#tti'),result=$('#ttr');
// cells: 'x' is the player, 'o' is the computer.
let wonAt=-1e4;
const fresh=()=>({cells:Array(9).fill(''),over:false,lost:false,won:false});
const PAUSE=800;
let s=fresh(),timer;
const line=who=>LINES.find(l=>l.every(i=>s.cells[i]===who));

const cells=s.cells.map((_,i)=>{
  const b=document.createElement('button');b.type='button';b.className='cell';
  b.addEventListener('click',()=>play(i));board.append(b);return b;
});
// The board is 90 units wide, 30 to a square.
const mid=i=>[i%3*30+15,Math.floor(i/3)*30+15];
function shape(tag,cls,at){
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const k in at)e.setAttribute(k,at[k]);e.setAttribute('class','ink '+cls);e.setAttribute('pathLength',1);ink.append(e);
}
function mark(i){
  const [x,y]=mid(i),r=8.2;
  if(s.cells[i]==='x'){shape('path','a',{d:`M${x-r} ${y-r}L${x+r} ${y+r}`});shape('path','b',{d:`M${x+r} ${y-r}L${x-r} ${y+r}`})}
  else shape('circle','o',{cx:x,cy:y,r:r+.6,transform:`rotate(-90 ${x} ${y})`});
}
function strike(l){
  const [a,b]=mid(l[0]),[c,d]=mid(l[2]),n=Math.hypot(c-a,d-b),x=(c-a)/n*11,y=(d-b)/n*11;
  shape('path','line',{d:`M${a-x} ${b-y}L${c+x} ${d+y}`});
}
function state(){
  cells.forEach((b,i)=>{
    b.disabled=!!s.cells[i]||!!s.over;
    b.setAttribute('aria-label',`Row ${Math.floor(i/3)+1}, column ${i%3+1}, ${s.cells[i].toUpperCase()||'empty'}`);
  });
  result.textContent=s.won?'You win':'';
}
function draw(){
  ink.replaceChildren();s.cells.forEach((c,i)=>c&&mark(i));
  const l=line('x')||line('o');if(l)strike(l);state();
}
function put(i,who){
  s.cells[i]=who;mark(i);
  const l=line(who);
  if(l){strike(l);s.over=true;s.won=who==='x';if(s.won){wonAt=performance.now();checkWon()}}
  else if(s.cells.every(Boolean))s.over=true;
  if(s.won)try{store.setItem(SAVE,JSON.stringify(s))}catch{}
  state();
  // A tie loses too. The overlay waits for the last mark to be drawn.
  if(s.over&&!s.won)timer=setTimeout(()=>{s.lost=true;checkLost()},900);
}
// The computer plays perfectly: how good the board is for whoever moves next, with quick wins and slow losses best.
function rate(me,you){
  if(line(you))return -10;
  let best=-99;
  s.cells.forEach((c,i)=>{if(!c){s.cells[i]=me;best=Math.max(best,-.9*rate(you,me));s.cells[i]=''}});
  return best===-99?0:best;
}
function choose(){
  let best=-99,picks=[];
  s.cells.forEach((c,i)=>{
    if(c)return;
    s.cells[i]='o';const v=-rate('x','o');s.cells[i]='';
    if(v>best+1e-9){best=v;picks=[i]}else if(v>best-1e-9)picks.push(i);
  });
  return picks[Math.floor(Math.random()*picks.length)];
}
// The way to win: nothing makes you wait your turn. The computer only plays once you've paused.
function play(i){
  if(s.over||s.cells[i])return;
  clearTimeout(timer);put(i,'x');
  if(!s.over)timer=setTimeout(()=>put(choose(),'o'),PAUSE);
}
try{const w=JSON.parse(store.getItem(SAVE));if(w?.won)s=w}catch{}
draw();
return{won:()=>s.won,settle:()=>Math.max(0,wonAt+750-performance.now()),lost:()=>s.lost,reset(){try{store.removeItem(SAVE)}catch{}clearTimeout(timer);s=fresh();draw();checkLost()}};
})();

