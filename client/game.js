import {renderBoard,cellAt,showImpact} from '/ocean.js';
const $=id=>document.getElementById(id), LENGTHS=[5,4,3,3,2], NAMES=['Carrier','Cruiser','Frigate','Corvette','Patrol'], STORAGE='fleetline-seat-v1';
let captainId=crypto.randomUUID();try{captainId=localStorage.getItem('fleetline-captain-v1')||captainId;localStorage.setItem('fleetline-captain-v1',captainId)}catch{}
let cutQueue=[],cutCancel=null,cutPlaying=false,returnFocus=null,pendingResult=false,matchResultShown=false,replayMode='quick',lastPoll=0;try{const v=localStorage.getItem('fleetline-replay-mode');if(['quick','full','off'].includes(v))replayMode=v}catch{}
let session=null,view=null,fleet=[null,null,null,null,null],selected=0,vertical=false,pending=false,aim=-1,pollBusy=false,epoch=0,timer=null,lastRevision=-1,draftHover=-1,frames=new Map(),effects=new Map();
const cellName=c=>String.fromCharCode(65+Math.floor(c/10))+(1+c%10);
const arr=(c,i=selected)=>Array.from({length:LENGTHS[i]},(_,j)=>c+j*(vertical?10:1));
function valid(a,i){return a.every(c=>c>=0&&c<100&&(vertical||Math.floor(c/10)===Math.floor(a[0]/10))&&!fleet.some((s,k)=>k!==i&&s?.includes(c)))}
function randomFleet(){let f=[];for(const len of LENGTHS){let opts=[];for(let c=0;c<100;c++)for(const step of [1,10]){let a=Array.from({length:len},(_,i)=>c+i*step);if(a.every(v=>v<100&&(step===10||Math.floor(v/10)===Math.floor(c/10))&&!f.some(s=>s.includes(v))))opts.push(a)}if(!opts.length)return randomFleet();f.push(opts[Math.floor(Math.random()*opts.length)])}return f}
function error(msg=''){$('error').textContent=msg}
function persist(){try{sessionStorage.setItem(STORAGE,JSON.stringify(session));localStorage.setItem(STORAGE,JSON.stringify(session))}catch{}}
async function api(op,data={},s=session){
 const response=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...s,...data})});let body;try{body=await response.json()}catch{throw new Error('Connection interrupted. Please retry.')}
 if(!response.ok)throw Object.assign(new Error(body.error||'Connection interrupted.'),{status:response.status});return body;
}
function useView(v,force=false){
 if(!force&&v.revision<=lastRevision)return;
 if(v.revision>lastRevision)aim=-1;
 if(v.revision>lastRevision&&lastRevision>=0&&view){
   for(const [side,oldShots,newShots] of [['enemy',view.enemyShots,v.enemyShots],['own',view.received,v.received]]){
    for(const shot of newShots.slice(oldShots.length)){
     effects.set(side,{...shot,time:performance.now()});
     if(shot.hit&&replayMode!=='off'){const length=shot.sunk?(side==='enemy'?v.enemySunk:v.fleet)?.find(s=>s.includes(shot.cell))?.length:null;cutQueue.push({...shot,side,length})}
    }
   }
 }

 const newlyPlaying=v.phase==='playing'&&view?.phase!=='playing';const justFinished=v.phase==='finished'&&view?.phase!=='finished'&&lastRevision>=0;view=v;lastRevision=v.revision;if(newlyPlaying)focusBoard('enemy');
 if(v.players[v.me]?.ready)fleet=v.fleet;
 if(justFinished)pendingResult=true;update();if((cutQueue.length||pendingResult)&&!cutPlaying)playNextCut();
}
function enter(data){epoch++;session={code:data.view.code,token:data.token};persist();lastRevision=-1;matchResultShown=false;pendingResult=false;$('result').hidden=true;fleet=[null,null,null,null,null];selected=0;vertical=false;useView(data.view,true);$('lobby').hidden=true;$('game').hidden=false;$('connection').textContent='ONLINE';clearInterval(timer);lastPoll=0;timer=setInterval(()=>{if(!document.hidden&&view?.phase!=='finished'){const gap=view?.phase==='playing'&&view.turn===view.me?2000:700;if(performance.now()-lastPoll>=gap){lastPoll=performance.now();poll()}}},350)}
async function poll(){if(!session||pollBusy)return;pollBusy=true;let e=epoch,s=session;try{const data=await api('state',{},s);if(e===epoch){useView(data.view);$('connection').textContent='ONLINE'}}catch(e1){if(e===epoch){$('connection').textContent='RECONNECTING';if(e1.status===403||e1.status===404){leave(false);error(e1.message)}}}finally{pollBusy=false}}
async function start(op,extra={}){if(pending)return;pending=true;error();for(let id of ['create','join','practice'])$(id).disabled=true;try{const data=await api(op,{name:$('name').value,profile:captainId,...extra},null);enter(data)}catch(e){error(e.message)}finally{pending=false;for(let id of ['create','join','practice'])$(id).disabled=false}}
async function action(op,body){if(pending||!session)return;const e=epoch;pending=true;error();update();try{let data;try{data=await api(op,body)}catch(ex){if(op!=='fire'||(ex.status&&ex.status<500))throw ex;data=await api(op,body)}if(e===epoch)useView(data.view)}catch(ex){if(e===epoch){error(ex.message);await poll()}}finally{pending=false;update()}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
function leave(confirmLeave=true){if(!session)return;if(confirmLeave&&!confirm('Leave this room? Your saved seat will be removed from this device.'))return;pendingResult=false;cutQueue=[];if(cutCancel)cutCancel();$('result').hidden=true;session=null;view=null;epoch++;clearInterval(timer);try{sessionStorage.removeItem(STORAGE);localStorage.removeItem(STORAGE)}catch{}$('lobby').hidden=false;$('game').hidden=true;$('connection').textContent='OFFLINE';error()}
$('create').onclick=()=>start('create');$('join').onclick=()=>start('join',{code:$('room').value.trim().toUpperCase()});$('practice').onclick=()=>start('create',{practice:true});$('room').addEventListener('input',()=>{$('room').value=$('room').value.toUpperCase().replace(/[^A-Z2-9]/g,'')});$('leave').onclick=()=>leave();$('copy').onclick=async()=>{if(!session)return;try{await navigator.clipboard.writeText(location.origin+'/?join='+session.code);$('copy').textContent='Copied';setTimeout(()=>$('copy').textContent='Copy invite link',1500)}catch{error('Room code: '+session.code)}};
$('rotate').onclick=()=>{vertical=!vertical;update()};$('random').onclick=()=>{fleet=randomFleet();update()};$('reset').onclick=()=>{fleet=[null,null,null,null,null];selected=0;update()};$('ready').onclick=()=>{if(fleet.every(Boolean))action('ready',{fleet})};
function setupOpen(){return !!view&&view.phase==='setup'&&!view.players[view.me]?.ready}
function canFire(c){return !cutPlaying&&!!view&&view.phase==='playing'&&view.turn===view.me&&!pending&&!view.enemyShots.some(s=>s.cell===c)}
function onCell(which,c){if(which==='own'&&setupOpen()&&!pending){const a=arr(c);if(!valid(a,selected)){error('That ship would overlap or leave the board.');return}fleet[selected]=a;selected=fleet.findIndex(s=>!s);if(selected===-1)selected=0;error();update()}else if(which==='enemy'&&canFire(c)){if(aim===c){fireSelected();return}aim=c;update()}}
function fireSelected(){if(aim>=0&&canFire(aim))action('fire',{cell:aim,revision:view.revision,cmdId:crypto.randomUUID()})}
$('fireBtn').onclick=fireSelected;
$('enemy').addEventListener('keydown',e=>{if(!view||view.phase!=='playing'||view.turn!==view.me)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();fireSelected();return}const d={ArrowUp:-10,ArrowDown:10,ArrowLeft:-1,ArrowRight:1}[e.key];if(!d)return;e.preventDefault();let c=aim<0?44:aim;for(let k=0;k<10;k++){let n=c+d;if(n<0||n>=100||(Math.abs(d)===1&&Math.floor(n/10)!==Math.floor(c/10)))break;c=n;if(canFire(c)){aim=c;update();break}}});
function focusBoard(side){$('boards').dataset.focus=side;$('showOwn').setAttribute('aria-pressed',String(side==='own'));$('showEnemy').setAttribute('aria-pressed',String(side==='enemy'));}
$('showOwn').onclick=()=>focusBoard('own');$('showEnemy').onclick=()=>focusBoard('enemy');focusBoard('own');
const keyButtons={own:[],enemy:[]};for(const side of ['own','enemy'])for(let i=0;i<100;i++){const b=document.createElement('button');b.textContent=cellName(i);b.type='button';b.onclick=()=>onCell(side,i);$(side+'Keys').append(b);keyButtons[side].push(b)}
const shipButtons=NAMES.map((name,i)=>{const b=document.createElement('button');b.onclick=()=>{selected=i;update()};$('ships').append(b);return b});
function update(){if(!view)return;
 const me=view.players[view.me],op=view.players[1-view.me],setup=setupOpen();$('game').dataset.phase=view.phase;
 const current=view.phase==='playing'?(pending?'resolving':cutPlaying?'replay':view.turn===view.me?'mine':'theirs'):(view.phase==='finished'?(view.winner===view.me?'victory':'defeat'):'setup');
 $('game').dataset.turn=current;$('myName').textContent=me.name;$('foeName').textContent=op?.name||'Waiting for challenger';
 const alliedRemain=view.remaining,enemyRemain=view.enemyRemaining??5;
 $('myScore').textContent=alliedRemain;$('foeScore').textContent=enemyRemain;
 for(const [id,count] of [['myPips',alliedRemain],['foePips',enemyRemain]]){const k=$(id);if(k.childElementCount!==5){k.replaceChildren(...Array.from({length:5},()=>document.createElement('i')))}[...k.children].forEach((e,i)=>e.classList.toggle('lost',i>=count));k.setAttribute('aria-label',count+' of 5 ships remaining')}
 $('turnNumber').textContent=view.phase==='playing'?'TURN '+(view.received.length+view.enemyShots.length+1):view.phase==='finished'?'MATCH COMPLETE':'FLEET DEPLOYMENT';
 const captions={mine:['YOUR TURN','Select a target · tap again or press Fire'],theirs:['OPPONENT’S TURN','Stand by for the next move'],resolving:['SHOT INCOMING','Waiting for result…'],replay:['IMPACT REPLAY','Battle result confirmed'],victory:['VICTORY','Enemy fleet eliminated'],defeat:['DEFEAT','Your fleet has been lost'],setup:[me.ready?'FLEET LOCKED':'DEPLOY YOUR FLEET',me.ready?'Waiting for opponent':'Place five ships']};
 const caption=captions[current];$('turnText').textContent=caption[0];$('turnHint').textContent=caption[1];$('hudMine').classList.toggle('active-turn',current==='mine');$('hudFoe').classList.toggle('active-turn',current==='theirs');
 $('aimbar').hidden=view.phase!=='playing';$('openResult').hidden=view.phase!=='finished';

 $('aimText').textContent=aim>=0?'Target '+cellName(aim)+' · tap again to fire':view.turn===view.me?'Select a target':'Waiting for opponent';$('fireBtn').disabled=aim<0||!canFire(aim);$('fireBtn').textContent=aim>=0?'Fire at '+cellName(aim):'Fire';
 $('code').textContent=view.code;$('setup').hidden=!setup;$('copy').hidden=view.practice;
 $('phase').textContent=view.phase==='finished'?(view.winner===view.me?'Victory':'Defeat'):view.phase==='playing'?(view.turn===view.me?'Your turn':'Opponent’s turn'):(me.ready?'Fleet secured':'Deploy your fleet');
 $('status').textContent=view.phase==='finished'?'The match has ended. Leave to start a new room.':view.phase==='playing'?(view.turn===view.me?'Select an unexplored opponent cell.':'Waiting for '+(op?.name||'opponent')+'…'):(!op?'Waiting for a friend to join. Share your room code.':me.ready?'Waiting for '+op.name+' to lock their fleet.':'Place each ship, then press Ready.');
 $('ownCount').textContent=setup?fleet.filter(Boolean).length+' / 5 placed':view.remaining+' ships left';$('enemyCount').textContent=op?op.name+(view.enemyRemaining!==null?' · '+view.enemyRemaining+' left':' · '+(op.ready?'ready':'placing')):'Waiting for player';
 $('rotate').textContent=vertical?'Vertical ↻':'Horizontal ↻';$('ready').disabled=pending||!fleet.every(Boolean);$('ready').textContent=fleet.every(Boolean)?'Lock fleet':(5-fleet.filter(Boolean).length)+' ships left';$('event').textContent=view.last?(view.last.by===view.me?'You':'Opponent')+' · '+cellName(view.last.cell)+' · '+(view.last.sunk?'SUNK':view.last.hit?'HIT':'MISS'):'';
 for(let i=0;i<5;i++){let b=shipButtons[i];b.textContent=NAMES[i]+' '+LENGTHS[i]+(fleet[i]?' ✓':'');b.className=(i===selected?'selected ':'')+(fleet[i]?'placed':'');b.disabled=pending}
 for(let c=0;c<100;c++)for(const side of ['own','enemy']){const b=keyButtons[side][c],shots=side==='own'?view.received:view.enemyShots,shot=shots.find(s=>s.cell===c),own=side==='own'&&fleet.some(s=>s?.includes(c));b.className=shot?(shot.sunk?'sunk':shot.hit?'hit':'miss'):own?'ship':side==='enemy'&&c===aim?'aimed':'';b.disabled=side==='own'?!setup||pending:!canFire(c);b.setAttribute('aria-label',(side==='own'?'Fleet ':'Opponent ')+cellName(c)+(shot?' '+(shot.hit?'hit':'miss'):own?' ship':''))}
}
// Real 3D geometry projected into a responsive orthographic camera. Board polygons double as pointer targets.
function fallbackRender(canvas,side,fleets,shots,t,hero=false){
 const rect=canvas.getBoundingClientRect();if(rect.width<1||rect.height<1)return;const dpr=Math.min(devicePixelRatio||1,1.5),W=Math.round(rect.width),H=Math.round(rect.height);
 if(canvas.width!==W*dpr||canvas.height!==H*dpr){canvas.width=W*dpr;canvas.height=H*dpr}
 const ctx=canvas.getContext('2d');if(!ctx)return;ctx.setTransform(dpr,0,0,dpr,0,0);const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#102f3c');bg.addColorStop(.44,'#145061');bg.addColorStop(1,'#09212f');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const mobile=W<500&&!hero,scale=mobile?Math.min(W/11.3,H/9.7):Math.min(W/16.8,H/9);const cx=W/2,cy=H*.47;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const bob=hero&&!reduced?Math.sin(t*.0005)*.12:0;
 const p=(x,y,z)=>mobile?[cx+(x-5)*scale,cy+(z-5)*scale*.83-y*scale*.72]:[cx+(x-z)*scale*.76,cy+(x+z-10)*scale*.385-(y+bob)*scale*.86];
 const poly=(points,fill,stroke='',width=1)=>{ctx.beginPath();points.forEach((v,i)=>{const a=p(...v);i?ctx.lineTo(...a):ctx.moveTo(...a)});ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}};
 // Water and scrolling swells. The board remains fixed while the water moves.
 for(let z=-6;z<17;z+=.8){ctx.beginPath();for(let x=-6;x<17;x+=.36){let y=-.12+.07*Math.sin(x*1.4+z*.8+(reduced?0:t*.0018));let a=p(x,y,z);x===-6?ctx.moveTo(...a):ctx.lineTo(...a)}ctx.strokeStyle='rgba(104,205,207,.12)';ctx.lineWidth=.8;ctx.stroke()}
 poly([[-.35,-.16,-.35],[10.35,-.16,-.35],[10.35,-.16,10.35],[-.35,-.16,10.35]],'#102e3b','#b59865',2);
 const points=[];
 for(let row=0;row<10;row++)for(let col=0;col<10;col++){const cell=row*10+col,coords=[[col,0,row],[col+1,0,row],[col+1,0,row+1],[col,0,row+1]];
  let fill=(row+col)%2?'rgba(19,80,99,.92)':'rgba(24,91,107,.91)';if(side==='own'&&draftHover>=0&&setupOpen()&&arr(draftHover).includes(cell))fill=valid(arr(draftHover),selected)?'#467e83':'#623e3b';
  if(side==='enemy'&&aim===cell)fill='#c89e54';poly(coords,fill,side==='enemy'&&aim===cell?'#ffdd98':'#417886',side==='enemy'&&aim===cell?2:.65);points[cell]=coords.map(v=>p(...v));
 }
 frames.set(side,{points,W,H});
 ctx.font='bold '+Math.max(10,scale*.34)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#bbe9eb';for(let j=0;j<10;j++){ctx.fillText(j+1,...p(j+.5,0,-.34));ctx.fillText(String.fromCharCode(65+j),...p(-.34,0,j+.5))}
 // Convex faceted hulls, upper decks and bridge in 3D coordinates.
 const prism=(ring,y,h,top,shadeA,shadeB)=>{const face=ring.map(([x,z])=>[x,y+h,z]);for(let i=0;i<ring.length;i++){let j=(i+1)%ring.length;poly([[ring[i][0],y,ring[i][1]],[ring[j][0],y,ring[j][1]],face[j],face[i]],i%2?shadeA:shadeB,'#193947',.5)}poly(face,top,'#b1c7c7',.5)};
 let fs=fleets.filter(Boolean).slice().sort((a,b)=>{let sum=c=>Math.floor(c/10)+c%10;return sum(a[a.length-1])-sum(b[b.length-1])});
 for(let cells of fs){let c=cells[0],x=c%10,z=Math.floor(c/10),len=cells.length,vert=cells[1]-c===10;
  const local=(u,v)=>vert?[x+.5+v,z+u]:[x+u,z+.5+v];
  const ring=[[.1,0],[.48,-.32],[len-.37,-.32],[len-.08,0],[len-.37,.32],[.48,.32]].map(([u,v])=>local(u,v));
  const dead=cells.every(c=>shots.some(s=>s.cell===c&&s.hit));
  poly(ring.map(([a,b])=>[a+.10,.015,b+.12]),'#061e2a99');
  prism(ring,.03,.22,dead?'#604a41':'#879eab','#385a6c','#244653');
  let deck=[[.55,-.24],[len-.48,-.24],[len-.48,.24],[.55,.24]].map(([u,v])=>local(u,v));prism(deck,.25,.07,dead?'#705040':'#bdced0','#617e89','#46606a');
  let u=Math.min(len-1,.58+len*.27);let bridge=[[u,-.19],[u+.55,-.19],[u+.55,.19],[u,.19]].map(([a,b])=>local(a,b));prism(bridge,.32,.25,'#d0dedb','#64828b','#486572');
  let mast=local(u+.25,0);let a=p(mast[0],.55,mast[1]),b=p(mast[0],.94,mast[1]);ctx.strokeStyle='#c5d9d4';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
 }
 for(const s of shots){let z=Math.floor(s.cell/10)+.5,x=s.cell%10+.5;let a=p(x,.4,z);ctx.beginPath();if(s.hit){ctx.moveTo(a[0],a[1]-scale*.25);ctx.lineTo(a[0]+scale*.24,a[1]);ctx.lineTo(a[0],a[1]+scale*.22);ctx.lineTo(a[0]-scale*.24,a[1]);ctx.closePath();ctx.fillStyle=s.sunk?'#bd4846':'#f78155';ctx.fill()}else{ctx.ellipse(a[0],a[1],scale*.19,scale*.13,0,0,Math.PI*2)}ctx.strokeStyle=s.hit?'#0f303a':'#d5e8eb';ctx.lineWidth=s.hit?1:2;ctx.stroke();if(s.hit){ctx.strokeStyle='#ffe3b2';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(a[0]-4,a[1]-4);ctx.lineTo(a[0]+4,a[1]+4);ctx.moveTo(a[0]+4,a[1]-4);ctx.lineTo(a[0]-4,a[1]+4);ctx.stroke()}}
 const fx=effects.get(side);if(fx&&!reduced){let dt=t-fx.time;if(dt<1800){let a=p(fx.cell%10+.5,.1,Math.floor(fx.cell/10)+.5);ctx.beginPath();ctx.ellipse(a[0],a[1],scale*(.2+dt/600),scale*(.12+dt/1200),0,0,Math.PI*2);ctx.strokeStyle=fx.hit?'rgba(255,133,67,'+(1-dt/1800)+')':'rgba(221,248,255,'+(1-dt/1800)+')';ctx.lineWidth=2;ctx.stroke();for(let i=0;i<9;i++){let theta=i*Math.PI*2/9;ctx.fillStyle=fx.hit?'#f9bf80':'#c8e9ec';ctx.globalAlpha=1-dt/1800;ctx.beginPath();ctx.arc(a[0]+Math.cos(theta)*dt*.014,a[1]+Math.sin(theta)*dt*.006-Math.sin(dt/1800*Math.PI)*scale*.5,2,0,7);ctx.fill();ctx.globalAlpha=1}}else effects.delete(side)}
}
const demoFleet=[[1,2,3,4,5],[19,29,39,49],[51,52,53],[66,76,86],[82,83]];
function sceneRender(canvas,side,ships,shots,t,hero=false){
 const preview=side==='own'&&draftHover>=0&&setupOpen()?arr(draftHover):[];
 const ok=renderBoard(canvas,side,ships,shots,t,{hero,aim:side==='enemy'?aim:-1,preview,previewValid:preview.length?valid(preview,selected):true,fx:effects.get(side)});
 if(!ok)fallbackRender(canvas,side,ships,shots,t,hero)
}
let lastFrame=0;function frame(t){const interval=innerWidth>900?15:32;if(t-lastFrame>interval&&!document.hidden&&!cutPlaying){lastFrame=t;if($('lobby').hidden&&view){sceneRender($('own'),'own',fleet,view.received,t);sceneRender($('enemy'),'enemy',view.enemySunk??[],view.enemyShots,t)}else sceneRender($('heroCanvas'),'hero',demoFleet,[],t,true)}requestAnimationFrame(frame)}requestAnimationFrame(frame);
function playNextCut(){
 const s=cutQueue.shift();if(!s){cutPlaying=false;$('cinematic').hidden=true;returnFocus?.focus?.();returnFocus=null;update();if(pendingResult){pendingResult=false;showResult()}return}
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){playNextCut();return}
 cutPlaying=true;returnFocus??=document.activeElement;
 $('cinematic').hidden=false;$('cutTitle').textContent=s.sunk?'SHIP DESTROYED':'DIRECT HIT';$('cutSub').textContent=(s.side==='enemy'?'Opponent fleet':'Your fleet')+' · '+cellName(s.cell);$('skipCut').focus();update();
 let ended=false;
 const finish=()=>{if(ended)return;ended=true;cutCancel=null;$('cinematic').hidden=true;cutPlaying=false;playNextCut()};
 const cancel=showImpact($('cutscene'),s,finish,replayMode);if(typeof cancel==='function')cutCancel=cancel;else if(!ended){$('cinematic').classList.add('fallback-cut');const timer=setTimeout(finish,800);cutCancel=()=>{clearTimeout(timer);finish()}}
}
$('skipCut').onclick=()=>{if(cutCancel)cutCancel()};
function updateReplay(){ $('replayMode').textContent='Replays: '+({quick:'Quick',full:'Cinematic',off:'Off'}[replayMode]);}
updateReplay();$('replayMode').onclick=()=>{const modes=['quick','full','off'];replayMode=modes[(modes.indexOf(replayMode)+1)%3];try{localStorage.setItem('fleetline-replay-mode',replayMode)}catch{}updateReplay()};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{error('Fullscreen is not supported here. Use F11 on PC.')}};
document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen'});
function showResult(){if(!view||view.phase!=='finished')return;const won=view.winner===view.me,shots=view.enemyShots,hits=shots.filter(s=>s.hit).length;
 $('result').hidden=false;$('resultCard').classList.toggle('win',won);$('resultCard').classList.toggle('loss',!won);
 $('resultTitle').textContent=won?'VICTORY':'DEFEAT';$('resultEyebrow').textContent=won?'FLEET COMMAND / MISSION SUCCESS':'FLEET COMMAND / MATCH COMPLETE';$('resultMessage').textContent=won?'Enemy fleet eliminated. Outstanding work, Captain.':'Your fleet has been defeated. Regroup and try again.';
 $('resultHits').textContent=hits;$('resultAccuracy').textContent=(shots.length?Math.round(hits/shots.length*100):0)+'%';$('resultRemaining').textContent=view.remaining+'/5';
 $('resultParticles').replaceChildren(...Array.from({length:won?50:12},(_,i)=>{const e=document.createElement('i');e.style.setProperty('--x',((i*43%100)-50)*1.2+'vw');e.style.setProperty('--y',((i*37%100)-50)*.9+'vh');e.style.setProperty('--r',i*97+'deg');e.style.setProperty('--delay',(i%8)*.055+'s');return e}));
 $('playAgain').textContent=view.practice?'Play again':'New online room';$('playAgain').focus();matchResultShown=true;
}
$('openResult').onclick=showResult;$('viewBoard').onclick=()=>{$('result').hidden=true;$('openResult').focus()};
$('playAgain').onclick=()=>{const practice=view?.practice,name=view?.players[view.me]?.name||'';leave(false);$('name').value=name;start('create',{practice:!!practice})};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cutPlaying){e.preventDefault();cutQueue=[];if(cutCancel)cutCancel()}else if(e.key==='Escape'&&!$('result').hidden){$('result').hidden=true;$('openResult').focus()}})
$('openLeaderboard').onclick=async()=>{const panel=$('leaderboard');panel.hidden=false;$('rankStatus').textContent='Loading records…';$('ranking').replaceChildren();try{const data=await api('leaderboard',{},null);$('rankStatus').textContent=data.rows.length?'Ranked by wins, then win rate.':'No competitive matches completed yet. Be the first captain on the board.';data.rows.forEach((r,i)=>{const row=document.createElement('tr');[i+1,r.name+' #'+r.tag,r.wins,r.losses,Math.round(r.wins/r.games*100)+'%'].forEach(cell=>{const el=document.createElement('td');el.textContent=cell;row.append(el)});$('ranking').append(row)})}catch(ex){$('rankStatus').textContent='Unable to load records: '+ex.message}panel.scrollIntoView({block:'start'});};
$('closeLeaderboard').onclick=()=>{$('leaderboard').hidden=true;$('openLeaderboard').focus()};

function polyContains(pt,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){let [a,b]=poly[i],[c,d]=poly[j];if((b>pt[1])!==(d>pt[1])&&pt[0]<(c-a)*(pt[1]-b)/(d-b)+a)inside=!inside}return inside}
function hitCell(e,side){let result=cellAt(e.currentTarget,e);if(result!==null)return result;let f=frames.get(side),r=e.currentTarget.getBoundingClientRect();if(!f)return -1;return f.points.findIndex(poly=>polyContains([e.clientX-r.left,e.clientY-r.top],poly))}
for(const side of ['own','enemy']){$(side).addEventListener('click',e=>{let c=hitCell(e,side);if(c>=0)onCell(side,c)});if(side==='own'){$(side).addEventListener('pointermove',e=>{draftHover=hitCell(e,side)});$(side).addEventListener('pointerleave',()=>{draftHover=-1})}}
try{const code=new URLSearchParams(location.search).get('join');if(code){$('room').value=code.toUpperCase().slice(0,7)}const saved=JSON.parse(sessionStorage.getItem(STORAGE)||(!code?localStorage.getItem(STORAGE):'null'));if(saved?.token&&saved?.code){api('state',{},saved).then(d=>enter({token:saved.token,view:d.view})).catch(()=>{})}}catch{}
