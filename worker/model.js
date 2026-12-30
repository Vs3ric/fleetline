export const SIZE=10, LENGTHS=[5,4,3,3,2], TTL=86400000;
export const TYPES=['Carrier','Cruiser','Frigate','Corvette','Patrol'];
export const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
export function validateFleet(fleet){
 if(!Array.isArray(fleet)||fleet.length!==5)fail('Place all five ships.');
 const all=new Set();
 return fleet.map((ship,i)=>{
  if(!Array.isArray(ship)||ship.length!==LENGTHS[i]||ship.some(c=>!Number.isInteger(c)||c<0||c>=100))fail('Invalid ship.');
  let a=[...ship].sort((x,y)=>x-y);
  const horizontal=a.every((x,j)=>x===a[0]+j&&Math.floor(x/10)===Math.floor(a[0]/10)), vertical=a.every((x,j)=>x===a[0]+10*j);
  if(!horizontal&&!vertical)fail('Ships must occupy consecutive straight cells.');
  for(const c of a){if(all.has(c))fail('Ships cannot overlap.');all.add(c)}
  return a;
 });
}
export function randomFleet(rng=Math.random){
 let occupied=new Set(),fleet=[];
 for(const l of LENGTHS){
  const candidates=[];
  for(let c=0;c<100;c++)for(const d of [1,10]){
   const arr=Array.from({length:l},(_,i)=>c+i*d);
   if(arr.every(x=>x<100&&!occupied.has(x)&&(d===10||Math.floor(x/10)===Math.floor(c/10))))candidates.push(arr)
  }
  if(!candidates.length)return randomFleet(rng);
  const a=candidates[Math.floor(rng()*candidates.length)];a.forEach(x=>occupied.add(x));fleet.push(a)
 }
 return fleet;
}
export const player=(name,tokenHash,bot=false)=>({name,tokenHash,bot,ready:bot,fleet:bot?randomFleet():[],shots:[]});
export function publicView(s,index,revision){
 const p=s.players[index],q=s.players[1-index];if(!p)fail('Seat not found.',403);
 const received=q?.shots??[], enemyShots=p.shots.map(({cell,hit,sunk})=>({cell,hit,sunk}));
 return {code:s.code,revision,phase:s.phase,me:index,turn:s.turn,winner:s.winner,players:s.players.map(v=>({name:v.name,ready:v.ready,bot:v.bot})),fleet:p.fleet,enemyShots,enemySunk:q?.fleet.filter(a=>a.every(c=>p.shots.some(x=>x.cell===c)))??[],received:received.map(({cell,hit,sunk})=>({cell,hit,sunk})),last:s.last,practice:!!s.practice,remaining:p.fleet.filter(a=>!a.every(c=>received.some(x=>x.cell===c))).length,enemyRemaining:q?.ready?q.fleet.filter(a=>!a.every(c=>p.shots.some(x=>x.cell===c))).length:null};
}
export function fire(s,i,cell){
 if(s.phase!=='playing')fail('Match is not active.',409);
 if(s.turn!==i)fail('Wait for your turn.',409);
 if(!Number.isInteger(cell)||cell<0||cell>=100)fail('Select a real board cell.');
 const p=s.players[i],q=s.players[1-i];if(p.shots.some(x=>x.cell===cell))fail('Already tried that cell.',409);
 const ship=q.fleet.find(a=>a.includes(cell)),hit=!!ship,sunk=!!ship&&ship.every(c=>c===cell||p.shots.some(x=>x.cell===c));
 const shot={cell,hit,sunk};p.shots.push(shot);s.last={by:i,...shot};if(q.fleet.every(a=>a.every(c=>p.shots.some(x=>x.cell===c)))){s.phase='finished';s.winner=i}else s.turn=1-i;
 return shot;
}
export function botMove(s,rng=Math.random){
 if(s.phase!=='playing'||!s.players[s.turn]?.bot)return;
 const i=s.turn,used=new Set(s.players[i].shots.map(x=>x.cell)),candidates=[];
 for(const shot of s.players[i].shots.filter(x=>x.hit&&!x.sunk))for(const c of [shot.cell-10,shot.cell+10,shot.cell-1,shot.cell+1]){
  if(c>=0&&c<100&&!used.has(c)&&(Math.abs(c-shot.cell)===10||Math.floor(c/10)===Math.floor(shot.cell/10)))candidates.push(c)
 }
 const pool=candidates.length?candidates:[...Array(100).keys()].filter(c=>!used.has(c));fire(s,i,pool[Math.floor(rng()*pool.length)]);
}
export function ready(s,i,fleet){
 if(s.phase!=='setup'||s.players[i].ready)fail('Fleet is already locked or match started.',409);
 s.players[i].fleet=validateFleet(fleet);s.players[i].ready=true;
 if(s.players.length===2&&s.players.every(x=>x.ready)){s.phase='playing';s.turn=0}
}
