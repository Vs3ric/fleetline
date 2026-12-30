import {createServer} from 'node:http';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');db.exec(readFileSync('drizzle/0000_rooms.sql','utf8'));
const env={DB:{prepare(q){return{bind(...args){return{async first(){return db.prepare(q).get(...args)},async all(){return{results:db.prepare(q).all(...args)}},async run(){return{meta:{changes:db.prepare(q).run(...args).changes}}}}}}}}};
// Local-only UI fixture: seed a legitimate almost-complete match through the same rules API.
async function nearVictory(){
 const post=async(path,b)=>{const r=await worker.fetch(new Request('http://localhost/api/'+path,{method:'POST',body:JSON.stringify(b)}),env);if(!r.ok)throw new Error('Fixture rejected '+path);return r.json()};
 const a=await post('create',{name:'QA Captain'}),code=a.view.code,b=await post('join',{code,name:'QA Fleet'});
 const aa={code,token:a.token},bb={code,token:b.token},F=[[0,1,2,3,4],[10,11,12,13],[20,21,22],[30,31,32],[40,41]];
 await post('ready',{...aa,fleet:F});await post('ready',{...bb,fleet:F});
 const cells=F.flat().slice(0,-1);for(let i=0;i<cells.length;i++){
  const as=(await post('state',aa)).view;
  await post('fire',{...aa,cell:cells[i],revision:as.revision,cmdId:crypto.randomUUID()});
  const bs=(await post('state',bb)).view;
  await post('fire',{...bb,cell:99-i,revision:bs.revision,cmdId:crypto.randomUUID()});
 }
 return aa;
}
createServer(async(req,res)=>{try{if(req.url==='/qa/victory'&&req.method==='GET'){const seat=await nearVictory();res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});res.end('<!doctype html><title>Fleetline local QA fixture</title><script>sessionStorage.setItem("fleetline-seat-v1",'+JSON.stringify(JSON.stringify(seat))+');location.replace("/")</script>');return}const bits=[];for await(const b of req)bits.push(b);const method=req.method;const response=await worker.fetch(new Request('http://localhost'+req.url,{method,headers:req.headers,...(['GET','HEAD'].includes(method)?{}:{body:Buffer.concat(bits)})}),env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))}catch(e){res.writeHead(500);res.end('Preview error')}}).listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Fleetline dev ready'));
