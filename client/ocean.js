import * as T from '/three.module.js';
const scenes=new WeakMap(), failed=new WeakSet(), reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const colors={sea:0x163d58,ship:0x637883,deck:0x9aa6ab,dark:0x293d49,brass:0xffcf77};
const smokeMat=()=>new T.MeshStandardMaterial({color:0x333238,transparent:true,opacity:.75,roughness:1,depthWrite:false});
const mat=(color,roughness=.7,metalness=.12)=>new T.MeshStandardMaterial({color,roughness,metalness});
function box(w,h,d,x,y,z,m){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);return o}
function hullShape(l,w){const s=new T.Shape();const h=l*.49; s.moveTo(-h,-w*.22);s.lineTo(-h+.15,-w*.5);s.lineTo(h-l*.21,-w*.5);s.quadraticCurveTo(h-.06,-w*.4,h,0);s.quadraticCurveTo(h-.06,w*.4,h-l*.21,w*.5);s.lineTo(-h+.15,w*.5);s.lineTo(-h,w*.22);s.closePath();return s}
function deckMesh(l,w,d,m,y){const g=new T.ExtrudeGeometry(hullShape(l,w),{depth:d,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.035,bevelThickness:.04,curveSegments:6});g.rotateX(-Math.PI/2);const o=new T.Mesh(g,m);o.position.y=y;return o}
function vessel(len,generic=false){
 const g=new T.Group(),l=len*.91,w=Math.min(.79,len*.19+.21),base=mat(colors.ship,.42,.35),deck=mat(colors.deck,.68,.12),dark=mat(colors.dark,.85,.08);
 g.add(deckMesh(l,w,.24,base,-.13));g.add(deckMesh(l*.97,w*.87,.095,deck,.15));g.add(deckMesh(l*.96,w*.92,.035,mat(0x863d3a),-.14));
 const castle=generic?l*.25:(len===5?l*.17:l*.27),offset=len===5?-l*.17:-l*.1;
 if(len===5&&!generic){g.add(box(l*.85,.055,w*.77,0,.30,0,mat(0x414b4f)));for(let j=0;j<8;j++)g.add(box(.15,.012,.035,-l*.36+j*l*.1,.337,0,mat(0xd9cec1)));g.add(box(l*.77,.01,.025,0,.335,-w*.37,mat(0xcfbd96)))}
 g.add(box(castle,.24,w*.41,offset,.38,w*(len===5?.22:0),base));g.add(box(castle*.68,.15,w*.32,offset,.56,w*(len===5?.22:0),deck));
 for(let k=0;k<4;k++)g.add(box(.035,.055,.025,offset-castle*.22+k*castle*.14,.56,w*.22+.15,mat(0x182f39)));
 const mast=new T.Mesh(new T.CylinderGeometry(.022,.028,.46,6),dark);mast.position.set(offset,.87,w*(len===5?.22:0));g.add(mast);g.add(box(.38,.032,.024,offset,1.06,w*(len===5?.22:0),dark));
 if(len>2){g.add(box(l*.11,.21,w*.2,-l*.31,.35,0,dark));g.add(box(.08,.11,.16,l*.30,.31,0,dark))}
 for(let k=0;k<Math.max(1,len-2);k++)g.add(box(.07,.07,.12, l*.18-k*.22,.28,w*.25,mat(0xd9d1b0)));
 for(const x of [-l*.4,l*.35]){g.add(box(.039,.11,.038,x,.28,-w*.39,dark));g.add(box(.039,.11,.038,x,.28,w*.39,dark))}
 return g;
}
const oceanVert=`
varying vec3 wp;uniform float time;
void main(){
 vec4 p=modelMatrix*vec4(position,1.0);
 p.y+=.035*sin(p.x*1.8+p.z*1.25+time*1.1)+.025*sin(p.x*3.0-p.z*.9-time*.9);
 wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
}`;
const oceanFrag=`
precision highp float;varying vec3 wp;uniform float time;uniform vec3 sun;
float hashW(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noiseW(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hashW(i),hashW(i+vec2(1.,0.)),u.x),mix(hashW(i+vec2(0.,1.)),hashW(i+vec2(1.,1.)),u.x),u.y);}
float wave(vec2 p){vec2 drift=vec2(time*.15,-time*.11);vec2 bend=vec2(noiseW(p*.44+drift),noiseW(p*.39-drift))*2.5;vec2 q=p+bend;return .32*sin(dot(q,vec2(1.8,1.05))+time*.82)+.22*sin(dot(q,vec2(-2.7,1.88))-time*.68)+.20*(noiseW(q*3.2+drift*2.)-.5)+.10*(noiseW(q*8.7-drift*3.)-.5)+.07*(noiseW(q*18.+drift*6.)-.5);}
void main(){
 vec2 p=wp.xz;float v=wave(p);float h=.05;
 vec3 n=normalize(vec3((wave(p+vec2(h,0.))-v)*-1.1,1.,(wave(p+vec2(0.,h))-v)*-1.1));
 vec3 eye=normalize(cameraPosition-wp);float fresnel=pow(1.-max(0.,dot(n,eye)),3.);
 vec3 col=mix(vec3(.004,.022,.045),vec3(.016,.078,.125),.42+v*.21);
 vec3 sky=mix(vec3(.037,.09,.16),vec3(.24,.29,.34),fresnel*.8);
 col=mix(col,sky,fresnel*.72);
 vec3 halfDir=normalize(sun+eye);float glint=pow(max(dot(n,halfDir),0.),96.);
 col+=glint*vec3(.38,.30,.19)*.27;
 float crest=smoothstep(.40,.60,v)*.06;col+=crest*vec3(.37,.61,.62);
 float fog=1.-exp(-length(cameraPosition-wp)*.012);col=mix(col,vec3(.10,.17,.24),fog*.42);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const skyVert=`varying vec3 vp;void main(){vp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyFrag=`
precision highp float;varying vec3 vp;uniform vec3 sun;
float n(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(n(i),n(i+vec2(1,0)),u.x),mix(n(i+vec2(0,1)),n(i+vec2(1,1)),u.x),u.y);}
float f(vec2 p){return .55*noise(p)+.26*noise(p*2.1)+.13*noise(p*4.2)+.06*noise(p*8.4);}
void main(){vec3 d=normalize(vp-cameraPosition);float y=max(0.,d.y);vec3 c=mix(vec3(.47,.57,.62),vec3(.075,.19,.31),pow(y,.43));float light=pow(max(dot(d,sun),0.),20.);c+=vec3(.27,.17,.09)*light;float disk=smoothstep(.9992,.9998,dot(d,sun));c+=vec3(1.,.79,.50)*disk;vec2 uv=d.xz/max(.16,d.y+.12);float cloud=smoothstep(.54,.74,f(uv*3.1));c=mix(c,vec3(.55,.6,.64),cloud*.60*smoothstep(.03,.2,d.y));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
function oceanScene(canvas,cut=false){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.11;
 const scene=new T.Scene(),sun=V(-.54,.36,-.76).normalize();scene.fog=new T.FogExp2(0x8297a0,.017);
 const camera=new T.PerspectiveCamera(cut?42:39,1,.1,320);
 scene.add(new T.HemisphereLight(0xc5e5f5,0x29434d,2.1));const sunLight=new T.DirectionalLight(0xffe4ba,3);sunLight.position.set(-8,9,-3);scene.add(sunLight);
 const sky=new T.Mesh(new T.SphereGeometry(145,28,14),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sun:{value:sun}},vertexShader:skyVert,fragmentShader:skyFrag}));sky.frustumCulled=false;scene.add(sky);
 const water=new T.Mesh(new T.PlaneGeometry(220,220,90,90),new T.ShaderMaterial({uniforms:{time:{value:0},sun:{value:sun}},vertexShader:oceanVert,fragmentShader:oceanFrag}));water.rotation.x=-Math.PI/2;water.position.y=-.085;scene.add(water);
 return {renderer,scene,camera,water,cut,width:0,height:0}
}
function label(text){const c=document.createElement('canvas');c.width=96;c.height=64;const x=c.getContext('2d');x.font='bold 38px ui-monospace,monospace';x.textAlign='center';x.textBaseline='middle';x.shadowColor='#06131d';x.shadowBlur=5;x.fillStyle='#eef2e9';x.fillText(text,48,32);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const sp=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthTest:false}));sp.scale.set(.76,.52,1);return sp}
function line(points,material){return new T.Line(new T.BufferGeometry().setFromPoints(points),material)}
function xy(c){return [c%10-4.5,Math.floor(c/10)-4.5]}
function ring(radius,color,thickness=.022){const o=new T.Mesh(new T.TorusGeometry(radius,thickness,6,32),new T.MeshBasicMaterial({color}));o.rotation.x=-Math.PI/2;return o}
function placeMarker(c,type){const group=new T.Group(),[x,z]=xy(c);group.position.set(x,.08,z);if(type.hit){let o=new T.Mesh(new T.OctahedronGeometry(.18),new T.MeshBasicMaterial({color:type.sunk?0xff4a42:0xff7840}));o.position.y=.31;group.add(o);group.add(ring(.28,type.sunk?0xf04c4c:0xffa25e,.025))}else group.add(ring(.22,0xe1edee,.024));return group}
function createBoard(canvas,hero){
 const o=oceanScene(canvas);o.hero=hero;o.grid=new T.Group();o.scene.add(o.grid);
 const divider=new T.LineBasicMaterial({color:0xb9d1d5,transparent:true,opacity:.56}),edge=new T.LineBasicMaterial({color:0xd6d7c9,transparent:true,opacity:.91});
 for(let i=0;i<=10;i++){const at=i-5;const m=(i===0||i===10)?edge:divider;o.grid.add(line([V(-5,.035,at),V(5,.035,at)],m),line([V(at,.035,-5),V(at,.035,5)],m))}
 for(let i=0;i<10;i++){const a=label(String(i+1));a.position.set(i-4.5,.13,-5.36);o.grid.add(a);const b=label(String.fromCharCode(65+i));b.position.set(-5.35,.13,i-4.5);o.grid.add(b)}
 const corners=new T.LineBasicMaterial({color:colors.brass,transparent:true,opacity:.8});for(const x of [-5,5])for(const z of [-5,5]){o.grid.add(line([V(x-Math.sign(x)*.45,.045,z),V(x,.045,z),V(x,.045,z-Math.sign(z)*.45)],corners))}
 o.fleet=new T.Group();o.marks=new T.Group();o.scene.add(o.fleet,o.marks);o.hash='';o.highlights=[];for(let i=0;i<5;i++){const q=new T.Mesh(new T.PlaneGeometry(.90,.90),new T.MeshBasicMaterial({color:colors.brass,opacity:.37,transparent:true,side:T.DoubleSide,depthWrite:false}));q.rotation.x=-Math.PI/2;q.position.y=.055;q.visible=false;o.scene.add(q);o.highlights.push(q)}
 o.pulse=ring(.4,0xffcd85,.025);o.pulse.visible=false;o.scene.add(o.pulse);return o
}
function disposeGroup(g){for(const item of [...g.children]){item.traverse(o=>{o.geometry?.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose()}});g.remove(item)}}
function resize(o,canvas){const w=canvas.clientWidth,h=canvas.clientHeight;if(w<=0||h<=0)return false;if(o.width!==w||o.height!==h){o.width=w;o.height=h;o.renderer.setSize(w,h,false);o.camera.aspect=w/h;o.camera.updateProjectionMatrix()}return true}
export function renderBoard(canvas,side,fleet,shots,t,{hero=false,aim=-1,preview=[],previewValid=true,fx=null}={}){
 if(failed.has(canvas))return false;let o=scenes.get(canvas);
 if(!o){try{o=createBoard(canvas,hero);scenes.set(canvas,o)}catch(e){failed.add(canvas);return false}}
 if(!resize(o,canvas))return true;
 const mobile=o.width<550&&!hero;
 if(hero){o.camera.position.set(7.5,10.5,13.0);o.camera.lookAt(0,.0,0)}else if(mobile){o.camera.position.set(0,15.8,8.8);o.camera.lookAt(0,0,0)}else{o.camera.position.set(3.9,11.7,12.8);o.camera.lookAt(0,0,0)}
 o.camera.updateMatrixWorld();o.water.material.uniforms.time.value=reduced()?0:t/1000;
 const key=JSON.stringify([fleet,shots]);if(key!==o.hash){o.hash=key;disposeGroup(o.fleet);disposeGroup(o.marks);for(const s of fleet.filter(Boolean)){const model=vessel(s.length);const a=xy(s[0]),b=xy(s[s.length-1]);model.position.set((a[0]+b[0])/2,0,(a[1]+b[1])/2);if(s[1]-s[0]===10)model.rotation.y=-Math.PI/2;const dead=s.every(c=>shots.some(q=>q.cell===c&&q.hit));if(dead){model.rotation.z=.24;model.position.y=-.14;model.traverse(x=>{if(x.material?.color)x.material.color.multiplyScalar(.55)})}o.fleet.add(model)}
 for(const s of shots)o.marks.add(placeMarker(s.cell,s));}
 const highlights=aim>=0?[aim]:preview;for(let i=0;i<o.highlights.length;i++){const q=o.highlights[i],c=highlights[i];q.visible=Number.isInteger(c)&&c>=0&&c<100;if(q.visible){const [x,z]=xy(c);q.position.x=x;q.position.z=z;q.material.color.set(aim>=0?colors.brass:previewValid?0x7fe7dc:0xff614c)}}
 o.pulse.visible=!!fx&&!reduced()&&t-fx.time<1800;if(o.pulse.visible){const [x,z]=xy(fx.cell);o.pulse.position.set(x,.09,z);const q=1+(t-fx.time)/450;o.pulse.scale.set(q,q,q);o.pulse.material.color.set(fx.hit?0xff8842:0xe1f7f5)}
 o.renderer.render(o.scene,o.camera);return true;
}
export function cellAt(canvas,event){
 const o=scenes.get(canvas);if(!o)return null;const r=canvas.getBoundingClientRect(),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1),o.camera);const p=new T.Vector3();if(!ray.ray.intersectPlane(new T.Plane(V(0,1,0),0),p))return -1;const x=Math.floor(p.x+5),z=Math.floor(p.z+5);return x>=0&&x<10&&z>=0&&z<10?z*10+x:-1;
}
let cinematic=null;
export function showImpact(canvas,shot,done,mode='quick'){
 if(reduced()){done();return false}try{
  if(!cinematic){cinematic=oceanScene(canvas,true);cinematic.content=new T.Group();cinematic.scene.add(cinematic.content)}
  const o=cinematic;disposeGroup(o.content);const ship=vessel(shot.sunk?(shot.length||4):3,true);ship.position.y=.09;o.content.add(ship);
  const flash=new T.PointLight(0xff7a38,0,12,2);flash.position.set(.48,.78,0);o.content.add(flash);
  const puffs=[],sparks=[],spray=[],orange=new T.MeshBasicMaterial({color:0xffa83f,transparent:true}),foam=new T.MeshBasicMaterial({color:0xe5f6fa,transparent:true});
  // Stylized fictional impact particles; no real-world weapon modeling.
  const seed=(i)=>{const n=Math.sin(i*95.31+shot.cell*31.41)*45838.137;return n-Math.floor(n)};
  for(let i=0;i<34;i++){const a=seed(i)*Math.PI*2,r=.3+seed(i+60)*1.1;const m=new T.Mesh(new T.IcosahedronGeometry(.10+seed(i+30)*.08,0),i%2?orange.clone():foam.clone());o.content.add(m);sparks.push({m,x:Math.cos(a)*r,z:Math.sin(a)*r,up:.8+seed(i+50)*1.8})}
  for(let i=0;i<12;i++){const m=new T.Mesh(new T.IcosahedronGeometry(.21+seed(i+100)*.11,1),smokeMat());o.content.add(m);puffs.push({m,x:(seed(i+200)-.5)*.8,z:(seed(i+250)-.5)*.7,d:seed(i+300)*.22})}
  for(let i=0;i<22;i++){const m=new T.Mesh(new T.SphereGeometry(.035,5,4),foam.clone());o.content.add(m);spray.push({m,dx:(seed(i+400)-.5)*2.8,dz:(seed(i+500)-.5)*2.8,dy:.9+seed(i+600)*1.2})}
  const shock=ring(.3,0xf8d6a6,.03);shock.position.set(.4,.08,0);o.content.add(shock);
  const begun=performance.now(),duration=mode==='full'?(shot.sunk?3000:2200):(shot.sunk?1500:850);let cancel=false;
  function draw(now){if(cancel)return;let u=Math.min(1,(now-begun)/duration),dt=u*(shot.sunk?3.6:2.5);if(!resize(o,canvas)){requestAnimationFrame(draw);return}
   const angle=-.63+u*.45;o.camera.position.set(6.8*Math.cos(angle),2.15+u*.25,6.8*Math.sin(angle)+4.2);o.camera.lookAt(0,.35,0);o.water.material.uniforms.time.value=dt;
   const f=Math.max(0,dt-.20);flash.intensity=dt<.2?0:Math.max(0,18*Math.exp(-f*6));const active=dt>.2;
   for(const s of sparks){s.m.visible=active&&f<1.15;s.m.position.set(.48+s.x*f,.5+s.up*f-1.6*f*f,s.z*f);s.m.material.opacity=Math.max(0,1-f*.85)}
   for(const s of spray){s.m.visible=active&&f<1.3;s.m.position.set(.48+s.dx*f,Math.max(-.1,s.dy*f-1.3*f*f),s.dz*f);s.m.material.opacity=Math.max(0,1-f*.6)}
   for(const p of puffs){const k=Math.max(0,f-p.d);p.m.visible=k>0;p.m.position.set(.48+p.x*k+.15*k,.48+k*.64,p.z*k);p.m.scale.setScalar(.7+k*.95);p.m.material.opacity=Math.max(0,.65-k*.20)}
   shock.visible=active&&f<1.2;shock.scale.setScalar(1+f*5);if(shot.sunk){const sink=Math.max(0,(dt-.85)/2.1);ship.position.y=.09-sink*.85;ship.rotation.x=-sink*.50;ship.rotation.z=sink*.22}
   o.renderer.render(o.scene,o.camera);
   if(now-begun<duration)requestAnimationFrame(draw);else done()
  }requestAnimationFrame(draw);return ()=>{cancel=true;done()}
 }catch(e){done();return false}
}
