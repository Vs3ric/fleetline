import {TTL, fail, player, publicView, ready, fire, botMove} from './model.js';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(7)),x=>alphabet[x&31]).join('');
const token=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
const hash=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const name=v=>(typeof v==='string'?v.trim().slice(0,20):'')||'Captain';
function fresh(code,n,h,practice,profile){const p=player(n,h);p.profile=profile;return {code,phase:'setup',turn:0,winner:null,last:null,practice,players:[p,...(practice?[player('Computer','-',true)]:[])]}}
async function read(db,code){const r=await db.prepare('SELECT revision,state,updated_at FROM rooms WHERE code=?').bind(code).first();if(!r||Date.now()-r.updated_at>TTL)fail('Room not found or expired.',404);return {...r,state:JSON.parse(r.state)}}
function codeOf(b){const c=String(b.code||'').toUpperCase().trim();if(!/^[A-HJ-NP-Z2-9]{7}$/.test(c))fail('Enter a seven-character room code.');return c}
async function auth(b){if(typeof b.token!=='string'||!/^[a-f0-9]{64}$/.test(b.token))fail('Session missing. Join or create a room.',403);return hash(b.token)}
async function mutate(db,code,fn){
 for(let k=0;k<6;k++){
  const r=await read(db,code);const result=await fn(r.state,r.revision);if(result.replay)return result(r.state,r.revision);
  const write=await db.prepare('UPDATE rooms SET state=?,revision=revision+1,updated_at=? WHERE code=? AND revision=?').bind(JSON.stringify(r.state),Date.now(),code,r.revision).run();
  if(write.meta?.changes===1)return result(r.state,r.revision+1);
 }fail('Match changed. Please retry.',409);
}
export async function route(request,env){
 try{
  if(request.method!=='POST')fail('Use POST.',405);
  const raw=await request.text();if(raw.length>8000)fail('Request too large.',413);
  let b;try{b=JSON.parse(raw)}catch{fail('Invalid JSON.')}if(!b||typeof b!=='object'||Array.isArray(b))fail('Invalid request.');
  const act=new URL(request.url).pathname.slice(5),db=env.DB;
  if(act==='leaderboard'){
   const cutoff=Date.now()-30*86400000;
   const q=await db.prepare(`WITH entries AS (
    SELECT json_extract(p.value,'$.profile') AS profile,json_extract(p.value,'$.name') AS name,
      CASE WHEN CAST(p.key AS INTEGER)=json_extract(r.state,'$.winner') THEN 1 ELSE 0 END AS win,
      r.updated_at AS stamp
    FROM rooms r,json_each(r.state,'$.players') p
    WHERE r.updated_at>=? AND json_extract(r.state,'$.phase')='finished'
      AND json_extract(r.state,'$.practice')=0
      AND json_extract(r.state,'$.players[0].profile') IS NOT NULL
      AND json_extract(r.state,'$.players[1].profile') IS NOT NULL
      AND json_extract(r.state,'$.players[0].profile')<>json_extract(r.state,'$.players[1].profile')
   ), ranked AS (
    SELECT profile,name,SUM(win) OVER(PARTITION BY profile) wins,COUNT(*) OVER(PARTITION BY profile) games,
      ROW_NUMBER() OVER(PARTITION BY profile ORDER BY stamp DESC) recent FROM entries
   ) SELECT name,substr(profile,1,6) tag,wins,games-wins losses,games FROM ranked WHERE recent=1 ORDER BY wins DESC,CAST(wins AS REAL)/games DESC,games DESC,tag LIMIT 50`).bind(cutoff).all();
   return json({rows:q.results??[]});
  }
  const profile=act==='create'||act==='join'?(typeof b.profile==='string'&&/^[a-f0-9-]{36}$/.test(b.profile)?await hash(b.profile):null):null;
  if(act==='create'){
   const t=token(),h=await hash(t);
   for(let k=0;k<8;k++){const c=randCode(),s=fresh(c,name(b.name),h,b.practice===true,profile);
    const w=await db.prepare('INSERT OR IGNORE INTO rooms (code,revision,state,updated_at) VALUES (?,0,?,?)').bind(c,JSON.stringify(s),Date.now()).run();
    if(w.meta?.changes===1)return json({token:t,view:publicView(s,0,0)});
   }fail('Could not create room. Try again.',503)
  }
  const c=codeOf(b);
  if(act==='join'){
   const t=token(),h=await hash(t);
   return json(await mutate(db,c,s=>{
    if(s.practice||s.players.length!==1||s.phase!=='setup')fail('Room is full or match started.',409);
    const guest=player(name(b.name),h);guest.profile=profile;s.players.push(guest);if(s.players.every(p=>p.ready)){s.phase='playing';s.turn=0}
    return (state,rev)=>({token:t,view:publicView(state,1,rev)})
   }));
  }
  const h=await auth(b);
  const seat=s=>{const i=s.players.findIndex(p=>!p.bot&&p.tokenHash===h);if(i<0)fail('Invalid seat token.',403);return i};
  if(act==='state'){const r=await read(db,c);return json({view:publicView(r.state,seat(r.state),r.revision)})}
  if(!['ready','fire'].includes(act))fail('Unknown operation.',404);
  return json(await mutate(db,c,(s,rev)=>{
   const i=seat(s);
   if(act==='ready')ready(s,i,b.fleet);
   else{
    if(typeof b.cmdId!=='string'||!/^[a-f0-9-]{36}$/.test(b.cmdId))fail('Missing command ID.');
    const p=s.players[i];p.commands??=[];
    const prior=p.commands.find(x=>x.id===b.cmdId);
    if(prior){if(prior.cell!==b.cell||prior.revision!==b.revision)fail('Command ID reused for another action.',409);const replay=(state,r)=>({view:publicView(state,i,r),replayed:true});replay.replay=true;return replay}
    if(!Number.isInteger(b.revision)||b.revision!==rev)fail('Turn has changed. Refresh and aim again.',409);
    fire(s,i,b.cell);p.commands.push({id:b.cmdId,revision:b.revision,cell:b.cell});botMove(s)
   }
   return (state,rev)=>({view:publicView(state,i,rev)})
  }));
 }catch(e){return json({error:e.status?e.message:'Service error; please retry.'},e.status||500)}
}
