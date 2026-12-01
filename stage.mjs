import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { animateActor, bedPhoneMount, bedPhonePickup, prepareActor, WALK_PACE } from './actor-motion.mjs';
import { cast, clamp, getCameraEffectStart, getCameraTransitionDuration, getSadReactionStart, PANTAI_REVEAL_HOLD, textFace } from './episode.mjs';
import { applyCharacterLook, createBeachReflection, createLobbyReflection, createNightWardrobe, createSceneReflections, createSurfaceGrain } from './cinema-look.mjs';
import { createMinimarket, minimarketSeating, minimarketTable } from './minimarket.mjs';
import { createOfficeLobby, lobbyCast } from './office-lobby.mjs';
import { createOfficeFlashback, flashbackCamera } from './office-flashback.mjs';
import { createBeachEnvironment } from './beach-environment.mjs';
import { beachCast, beachTable, createBeachCafe } from './beach-cafe.mjs';
import { setVacationWardrobe } from './beach-wardrobe.mjs';
import { createNightSidewalk } from './night-sidewalk.mjs';
import { createFridayWardrobe } from './friday-wardrobe.mjs';
import { createSadSpotlight } from './sad-rain.mjs';
import { createKosBima } from './kos-set.mjs';

function random(seed) {
  return () => {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    return seed/4294967296;
  };
}
let rnd;
const std=(color,roughness=.72,other={})=>new THREE.MeshStandardMaterial({color,roughness,...other});
const unlit=(color,other={})=>new THREE.MeshBasicMaterial({color,...other});
const TAU=Math.PI*2;
const tableY=.72;
const seatY=.425;

function component(parent, geometry, material, x,y,z) {
  const object=new THREE.Mesh(geometry,material);
  object.position.set(x,y,z);
  parent.add(object);
  return object;
}
function box(parent,m,w,h,d,x,y,z) {
  return component(parent,new THREE.BoxGeometry(w,h,d),m,x,y,z);
}
function tube(parent,m,r1,r2,h,x,y,z,segments=24) {
  return component(parent,new THREE.CylinderGeometry(r1,r2,h,segments),m,x,y,z);
}
function orb(parent,m,r,x,y,z,scale=[1,1,1]) {
  const o=component(parent,new THREE.SphereGeometry(r,18,10),m,x,y,z);
  o.scale.set(...scale);
  return o;
}

function woodTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=160;
  const ctx=canvas.getContext('2d');
  const tone=ctx.createLinearGradient(0,0,0,160);
  [[0,'#6a3c24'],[.28,'#925d39'],[.55,'#795035'],[.81,'#895637'],[1,'#5c3525']]
    .forEach(([at,color])=>tone.addColorStop(at,color));
  ctx.fillStyle=tone; ctx.fillRect(0,0,768,160);
  for(let i=0;i<410;i++){
    const y=rnd()*160, x=rnd()*768, len=18+rnd()*450;
    ctx.strokeStyle=i%4?'rgba(37,16,10,.17)':'rgba(241,188,125,.22)';
    ctx.lineWidth=.35+rnd()*1.4;
    ctx.beginPath(); ctx.moveTo(x,y);
    ctx.bezierCurveTo(x+len*.36,y-2-rnd()*3,x+len*.72,y+3,x+len,y+rnd()*2);
    ctx.stroke();
  }
  for(let i=0;i<7;i++){
    const x=45+rnd()*680,y=12+rnd()*136;
    for(let n=0;n<5;n++){
      ctx.strokeStyle='rgba(45,24,15,.19)';
      ctx.beginPath();ctx.ellipse(x,y,6+n*5,1+n*.7,0,0,TAU);ctx.stroke();
    }
  }
  const result=new THREE.CanvasTexture(canvas);
  result.colorSpace=THREE.SRGBColorSpace;
  result.anisotropy=4;
  return result;
}

function reliefFor(texture) {
  const relief=texture.clone();
  relief.colorSpace=THREE.NoColorSpace;
  relief.needsUpdate=true;
  return relief;
}

function table(scene) {
  const grain=woodTexture();
  const relief=reliefFor(grain);
  const boards=[0xc5a084,0xc9a27c,0xbf8969].map(color=>std(color,.52,{
    map:grain,bumpMap:relief,bumpScale:.013,
  }));
  const timber=std(0x65412d,.75,{map:grain});
  const fastener=std(0x2a221e,.46,{metalness:.36});
  for(let i=0;i<6;i++){
    const z=.182+i*.111;
    box(scene,boards[i%3],1.22,.043,.109,0,tableY-.0215,z);
    for(const side of [-1,1]) tube(scene,fastener,.005,.005,.0015,side*.565,tableY+.0005,z,8);
  }
  for(const x of [-.56,.56]){
    box(scene,timber,.044,.071,.58,x,tableY-.074,.46);
    for(const z of [.18,.735]){
      box(scene,timber,.053,.685,.058,x,.343,z);
      box(scene,fastener,.058,.019,.064,x,.013,z);
    }
  }
  box(scene,timber,1.11,.057,.040,0,tableY-.067,.754);
}

function softContact(scene,texture,x,z,w,d,strength=.76){
  const shadow=component(scene,new THREE.PlaneGeometry(w,d),unlit(0x101115,{
    alphaMap:texture,transparent:true,opacity:strength,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  }),x,.005,z);
  shadow.rotation.x=-Math.PI/2;
  return shadow;
}

function contactTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=96;canvas.height=96;
  const ctx=canvas.getContext('2d');
  const grad=ctx.createRadialGradient(48,48,2,48,48,48);
  grad.addColorStop(0,'#fff');
  grad.addColorStop(.3,'#aaa');
  grad.addColorStop(.67,'#343434');
  grad.addColorStop(1,'#000');
  ctx.fillStyle=grad;ctx.fillRect(0,0,96,96);
  return new THREE.CanvasTexture(canvas);
}

function footContacts(scene,actor,texture){
  const contacts=Object.values(actor.legs).map(({foot,footModelRest})=>({
    foot,
    modelToFoot:footModelRest.clone().invert(),
    shadow:softContact(scene,texture,0,0,.191,.294),
  }));
  const rotation=new THREE.Quaternion(), inverse=new THREE.Quaternion();
  const center=new THREE.Vector3(), offset=new THREE.Vector3(), scale=new THREE.Vector3();
  const up=new THREE.Vector3(), toes=new THREE.Vector3();
  return function update(){
    for(const {foot,modelToFoot,shadow} of contacts){
      foot.updateWorldMatrix(true,false);
      foot.matrixWorld.decompose(center,rotation,scale);
      rotation.multiply(modelToFoot);
      up.set(0,1,0).applyQuaternion(inverse.copy(rotation).invert());
      // The rig uses the same ellipsoidal shoe-sole shape for foot placement.
      const support=Math.hypot(.05564*up.x,.03328*up.y,.1092*up.z);
      offset.set(0,-.05824,.0442).applyQuaternion(rotation);
      center.add(offset);
      toes.set(0,0,1).applyQuaternion(rotation);
      const lift=Math.max(0,center.y-support);
      shadow.position.set(center.x,.006,center.z);
      shadow.rotation.z=Math.atan2(toes.x,toes.z);
      shadow.scale.setScalar(1+lift*2.2);
      shadow.material.opacity=.75*(1-smooth(lift/.123));
    }
  };
}

function plasticStool(scene,cfg,color){
  const stool=new THREE.Group();
  stool.position.set(cfg.x,0,cfg.z-.008);
  stool.rotation.y=cfg.yaw;
  scene.add(stool);
  const shell=std(color,.61);
  const shade=std(new THREE.Color(color).multiplyScalar(.74),.71);
  const grip=std(new THREE.Color(color).multiplyScalar(1.2),.59);
  const shape=new THREE.Shape();
  const w=.166,d=.164,r=.035;
  shape.moveTo(-w+r,-d);
  shape.lineTo(w-r,-d);shape.quadraticCurveTo(w,-d,w,-d+r);
  shape.lineTo(w,d-r);shape.quadraticCurveTo(w,d,w-r,d);
  shape.lineTo(-w+r,d);shape.quadraticCurveTo(-w,d,-w,d-r);
  shape.lineTo(-w,-d+r);shape.quadraticCurveTo(-w,-d,-w+r,-d);
  const seat=component(stool,new THREE.ExtrudeGeometry(shape,{
    depth:.020,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.007,bevelThickness:.005,curveSegments:4
  }),shell,0,seatY-.025,0);
  seat.rotation.x=-Math.PI/2;
  for(const x of [-1,1]) for(const z of [-1,1]){
    const leg=box(stool,shell,.042,.393,.054,x*.135,.204,z*.136);
    leg.rotation.z=x*.088;leg.rotation.x=-z*.053;
    box(stool,shade,.059,.018,.057,x*.15,.011,z*.143);
  }
  for(const z of [-.128,.128]) box(stool,shell,.256,.050,.021,0,seatY-.057,z);
  for(const x of [-.127,.127]) box(stool,shell,.025,.052,.248,x,seatY-.057,0);
  for(const z of [-.134,.134]) box(stool,grip,.265,.019,.021,0,.157,z);
}

function drinks(scene,reflection) {
  const plastic=std(0xe9f6ff,.23,{
    transparent:true,opacity:.22,depthWrite:false,envMap:reflection,envMapIntensity:.62,
  });
  const rim=std(0xd1e3e9,.26,{
    transparent:true,opacity:.47,depthWrite:false,envMap:reflection,envMapIntensity:.49,
  });
  const straw=std(0x221b19,.44);
  const ice=std(0xe5e3bf,.29,{transparent:true,opacity:.65});
  for (const [x,z,tea] of [[-.385,.43,false],[.08,.332,false],[.395,.47,true]]){
    const h=.119, y=tableY;
    const liquid=std(tea?0x9a410c:0xb47a4b,.23);
    tube(scene,liquid,.046,.034,.103,x,y+.053,z);
    tube(scene,plastic,.050,.037,h,x,y+h*.5,z);
    tube(scene,rim,.052,.052,.007,x,y+h,z);
    for(let j=0;j<5;j++){
      const o=box(scene,ice,.020,.011,.020,x+(rnd()-.5)*.065,y+.104+rnd()*.008,z+(rnd()-.5)*.061);
      o.rotation.y=rnd()*3;
    }
    const stick=tube(scene,tea?std(0xe5d0a9):straw,.0037,.0037,.097,x+.016,y+.150,z,9);
    stick.rotation.z=tea?.13:-.14;
  }
  const ceramic=std(0xddd6bb,.46);
  const plate=tube(scene,ceramic,.124,.102,.013,-.13,tableY+.009,.628,40);
  plate.scale.z=.77;
  const edge=component(scene,new THREE.TorusGeometry(.116,.004,9,48),std(0x637e67,.57),-.13,tableY+.016,.628);
  edge.rotation.x=-Math.PI/2; edge.scale.y=.77;
  const fried=[std(0xdb962f),std(0xaa6323),std(0xe4ae53)];
  for(let i=0;i<7;i++){
    const cake=component(scene,new THREE.DodecahedronGeometry(.045,0),fried[i%3],
      -.13+(rnd()-.5)*.14,tableY+.028+i*.004,.62+(rnd()-.5)*.099);
    cake.scale.set(1,.49,.76);cake.rotation.y=rnd()*TAU;
  }
  const tissues=new THREE.Group();
  scene.add(tissues); tissues.position.set(.30,tableY,.69); tissues.rotation.y=.25;
  box(tissues,std(0x46948e),.161,.061,.106,0,.031,0);
  box(tissues,std(0xd3e9d6),.161,.008,.106,0,.056,0);
  box(tissues,unlit(0x264943),.107,.002,.018,0,.061,0);
  const paper=std(0xf1e8d8,.94,{side:THREE.DoubleSide});
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    -.047,.061,0, .047,.061,0, -.04,.106,-.008, .020,.125,-.030, .054,.111,-.042,
    -.044,.129,-.048, .006,.152,-.065, .045,.132,-.070
  ],3));
  shape.setIndex([0,1,2,1,3,2,1,4,3,2,3,5,3,6,5,3,4,6,4,7,6]);shape.computeVertexNormals();
  component(tissues,shape,paper,0,0,0);
}

function canopy(scene) {
  const timber=std(0x61402d);
  const fabric=[0x372f27,0x54432e,0x483a29].map(color=>std(color,.95,{side:THREE.DoubleSide}));
  const trim=std(0x75513b);
  const metal=std(0x312820,.34,{metalness:.28});
  for(const x of [-1.33,1.33]){
    for(const z of [-.79,1.16]){
      box(scene,timber,.047,2.18,.049,x,1.09,z);
      box(scene,metal,.059,.038,.061,x,.018,z);
    }
    box(scene,timber,.065,.060,2.03,x,2.151,.19);
  }
  for(const z of [-.79,.18,1.16]) box(scene,timber,2.68,.049,.049,0,2.154,z);
  const n=36;
  const roofY=(x,z)=>2.183+.136*(1-Math.abs(x)/1.4)+.012*Math.cos(x*20)-.019*Math.sin((z+.82)*1.58)**2;
  const verts=[],faces=[];
  for(let row=0;row<=14;row++){
    const z=-.87+2.14*row/14;
    for(let i=0;i<=n;i++){
      const x=(i/n-.5)*2.81;
      verts.push(x,roofY(x,z),z);
      if(row&&i){
        const idx=row*(n+1)+i;
        faces.push(idx-n-2,idx-n-1,idx,idx-n-2,idx,idx-1);
      }
    }
  }
  const roof=new THREE.BufferGeometry();
  roof.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  roof.setIndex(faces);roof.computeVertexNormals();
  for(let i=0;i<14;i++) roof.addGroup(i*n*6,n*6,(i===1||i===11)?1:i%3===0?2:0);
  component(scene,roof,fabric,0,0,0);
  const skirt=[],skirtFaces=[];
  for(let i=0;i<=n;i++){
    const x=(i/n-.5)*2.81,y=roofY(x,1.26);
    skirt.push(x,y,1.269,x,y-.088-.012*Math.cos(i*.58),1.271);
    if(i) skirtFaces.push(i*2-2,i*2-1,i*2,i*2,i*2-1,i*2+1);
  }
  const valance=new THREE.BufferGeometry();
  valance.setAttribute('position',new THREE.Float32BufferAttribute(skirt,3));
  valance.setIndex(skirtFaces);valance.computeVertexNormals();
  component(scene,valance,std(0x6b4731,.91,{side:THREE.DoubleSide}),0,0,0);

  for (const [i,x] of [-.47,.42].entries()){
    const z=i?.23:.38, y=1.977-(i?.035:0);
    tube(scene,unlit(0x2b231f),.004,.004,2.218-y,x,(2.218+y)/2,z,8);
    tube(scene,metal,.018,.023,.024,x,y+.012,z,12);
    tube(scene,trim,.023,.031,.015,x,y-.002,z,12);
    orb(scene,unlit(0xffe5bd),.023,x,y-.031,z,[.84,1.28,.84]);
    const point=new THREE.PointLight(0xffba76,2.45,3.6,2);
    point.position.set(x,y-.046,z);
    scene.add(point);
    const halo=glow(0xffc066,.34);
    halo.position.copy(point.position);halo.scale.setScalar(.147);scene.add(halo);
  }
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#122527';ctx.fillRect(0,0,768,256);
  ctx.strokeStyle='#987450';ctx.lineWidth=11;ctx.strokeRect(7,7,754,242);
  ctx.strokeStyle='#504c35';ctx.lineWidth=2;ctx.strokeRect(28,29,712,197);
  ctx.fillStyle='#f0e0c4';ctx.font='900 65px Georgia, serif';ctx.textAlign='center';ctx.fillText('WARKOP MALAM',384,121);
  ctx.fillStyle='#f3b771';ctx.font='bold 23px sans-serif';ctx.fillText('KOPI  •  TEH  •  GORENGAN',384,181);
  const sign=new THREE.CanvasTexture(canvas);sign.colorSpace=THREE.SRGBColorSpace;
  component(scene,new THREE.PlaneGeometry(.71,.237),unlit(0xffffff,{map:sign}),.009,1.87,-.84);
}

function sachetRack(scene){
  const rack=new THREE.Group();
  rack.position.set(1.09,1.925,-.65);rack.rotation.y=-.29;
  scene.add(rack);
  const stick=std(0x8f6951,.49), string=std(0xba9a6b);
  box(rack,stick,.381,.026,.037,0,0,0);
  for(const x of [-.16,.16]) tube(rack,string,.0025,.0025,.236,x,.115,0,6);
  const brands=[
    ['KOPI','SUSU','#aa4935','#482319'],
    ['TEH','MANIS','#c28830','#594523'],
    ['KOPI','HITAM','#565964','#282d34'],
    ['SUSU','COKELAT','#456d57','#243b33']
  ];
  brands.forEach(([name,kind,light,dark],column)=>{
    const canvas=document.createElement('canvas');canvas.width=72;canvas.height=100;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=dark;ctx.fillRect(0,0,72,100);
    ctx.fillStyle=light;ctx.fillRect(4,8,64,84);
    ctx.fillStyle='#f4d7aa';ctx.fillRect(10,15,52,52);
    ctx.fillStyle=dark;ctx.textAlign='center';ctx.font='900 15px sans-serif';ctx.fillText(name,36,37);
    ctx.font='900 9px sans-serif';ctx.fillText(kind,36,51);
    ctx.fillStyle='#f2d7b1';ctx.fillRect(10,74,52,4);
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
    const mat=std(0xffffff,.77,{map:tex,side:THREE.DoubleSide});
    const x=(column-1.5)*.088;
    box(rack,string,.008,.378,.006,x,-.191,-.003);
    for(let row=0;row<4;row++){
      const packet=component(rack,new THREE.PlaneGeometry(.071,.098),mat,x,-.082-row*.101,.007);
      packet.rotation.z=(row%2?.05:-.028)+(column-1.5)*.027;
      packet.rotation.y=(column-1.5)*.082;
    }
  });
}

let haloTexture;
function glow(color,opacity=.68){
  if(!haloTexture){
    const sample=document.createElement('canvas');sample.width=sample.height=64;
    const ctx=sample.getContext('2d'), g=ctx.createRadialGradient(32,32,1,32,32,31);
    [[0,1],[.19,.76],[.39,.29],[.68,.082],[1,0]].forEach(([f,a])=>g.addColorStop(f,'rgba(255,255,255,'+a+')'));
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    haloTexture=new THREE.CanvasTexture(sample);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({map:haloTexture,color,transparent:true,opacity,depthWrite:false,
    blending:THREE.AdditiveBlending}));
}

function floor(scene){
  box(scene,std(0x151a1e,.85),42,.12,36,0,-.065,-5);
  const tiles=[0x383537,0x343334,0x303032,0x393637].map(color=>std(color,.86));
  for(let a=-4;a<=4;a++){
    for(let b=-4;b<=6;b++){
      const color=tiles[Math.floor(rnd()*tiles.length)];
      const x=(a+(b%2)*.5)*.46;
      box(scene,color,.456,.015,.285,x,-.01,b*.29);
    }
  }
}

function street(scene){
  box(scene,std(0x101a25,.54),36,.017,2.00,0,.006,-3.06);
  box(scene,std(0x30373a,.82),36,.050,.095,0,.020,-4.07);
  box(scene,std(0x202b34,.84),36,.041,.66,0,.019,-4.42);
  const markings=unlit(0x42413a);
  for(let x=-16;x<=16;x+=.9) box(scene,markings,.39,.002,.017,x,.016,-3.07);
  box(scene,markings,36,.002,.012,0,.016,-3.985);
}

function city(scene) {
  const lights=[];
  const walls=[0x0d1929,0x132335,0x192537,0x111c26].map(color=>unlit(color));
  for(let layer=0;layer<2;layer++){
    let x=-18;
    while(x<18){
      const width=.6+rnd()*1.55, height=1.8+rnd()*4.8+(layer?1.1:0), z=-5.55-layer*5-rnd()*.78;
      box(scene,walls[Math.floor(rnd()*walls.length)],
        width,height,.6,x,height/2,z);
      const cols=Math.floor(width/.16);
      for(let y=.32;y<height-.19;y+=.235) for(let i=0;i<cols;i++){
        if(rnd()<.35) lights.push([x+(i-(cols-1)/2)*.151,y,z+.307,rnd()]);
      }
      if(rnd()<.6) lights.push([x,height+.026,z+.29,-1]);
      x+=width+.22+rnd()*.12;
    }
  }
  const windows=new THREE.InstancedMesh(new THREE.PlaneGeometry(.067,.057),unlit(0xffffff),lights.length);
  const t=new THREE.Object3D();
  for(const [i,[x,y,z,temp]] of lights.entries()){
    t.position.set(x,y,z);
    t.scale.set(temp<0?.55:1,temp<0?.55:1,1);t.updateMatrix();
    windows.setMatrixAt(i,t.matrix);
    windows.setColorAt(i,new THREE.Color(temp<0?0x7b2424:temp<.47?0x466881:temp<.81?0x79a2b6:0xbf9b61));
  }
  scene.add(windows);
  for(let i=0;i<32;i++){
    const b=glow([0xffa843,0x93cbff,0xe9492d,0xffecaa][i%4],.28+rnd()*.45);
    b.position.set((rnd()-.5)*14,.44+rnd()*1.38,-2.8-rnd()*3.1); b.scale.setScalar(.09+rnd()*.24);scene.add(b);
  }
  for(const [x,z] of [[-2.45,-3.1],[2.66,-3.5],[-5.18,-3.6]]){
    tube(scene,unlit(0x243140),.018,.018,1.95,x,.97,z,8);
    box(scene,unlit(0x263648),.27,.024,.029,x+.113,1.95,z);
    orb(scene,unlit(0xffc281),.029,x+.25,1.929,z,[1.5,.5,1]);
    const b=glow(0xffa54d);b.position.set(x+.25,1.93,z+.01);b.scale.setScalar(.34);scene.add(b);
  }
}

function streetLife(scene,walking=false){
  if(!walking){
    const streetSet=new THREE.Group();
    street(streetSet);
    scene.add(streetSet);
    batchRigidMeshes(streetSet);
  }

  const tire=unlit(0x10151b);
  const rim=unlit(0x2d3640);
  const glass=unlit(0x1a2735,{side:THREE.DoubleSide});
  const trim=unlit(0x232e3a);
  const headlight=unlit(0xffdcaa);
  const taillight=unlit(0xe35342);

  function wheel(root,x,z,r,width){
    const rubber=tube(root,tire,r,r,width,x,r+.017,z,13);
    rubber.rotation.x=Math.PI/2;
    const hub=tube(root,rim,r*.57,r*.57,width+.003,x,r+.017,z,10);
    hub.rotation.x=Math.PI/2;
  }

  function lamp(root,front,x,y,z){
    box(root,front?headlight:taillight,.030,.040,.081,x,y,z);
    const halo=glow(front?0xffd7a0:0xf75040,front?.61:.57);
    halo.position.set(x,y,z+.012);
    halo.scale.setScalar(front?.25:.18);
    root.add(halo);
  }

  function reflection(root,front,x,size){
    const mat=unlit(front?0xe7c194:0xdc5144,{
      map:haloTexture,transparent:true,opacity:front?.21:.19,
      depthWrite:false,blending:THREE.AdditiveBlending,
    });
    const pool=component(root,new THREE.PlaneGeometry(size,front?.44:.31),mat,x,.019,0);
    pool.rotation.x=-Math.PI/2;
  }

  function car(color,variant){
    const root=new THREE.Group();
    const paint=unlit(color);
    const side=unlit(new THREE.Color(color).multiplyScalar(1.23));
    const profile=new THREE.Shape();
    profile.moveTo(-.68,.115);
    profile.lineTo(-.70,.325);
    profile.lineTo(-.44,.371);
    profile.lineTo(-.30,.531+variant*.023);
    profile.quadraticCurveTo(-.13,.563+variant*.023,.18,.540+variant*.023);
    profile.lineTo(.40,.385);
    profile.lineTo(.62,.344);
    profile.quadraticCurveTo(.72,.306,.70,.171);
    profile.lineTo(.63,.115);
    profile.closePath();
    const shell=new THREE.ExtrudeGeometry(profile,{depth:.445,bevelEnabled:true,bevelThickness:.021,
      bevelSize:.019,bevelSegments:1,curveSegments:4});
    component(root,shell,paint,0,0,-.2225);
    box(root,side,1.25,.025,.486,-.009,.304,0);
    box(root,trim,.070,.063,.47,.67,.159,0);
    box(root,trim,.064,.060,.46,-.665,.147,0);
    const windows=new THREE.Shape();
    windows.moveTo(-.39,.391);
    windows.lineTo(-.254,.501+variant*.023);
    windows.quadraticCurveTo(-.109,.527+variant*.023,.157,.509+variant*.023);
    windows.lineTo(.328,.392);
    windows.closePath();
    const windowGeo=new THREE.ShapeGeometry(windows,4);
    for(const direction of [-1,1]){
      component(root,windowGeo,glass,0,0,direction*.244);
      box(root,paint,.043,.136,.008,.01,.451,direction*.248);
      box(root,trim,.072,.036,.077,.336,.385,direction*.268);
      for(const axle of [-.432,.428]) wheel(root,axle,direction*.245,.115,.063);
      lamp(root,true,.704,.299,direction*.167);
      lamp(root,false,-.699,.289,direction*.166);
    }
    reflection(root,true,1.01,1.42);
    reflection(root,false,-.81,.70);
    batchRigidMeshes(root);
    return root;
  }

  function linkage(root,material,from,to,radius){
    const start=new THREE.Vector3(...from);
    const end=new THREE.Vector3(...to);
    const delta=end.clone().sub(start);
    const center=start.addScaledVector(delta,.5);
    const link=tube(root,material,radius,radius,delta.length(),center.x,center.y,center.z,6);
    link.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  }

  function scooter(color){
    const root=new THREE.Group();
    const paint=unlit(color);
    const rider=unlit(0x263442);
    const visor=unlit(0x2e414f);
    wheel(root,-.292,0,.108,.087);
    wheel(root,.285,0,.108,.061);
    orb(root,paint,1,-.19,.246,0,[.217,.125,.104]);
    box(root,trim,.33,.050,.183,-.129,.188,0);
    box(root,tire,.263,.047,.160,-.158,.357,0);
    linkage(root,trim,[.285,.133,0],[.195,.358,0],.031);
    linkage(root,trim,[.195,.357,0],[.128,.431,0],.029);
    box(root,rim,.026,.026,.250,.127,.425,0);
    orb(root,rider,1,-.123,.466,0,[.095,.159,.084]).rotation.z=-.27;
    orb(root,rider,.083,-.068,.660,0,[1.06,1,.88]);
    orb(root,visor,.055,-.018,.656,0,[.7,.57,1.09]);
    for(const z of [-.065,.065]){
      linkage(root,rider,[-.15,.515,z],[.015,.465,z],.024);
      linkage(root,rider,[.015,.465,z],[.126,.426,z*1.48],.022);
      linkage(root,rider,[-.175,.380,z],[.029,.302,z],.033);
      linkage(root,rider,[.029,.302,z],[-.020,.195,z],.025);
    }
    lamp(root,true,.205,.402,0);
    lamp(root,false,-.398,.287,0);
    reflection(root,true,.57,.96);
    reflection(root,false,-.57,.49);
    batchRigidMeshes(root);
    return root;
  }

  const vehicles=[
    {root:scooter(0x313d49), phase:-1.95, lane:-2.52, speed:1.88},
    {root:car(0x354554,0), phase:3.95, lane:-2.52, speed:1.88},
    {root:scooter(0x423637), phase:8.70, lane:-2.52, speed:1.88},
    {root:car(0x424343,1), phase:1.72, lane:-3.57, speed:-1.64},
    {root:scooter(0x32484b), phase:-3.95, lane:-3.57, speed:-1.64},
    {root:car(0x3f3b49,0), phase:-8.76, lane:-3.57, speed:-1.64},
  ];
  for(const {root,lane,speed} of vehicles){
    if(walking){
      root.position.x=speed>0?-2.19:-3.59;
      root.position.y=-.105;
      root.rotation.y=speed>0?-Math.PI/2:Math.PI/2;
    }else{
      root.position.z=lane;
      root.rotation.y=speed<0?Math.PI:0;
    }
    scene.add(root);
  }

  if(walking) return function animateTraffic(time,distance){
    for(const [index,{root,phase,speed}] of vehicles.entries()){
      const relative=distance===undefined?time*(speed*2.07-WALK_PACE):time*speed*2.07-distance;
      const passage=phase*2.29+index*.73+relative;
      root.position.z=wrapBetween(passage,-30,16);
      root.visible=root.position.z<7&&root.position.z>-26;
    }
  };

  function walker(color){
    const root=new THREE.Group();
    const trousers=unlit(0x1c2631);
    const coat=unlit(color);
    const head=unlit(0x3c3e45);
    orb(root,coat,1,0,.75,0,[.095,.235,.112]).rotation.z=-.074;
    orb(root,head,.090,.030,1.035,0,[.90,1,.82]);
    box(root,trousers,.115,.13,.173,-.009,.537,0);
    const legs=[],arms=[];
    for(const z of [-.059,.059]){
      const leg=new THREE.Group();
      leg.position.set(0,.54,z);
      root.add(leg);legs.push(leg);
      tube(leg,trousers,.044,.030,.495,0,-.247,0,7);
      orb(leg,trousers,1,.029,-.503,0,[.073,.028,.035]);
      const arm=new THREE.Group();
      arm.position.set(0,.880,z*1.88);
      root.add(arm);arms.push(arm);
      tube(arm,coat,.035,.023,.330,0,-.163,0,7);
      orb(arm,head,.026,0,-.327,0);
    }
    return {root,legs,arms};
  }

  const pedestrians=[
    {...walker(0x3a414c), phase:-2.15, lane:-4.28, speed:.52, scale:1.06},
    {...walker(0x444042), phase:1.36, lane:-4.46, speed:-.44, scale:.91},
    {...walker(0x363e4f), phase:5.50, lane:-4.36, speed:.64, scale:1.03},
    {...walker(0x435153), phase:-6.25, lane:-4.54, speed:-.58, scale:.97},
  ];
  for(const {root,lane,speed,scale} of pedestrians){
    root.position.z=lane;
    root.rotation.y=speed<0?Math.PI:0;
    root.scale.setScalar(scale);
    scene.add(root);
  }

  const wrap=x=>((x+9)%18+18)%18-9;
  return function animateStreet(time){
    for(const {root,phase,speed} of vehicles){
      root.position.x=wrap(phase+time*speed);
      root.visible=Math.abs(root.position.x)<6;
    }
    for(const {root,legs,arms,phase,speed} of pedestrians){
      const stride=Math.sin(time*Math.abs(speed)*TAU/.68+phase);
      root.position.x=wrap(phase+time*speed);
      root.position.y=.048+.017*Math.abs(stride);
      root.visible=Math.abs(root.position.x)<6;
      legs[0].rotation.z=.39*stride;
      legs[1].rotation.z=-.39*stride;
      arms[0].rotation.z=-.32*stride;
      arms[1].rotation.z=.32*stride;
    }
  };
}

function key(scene,color,intensity,position){
  const light=new THREE.DirectionalLight(color,intensity);
  light.position.set(...position);
  scene.add(light);
  return light;
}

function batchRigidMeshes(root) {
  root.updateWorldMatrix(true,true);
  const batches=new Map();
  root.traverse(mesh=>{
    if(!mesh.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.morphTargetDictionary||Array.isArray(mesh.material)||mesh.material.transparent) return;
    const key=[mesh.material.uuid,Number(mesh.castShadow),Number(mesh.receiveShadow),
      Boolean(mesh.geometry.index),Object.keys(mesh.geometry.attributes).sort().join('/')].join(':');
    if(!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(mesh);
  });
  const inverse=root.matrixWorld.clone().invert();
  for(const meshes of batches.values()){
    if(meshes.length<2) continue;
    const copies=meshes.map(mesh=>mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)));
    const merged=mergeGeometries(copies);
    copies.forEach(geometry=>geometry.dispose());
    if(!merged) continue;
    const batch=new THREE.Mesh(merged,meshes[0].material);
    batch.castShadow=meshes[0].castShadow;batch.receiveShadow=meshes[0].receiveShadow;
    root.add(batch);meshes.forEach(mesh=>mesh.removeFromParent());
  }
}

function backdropLayer(scene, cityscape){
  const width=11.8,height=6.8;
  const backdrop=component(scene,new THREE.PlaneGeometry(width,height),unlit(0xffffff,{
    toneMapped:false,fog:false
  }),0,2.48,-4.98);
  backdrop.visible=false;
  let request=0;
  return async function setBackdrop(file){
    const revision=++request;
    if(!file){
      backdrop.material.map?.dispose();
      backdrop.material.map=null;
      backdrop.material.needsUpdate=true;
      backdrop.visible=false;
      cityscape.visible=true;
      return;
    }
    const url=URL.createObjectURL(file);
    try {
      const image=new Image();
      image.src=url;
      await image.decode();
      if(revision!==request) return;
      const canvas=document.createElement('canvas');
      canvas.width=1600;canvas.height=Math.round(canvas.width*height/width);
      const scale=Math.max(canvas.width/image.naturalWidth,canvas.height/image.naturalHeight);
      const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
      const context=canvas.getContext('2d',{alpha:false});
      context.drawImage(image,(canvas.width-iw)*.5,(canvas.height-ih)*.45,iw,ih);
      const texture=new THREE.CanvasTexture(canvas);
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.anisotropy=2;
      backdrop.material.map?.dispose();
      backdrop.material.map=texture;
      backdrop.material.needsUpdate=true;
      backdrop.visible=true;
      cityscape.visible=false;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
}

const wrapBetween=(value,min,max)=>min+((value-min)%(max-min)+max-min)%(max-min);

function sidewalkTexture(seed) {
  const noise=random(seed);
  const canvas=document.createElement('canvas');
  canvas.width=576;canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#363b41';ctx.fillRect(0,0,576,512);
  const shades=['#656870','#646c74','#5b646a','#626371','#666a73','#5e6971','#73747a'];
  for(let row=0;row<8;row++){
    for(let col=-1;col<6;col++){
      const x=col*96+(row%2)*48,y=row*64;
      ctx.fillStyle=shades[Math.floor(noise()*shades.length)];
      ctx.fillRect(x+2,y+2,93,61);
      ctx.fillStyle='rgba(188,206,218,.11)';ctx.fillRect(x+3,y+3,91,2);ctx.fillRect(x+3,y+4,2,57);
    }
  }
  for(let i=0;i<7800;i++){
    ctx.fillStyle=i%4?'rgba(26,39,51,.07)':'rgba(193,210,230,.10)';
    ctx.fillRect(noise()*576,noise()*512,noise()*3.4+1,noise()*2+1);
  }
  for(let i=0;i<520;i++){
    const x=noise()*576,y=noise()*512,size=.5+noise()*2.7;
    ctx.fillStyle=i%5?'rgba(34,42,48,.13)':'rgba(188,192,185,.13)';
    ctx.fillRect(x,y,size,size*.55);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=8;
  return texture;
}

function asphaltTexture() {
  const noise=random(6021);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  const aggregate=ctx.createImageData(256,256);
  for(let i=0;i<aggregate.data.length;i+=4){
    const stone=noise();
    const grain=stone>.95?181+noise()*55:121+noise()*48;
    aggregate.data.set([grain,grain,grain,255],i);
  }
  ctx.putImageData(aggregate,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}

function tactileTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=192;canvas.height=144;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#78582a';ctx.fillRect(0,0,192,144);
  ctx.fillStyle='#9e7940';ctx.fillRect(2,2,188,139);
  for(let i=0;i<5;i++){
    const x=13+i*36;
    const ridge=ctx.createLinearGradient(x,0,x+20,0);
    ridge.addColorStop(0,'#805728');ridge.addColorStop(.23,'#ad8243');ridge.addColorStop(.45,'#c69a56');
    ridge.addColorStop(.69,'#b58d49');ridge.addColorStop(1,'#6b4d28');
    ctx.fillStyle=ridge;
    ctx.beginPath();ctx.roundRect(x,9,18,124,8);ctx.fill();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=8;
  return texture;
}

function flatSurface(root,material,width,length,x,y,z){
  const surface=component(root,new THREE.PlaneGeometry(width,length),material,x,y,z);
  surface.rotation.x=-Math.PI/2;
  surface.receiveShadow=true;
  return surface;
}

function sudirmanGround(scene,reflection){
  const paving=sidewalkTexture(931);
  const tactile=tactileTexture();
  const asphalt=asphaltTexture();
  paving.repeat.set(4.28/2.76,84/2.15);
  tactile.repeat.set(1,84/.345);
  asphalt.repeat.set(3.82/1.4,84/1.4);
  const concreteRelief=reliefFor(paving), roadRelief=reliefFor(asphalt);
  flatSurface(scene,std(0xffffff,.81,{map:paving,bumpMap:concreteRelief,bumpScale:.016}),4.28,84,1.02,0,-10);
  flatSurface(scene,std(0xe9ca86,.73,{map:tactile}),.275,84,-.79,.004,-10);
  flatSurface(scene,std(0x303c49,.48,{
    map:asphalt,bumpMap:roadRelief,bumpScale:.010,envMap:reflection,envMapIntensity:.27,
  }),3.82,84,-3.0,-.101,-10);
  const curb=std(0x73757b,.78);
  const gutter=std(0x232830,.73);
  box(scene,curb,.133,.11,84,-1.155,-.057,-10);
  box(scene,gutter,.12,.017,84,-1.29,-.102,-10);
  box(scene,curb,.095,.11,84,-4.86,-.055,-10);
  flatSurface(scene,std(0x262d37,.84),3.68,84,-6.74,-.004,-10);

  const markings=unlit(0xb5ad92,{fog:true});
  box(scene,markings,.021,.002,84,-1.42,-.099,-10);
  box(scene,markings,.021,.002,84,-4.72,-.098,-10);

  const length=36;
  const dashed=new THREE.InstancedMesh(new THREE.BoxGeometry(.045,.002,1.22),markings,18);
  dashed.frustumCulled=false;
  scene.add(dashed);
  const matrix=new THREE.Matrix4();
  return function scrollGround(distance){
    concreteRelief.offset.y=paving.offset.y=-distance/2.15;
    roadRelief.offset.y=asphalt.offset.y=-distance/1.4;
    tactile.offset.y=-distance/.345;
    for(let i=0;i<dashed.count;i++){
      matrix.makeTranslation(-2.87,-.097,wrapBetween(i*2-distance,-26,-26+length));
      dashed.setMatrixAt(i,matrix);
    }
    dashed.instanceMatrix.needsUpdate=true;
  };
}

function sudirmanStreetProps(scene,market){
  const black=std(0x22262b,.76);
  const amber=std(0xce9c40,.60);
  const pole=std(0x3c4c4b,.60,{metalness:.22});
  const concrete=std(0x5b6867,.83);
  const concreteEdge=std(0x78847f,.79);
  const soil=std(0x382d2c,.94);
  const bark=std(0x4d3c32,.89);
  const leaf=[0x24472f,0x34512e,0x3b5d38,0x2c4c47].map(color=>std(color,.92,{flatShading:true}));
  const light=unlit(0xffe1ac);
  const warmSpill=unlit(0xe4a463,{map:haloTexture,transparent:true,depthWrite:false,
    opacity:.34,blending:THREE.AdditiveBlending});
  const tiles=[];
  const bulbGeometry=new THREE.SphereGeometry(.03,14,8);
  const crownGeometry=new THREE.IcosahedronGeometry(1,1);

  function bollard(root,z){
    tube(root,black,.065,.072,.043,-1.048,.021,z,14);
    tube(root,amber,.044,.050,.103,-1.048,.091,z,14);
    tube(root,black,.043,.044,.086,-1.048,.185,z,14);
    tube(root,amber,.042,.043,.092,-1.048,.274,z,14);
    tube(root,black,.041,.042,.085,-1.048,.362,z,14);
    tube(root,amber,.038,.041,.066,-1.048,.437,z,14);
    orb(root,amber,.038,-1.048,.470,z,[1,.36,1]);
  }

  function tree(root,x,z,seed){
    const noise=random(seed);
    tube(root,concrete,.262,.202,.35,x,.175,z,14);
    tube(root,concreteEdge,.271,.266,.036,x,.343,z,14);
    tube(root,soil,.249,.241,.012,x,.36,z,14);
    const trunk=tube(root,bark,.045,.063,1.26,x,.99,z,9);
    trunk.rotation.z=.086;
    for(let i=0;i<7;i++){
      const a=i*TAU/7+noise()*.42, radius=i===0?.025:.31;
      const tuft=component(root,crownGeometry,leaf[i%leaf.length],x+Math.cos(a)*radius,
        1.91+noise()*.52,z+Math.sin(a)*radius);
      tuft.scale.set(.31+noise()*.22,.34+noise()*.16,.35+noise()*.16);
      tuft.rotation.set(noise()*.33,noise()*TAU,noise()*.28);
    }
  }

  function lamp(root,z){
    const x=-1.02;
    tube(root,pole,.023,.031,2.65,x,1.325,z,10);
    tube(root,black,.044,.049,.15,x,.075,z,10);
    const arm=box(root,pole,.410,.041,.039,x+.16,2.647,z);
    arm.rotation.z=.045;
    box(root,black,.225,.060,.131,x+.423,2.638,z);
    component(root,bulbGeometry,light,x+.425,2.604,z);
    const shade=glow(0xffca79,.39);
    shade.position.set(x+.425,2.59,z);shade.scale.setScalar(.35);root.add(shade);
    const spill=flatSurface(root,warmSpill,2.25,2.93,x+.52,.007,z-.10);
    spill.receiveShadow=false;
  }

  for(let segment=0;segment<6;segment++){
    const module=new THREE.Group();
    for(const z of [-2.5,-.88,.74,2.36]) bollard(module,z);
    lamp(module,-1.45);
    if(!market){
      tree(module,1.49,2.0,720+segment%3);
      if(segment%2===0) tree(module,2.53,-1.97,531+segment%3);
    }
    scene.add(module);
    batchRigidMeshes(module);
    tiles.push(module);
  }

  const signCanvas=document.createElement('canvas');
  signCanvas.width=640;signCanvas.height=192;
  const ctx=signCanvas.getContext('2d');
  ctx.fillStyle='#1b4e60';ctx.fillRect(0,0,640,192);
  ctx.strokeStyle='#8cbfb9';ctx.lineWidth=7;ctx.strokeRect(8,8,624,176);
  ctx.fillStyle='#e3ebe8';ctx.font='800 64px sans-serif';ctx.textAlign='center';
  ctx.fillText('JL. JEND. SUDIRMAN',320,76,570);
  ctx.font='700 35px sans-serif';ctx.fillStyle='#b9d9d0';ctx.fillText('TROTOAR  •  DUKUH ATAS',320,140,530);
  const signMap=new THREE.CanvasTexture(signCanvas);
  signMap.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Group();
  tube(sign,pole,.026,.029,2.55,0,1.275,0,10);
  const board=component(sign,new THREE.PlaneGeometry(.85,.255),unlit(0xffffff,{map:signMap}),-.23,2.415,.035);
  board.rotation.y=-.27;
  scene.add(sign);

  return function scrollProps(distance){
    for(const [i,module] of tiles.entries()){
      module.position.z=wrapBetween(i*6.6-distance,-29.15,10.45);
    }
    sign.position.x=1.08;
    sign.position.z=wrapBetween(-3.2-distance,-33.9,12.3);
  };
}

function officeTexture(seed,palette) {
  const noise=random(seed);
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=384;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=palette[0];ctx.fillRect(0,0,256,384);
  for(let row=0;row<16;row++){
    for(let col=0;col<8;col++){
      const x=col*32+3,y=row*24+4;
      const chance=noise();
      ctx.fillStyle=chance<.25?palette[2]:chance<.39?palette[3]:chance<.53?palette[1]:palette[0];
      ctx.fillRect(x,y,26,17);
      if(chance<.39){
        ctx.fillStyle='rgba(233,239,241,.19)';ctx.fillRect(x,y,26,2);
        ctx.fillStyle='rgba(14,27,40,.42)';ctx.fillRect(x+11,y+1,2,16);
      }
    }
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=2;
  return texture;
}

function sudirmanOffices(scene) {
  const palettes=[
    ['#182737','#294650','#557a83','#957b55'],
    ['#182839','#243952','#7c8e91','#708888'],
    ['#202a3a','#334556','#6c7c89','#957e6d'],
  ];
  const glass=palettes.map((palette,i)=>unlit(0xffffff,{map:officeTexture(701+i*315,palette)}));
  const base=unlit(0x253542);
  const trim=unlit(0x415759);
  const plaza=unlit(0x232e38);
  const cyan=unlit(0x487a78);
  const warning=unlit(0xc75e54);
  const groups=[];
  const noise=random(3185);
  const length=42;

  function tower(section,x,z,w,h,d,style){
    const curtain=glass[style];
    box(section,curtain,w,h,d,x,h*.5,z);
    box(section,base,w+.12,.27,d+.12,x,h-.04,z);
    box(section,trim,w+.055,.051,d+.055,x,h*.59,z);
    box(section,base,w+.47,.93,d+.20,x,.465,z);
    if(style!==2){
      box(section,cyan,w+.36,.045,.035,x,.982,z+d*.5+.086);
      box(section,cyan,.035,.045,d+.16,x+Math.sign(x)*(.5*w+.18),.982,z);
      box(section,trim,.58,.32,.48,x+.17,h+.143,z+.15);
    }
    if(style===1) orb(section,warning,.03,x+.19,h+.351,z+.17);
  }

  for(let i=0;i<6;i++){
    const section=new THREE.Group();
    tower(section,4.23+(i%3)*.28,-.20,2.28,4.8+noise()*4.7,4.4,i%3);
    tower(section,-6.82-(i%3)*.32,.90,2.4,5.05+noise()*4.8,4.8,(i+1)%3);
    box(section,plaza,2.1,.12,6.85,3.63,.015,0);
    box(section,plaza,2.5,.12,6.92,-6.31,.010,0);
    scene.add(section);batchRigidMeshes(section);
    groups.push(section);
  }
  const skyline=new THREE.Group();
  for(let i=0;i<13;i++){
    const x=-13+i*2.16+noise()*.29;
    tower(skyline,x,-25.28-noise()*4.8,1.3+noise()*.74,5.1+noise()*7.3,
      1.9+noise()*1.4,i%3);
  }
  scene.add(skyline);batchRigidMeshes(skyline);
  return function scrollOffices(distance){
    for(const [i,section] of groups.entries()){
      section.position.z=wrapBetween(i*7.0-distance*.78-3.1,-33, -33+length);
    }
    skyline.position.x=-Math.sin(distance*.039)*.26;
    skyline.position.z=-distance*.07;
  };
}

function createSidewalk(reflection,market=false) {
  const root=new THREE.Group();
  const scrollGround=sudirmanGround(root,reflection);
  const traffic=streetLife(root,true);
  const scrollProps=sudirmanStreetProps(root,market);
  const scrollOffices=sudirmanOffices(root);
  function update(time,distance){
    const traveled=distance??time*WALK_PACE;
    scrollGround(traveled);
    scrollProps(traveled);
    scrollOffices(traveled);
    traffic(time,distance);
  }
  return {root,update};
}

const smooth=t=>{const u=clamp(t);return u*u*(3-2*u);};
const smoother=t=>t**3*(t*(6*t-15)+10);
const stopRamp=.4;
const stopSchedules=new WeakMap();

function nightWalkStops(shots){
  if(stopSchedules.has(shots)) return stopSchedules.get(shots);
  const stops=[];
  for(const shot of shots){
    if(!shot.walkStop) continue;
    const start=shot.start+shot.walkStop.at;
    const end=start+shot.walkStop.hold;
    const previous=stops.at(-1);
    if(previous&&start<=previous.end+2*stopRamp) previous.end=Math.max(previous.end,end);
    else stops.push({start,end});
  }
  stopSchedules.set(shots,stops);
  return stops;
}

export function sampleNightWalk(shots,time){
  let lost=0;
  let blend=1;
  const area=u=>u**3*(1-u*.5);
  for(const {start,end} of nightWalkStops(shots)){
    const brake=Math.min(stopRamp,start);
    if(time<start-brake) break;
    const u=brake>0?clamp((time-start+brake)/brake):1;
    const v=clamp((time-end)/stopRamp);
    // Integrate the eased speed so camera, ground and steps share one distance.
    lost+=brake*area(u)+clamp(time-start,0,end-start)+stopRamp*(v-area(v));
    blend=time<start?1-smooth(u):smooth(v);
  }
  return {time:Math.max(0,time-lost),blend};
}

const defaultPhoneMount=new THREE.Vector3(-.019,.138,.055);
const kosPhoneMount=new THREE.Vector3(.009,.138,.068);

function isBedPickup(sceneName,shot){
  return sceneName==='kos_bima'&&shot?.speaker==='bima'&&shot.bodyGesture==='bed_pickup_phone';
}

function attachPhone(actor){
  const phone=new THREE.Group();
  phone.name=actor.config.name+' Smartphone';
  phone.position.copy(defaultPhoneMount);
  const frame=std(0x252e3b,.31,{metalness:.29});
  const back=std(0x414956,.49);
  const rim=std(0x0e1720,.31);
  const shape=new THREE.Shape();
  const w=.136,h=.266,r=.018;
  shape.moveTo(-w/2+r,-h/2);
  shape.lineTo(w/2-r,-h/2);
  shape.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);
  shape.lineTo(w/2,h/2-r);
  shape.quadraticCurveTo(w/2,h/2,w/2-r,h/2);
  shape.lineTo(-w/2+r,h/2);
  shape.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);
  shape.lineTo(-w/2,-h/2+r);
  shape.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
  component(phone,new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:true,
    bevelThickness:.002,bevelSize:.002,bevelSegments:2,curveSegments:4}),frame,0,0,-.006);
  box(phone,back,.046,.052,.007,-.033,.087,-.010);
  for(const y of [.074,.101]) orb(phone,rim,.009,-.042,y,-.016,[1,1,.35]);
  box(phone,rim,.005,.039,.006,.069,.047,0);

  const canvas=document.createElement('canvas');
  canvas.width=96;canvas.height=192;
  const ctx=canvas.getContext('2d');
  const background=ctx.createLinearGradient(0,0,0,192);
  background.addColorStop(0,'#e9f9ff');background.addColorStop(.55,'#a7dbff');background.addColorStop(1,'#447fba');
  ctx.fillStyle=background;ctx.fillRect(0,0,96,192);
  ctx.fillStyle='#243a59';ctx.beginPath();ctx.roundRect(32,4,32,6,3);ctx.fill();
  ctx.fillStyle='#567ea7';ctx.fillRect(0,19,96,21);
  ctx.fillStyle='#f5fcff';ctx.fillRect(13,25,55,3);
  for(const [x,y,width] of [[10,51,68],[21,80,62],[10,110,65]]){
    ctx.fillStyle='#effaff';ctx.beginPath();ctx.roundRect(x,y,width,22,5);ctx.fill();
    ctx.fillStyle='#86a7c5';ctx.fillRect(x+7,y+9,width-21,3);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const screen=component(phone,new THREE.PlaneGeometry(.119,.240),unlit(0xffffff,{map,toneMapped:false}),0,0,.009);
  screen.name='Phone Display';
  const light=new THREE.PointLight(0x99cfff,.35,.75,2);
  light.name='Phone Screen Light';
  light.position.set(0,.027,.017);
  phone.add(light);
  actor.arms.R.hand.add(phone);
  return {phone,light};
}

function sampleArrival(shot,time){
  const entrance=shot?.entrance;
  if(!entrance) return null;
  const seat=cast[entrance.actor];
  const elapsed=time-shot.start-entrance.at+1e-7;
  const progress=clamp(elapsed/entrance.duration);
  const travel=1-(1-clamp(progress/.60))**1.35;
  const startX=1.87,startZ=-.105;
  const heading=Math.atan2(seat.x-startX,seat.z-startZ);
  const turnWeight=smooth((progress-.395)/.220);
  const remaining=1-travel;
  return {
    actor:entrance.actor,visible:elapsed>=0,
    x:seat.x+(startX-seat.x)*remaining,z:seat.z+(startZ-seat.z)*remaining,
    yaw:THREE.MathUtils.lerp(heading,seat.yaw,turnWeight),
    walkTime:travel*Math.hypot(seat.x-startX,seat.z-startZ)/WALK_PACE,
    walkWeight:1-smooth((progress-.45)/.17),turnWeight,
    sitProgress:smooth((progress-.60)/.40),
  };
}

function blendCamera(from,to,progress){
  const ease=smoother(progress);
  const blend=(a,b)=>a+(b-a)*ease;
  return {
    name:to.name,
    position:from.position.map((value,i)=>blend(value,to.position[i])),
    target:from.target.map((value,i)=>blend(value,to.target[i])),
    roll:blend(from.roll,to.roll),
    fov:blend(from.fov,to.fov),
    zoom:blend(from.zoom,to.zoom),
  };
}

function revealBeach(from,to,elapsed,duration){
  const retreatEnd=PANTAI_REVEAL_HOLD;
  const retreat={...from,position:from.position.map((n,i)=>n+[.14,.055,.32][i]),fov:from.fov+3.2};
  if(elapsed<=retreatEnd) return blendCamera(from,retreat,clamp(elapsed/retreatEnd));
  if(elapsed>=duration) return to;

  const progress=(elapsed-retreatEnd)/(duration-retreatEnd);
  const frame=blendCamera(retreat,to,progress);
  const orbit=smoother(progress);
  // Orbit along the open side of the round table, across from the umbrella.
  const centerX=beachTable.x+.30, centerZ=beachTable.z+.04;
  const x1=retreat.position[0]-centerX, z1=retreat.position[2]-centerZ;
  const x2=to.position[0]-centerX, z2=to.position[2]-centerZ;
  const start=Math.atan2(x1,z1), end=Math.atan2(x2,z2);
  const angle=THREE.MathUtils.lerp(start,end,orbit);
  const radius=THREE.MathUtils.lerp(Math.hypot(x1,z1),Math.hypot(x2,z2),orbit)-.12*Math.sin(Math.PI*orbit);
  frame.position[0]=centerX+Math.sin(angle)*radius;
  frame.position[2]=centerZ+Math.cos(angle)*radius;
  return frame;
}

export async function createStage() {
  rnd=random(541);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x0c1926);
  scene.fog=new THREE.FogExp2(0x14202c,.067);
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.04;
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const reflections=createSceneReflections(renderer);
  const surfaceGrain=createSurfaceGrain();
  const camera=new THREE.PerspectiveCamera(30,9/16,.15,65);
  const actors={};
  const modelRoots={};
  const nightWardrobes={};
  const fridayWardrobes={};
  const reflectiveCharacterMaterials=[];
  const updateFootContacts=[];
  const loader=new GLTFLoader();
  const sizes={arif:0x245986,damar:0x8c533f,bima:0x2d776e};
  const warkop=new THREE.Group();
  scene.add(warkop);
  const stageItems=new THREE.Group();
  floor(stageItems);
  stageItems.traverse(object=>{if(object.isMesh)object.receiveShadow=true;});
  warkop.add(stageItems);
  batchRigidMeshes(stageItems);

  const contact=contactTexture();
  const furniture=new THREE.Group();
  table(furniture);
  for(const [id,cfg] of Object.entries(cast)) plasticStool(furniture,cfg,sizes[id]);
  furniture.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  warkop.add(furniture);
  batchRigidMeshes(furniture);
  softContact(warkop,contact,0,.466,1.44,1.06,.73);
  for(const cfg of Object.values(cast)){
    softContact(warkop,contact,cfg.x,cfg.z,.46,.46,.68);
    for(const side of [-1,1]){
      const x=side*.117,z=.353;
      softContact(warkop,contact,cfg.x+x*Math.cos(cfg.yaw)+z*Math.sin(cfg.yaw),
        cfg.z+z*Math.cos(cfg.yaw)-x*Math.sin(cfg.yaw),.245,.282,.65);
    }
  }

  const cityscape=new THREE.Group();
  city(cityscape);
  warkop.add(cityscape);
  batchRigidMeshes(cityscape);
  const setBackdrop=backdropLayer(warkop,cityscape);
  const animateStreet=streetLife(warkop);
  const dressing=new THREE.Group();
  drinks(dressing,reflections.warkop);canopy(dressing);sachetRack(dressing);
  warkop.add(dressing);
  batchRigidMeshes(dressing);

  const sidewalk=createSidewalk(reflections.trotoar);
  sidewalk.root.visible=false;
  scene.add(sidewalk.root);
  const hemi=new THREE.HemisphereLight();
  scene.add(hemi);
  const warm=key(scene,0xffd5ad,2.0,[-2.1,3.15,3.2]);
  scene.add(warm.target);
  warm.castShadow=true;
  Object.assign(warm.shadow.camera,{left:-2.4,right:2.4,top:2.25,bottom:-2.25,near:.3,far:8.1});
  warm.shadow.camera.updateProjectionMatrix();
  warm.shadow.mapSize.set(768,768);
  warm.shadow.normalBias=.011;
  warm.shadow.bias=-.00015;
  warm.shadow.intensity=.77;
  const fill=key(scene,0xffead8,.53,[1.8,1.1,2.3]);
  const rimLight=key(scene,0x87bcff,1.55,[3,2.25,-3]);
  scene.add(fill.target,rimLight.target);
  const applySadSpotlight=createSadSpotlight(scene,warkop,cast.arif,{hemi,warm,fill,rimLight});

  const actorFiles=Object.entries(cast).map(async ([id,cfg])=>{
    const {scene:model}=await loader.loadAsync('./models/'+cfg.file);
    model.position.set(cfg.x,0,cfg.z);
    model.rotation.y=cfg.yaw;
    scene.add(model);
    modelRoots[id]=model;
    reflectiveCharacterMaterials.push(...applyCharacterLook(model,surfaceGrain));
    nightWardrobes[id]=createNightWardrobe(model,id);
    fridayWardrobes[id]=createFridayWardrobe(model,id);
    model.traverse(object=>{
      if(object.isSkinnedMesh){
        object.castShadow=true;object.receiveShadow=true;
        object.frustumCulled=false;
      }
    });
    const actor=prepareActor(model,cfg);
    actors[id]=actor;
    updateFootContacts.push(footContacts(sidewalk.root,actor,contact));
  });
  await Promise.all(actorFiles);
  const arifHead=actors.arif.joints.Head;
  const arifPitch=new THREE.Vector3(1,0,0).applyQuaternion(arifHead.inverseBasis);

  const angles={
    cam_arif:{p:[-.23,1.27,2.08],target:[-.638,1.192,.035],fov:36},
    cam_bima:{p:[.245,1.25,2.11],target:[.653,1.195,.066],fov:35},
    cam_damar:{p:[-.115,1.34,1.95],target:[.003,1.196,-.155],fov:34},
    cam_wide:{p:[.018,1.19,3.65],target:[.018,.795,-.12],fov:54.5},
  };
  const sadArifAngle={p:[-.43,1.49,2.24],target:[-.71,1.416,-.002],fov:41};
  const walletAngle={p:[-.43,1.49,2.33],target:[-.715,1.383,.025],fov:42};
  const bimaPhoneAngle={p:[.28,1.37,2.28],target:[.625,1.157,.048],fov:40};
  const entranceAngle={p:[.122,1.42,3.83],target:[.115,.935,-.082],fov:55};
  const walkingPositions={
    arif:{x:-.55,z:.09,yaw:.095},
    damar:{x:.005,z:-.24,yaw:.028},
    bima:{x:.56,z:-.055,yaw:-.10},
  };
  const sidewalkAngles={
    cam_arif:{p:[-.28,1.52,2.03],target:[-.55,1.377,.09],fov:37},
    cam_bima:{p:[.85,1.58,2.07],target:[.57,1.393,-.055],fov:35},
    cam_damar:{p:[.23,1.57,1.96],target:[.01,1.381,-.24],fov:35},
    cam_wide:{p:[.438,1.36,3.86],target:[-.084,.842,-.13],fov:49.5},
  };
  const nightSidewalkAngles={
    cam_arif:{p:[-.94,1.49,2.44],target:[-.47,1.31,.09],fov:42},
    cam_bima:{p:[.51,1.54,2.34],target:[.60,1.35,-.055],fov:39.5},
    cam_damar:{p:[-.17,1.57,2.28],target:[.055,1.34,-.24],fov:39},
    cam_wide:{p:[.54,1.55,4.68],target:[.12,1.02,-.27],fov:50.5},
  };
  const facepalmChatAngle={p:[-.91,1.45,2.92],target:[-.47,1.43,.09],fov:51};
  const terraceArif=minimarketSeating.arif;
  const terraceBima=minimarketSeating.bima;
  const terraceDamar=minimarketSeating.damar;
  const {x:terraceX,z:terraceZ}=minimarketTable;
  const minimarketAngles={
    cam_arif:{p:[terraceArif.x+.67,1.34,terraceArif.z+1.93],target:[terraceArif.x+.01,1.16,terraceArif.z+.025],fov:37},
    cam_bima:{p:[terraceBima.x-.61,1.31,terraceBima.z+1.90],target:[terraceBima.x-.008,1.173,terraceBima.z+.035],fov:36},
    cam_damar:{p:[terraceDamar.x-.09,1.34,terraceDamar.z+2.10],target:[terraceDamar.x+.007,1.175,terraceDamar.z+.045],fov:34},
    cam_wide:{p:[terraceX+.06,1.35,terraceZ+3.22],target:[terraceX,.77,terraceZ-.42],fov:50},
    cam_minimarket_wide:{p:[.06,3.46,11.6],target:[0,1.75,-.25],fov:85.5},
  };
  const lobbyAngles={
    cam_arif:{p:[-.44,1.49,2.38],target:[-.65,1.27,.18],fov:37.5},
    cam_bima:{p:[.82,1.53,2.25],target:[.66,1.34,.15],fov:37},
    cam_damar:{p:[.16,1.51,2.23],target:[0,1.34,-.04],fov:35.5},
    cam_wide:{p:[.69,1.64,4.18],target:[-.16,1.31,-.18],fov:60},
    cam_flashback_office:flashbackCamera,
  };
  const {arif:beachArif,bima:beachBima,damar:beachDamar}=beachCast;
  const beachAngles={
    cam_arif:{p:[beachArif.x-.25,1.40,beachArif.z-2.06],target:[beachArif.x+.02,1.19,beachArif.z],fov:37},
    cam_bima:{p:[beachBima.x+.25,1.35,beachBima.z-2.06],target:[beachBima.x,1.20,beachBima.z],fov:36},
    cam_damar:{p:[beachDamar.x+.08,1.39,beachDamar.z-2.34],target:[beachDamar.x,1.19,beachDamar.z],fov:34.5},
    cam_wide:{p:[2.05,1.72,-3.78],target:[-.15,1.02,.14],fov:52},
    cam_pantai_back:{p:[1.69,1.61,.96],target:[.55,1,-.58],fov:67},
  };
  const cameraPresets={warkop:angles,trotoar:sidewalkAngles,trotoar_malam:nightSidewalkAngles,minimarket:minimarketAngles,lobby_kantor:lobbyAngles,pantai:beachAngles};
  const actorPlacements={warkop:cast,trotoar:walkingPositions,trotoar_malam:walkingPositions,minimarket:minimarketSeating,lobby_kantor:lobbyCast,pantai:beachCast};
  let activeScene;
  let activeWardrobe;
  let minimarket;
  let lobby;
  let lobbyReflection;
  let lobbyFootContacts;
  let flashback;
  let flashbackScene;
  let beach;
  let cafe;
  let beachReflection;
  let nightSidewalk;
  let eveningMarket;
  let nightFootContacts;
  let kos;
  let applyKosSpotlight;
  let bedPhone;
  const phones={};
  function setWardrobe(sceneName,wardrobe){
    const style=wardrobe==='casual_friday'?'friday':sceneName==='pantai'?'vacation':sceneName==='trotoar_malam'?'night':'regular';
    if(style===activeWardrobe) return;
    for(const [id,actor] of Object.entries(actors)){
      if(activeWardrobe==='friday') fridayWardrobes[id](false);
      if(activeWardrobe==='vacation') setVacationWardrobe(actor,false);
      nightWardrobes[id](style==='night');
      if(style==='vacation') setVacationWardrobe(actor,true);
      if(style==='friday') fridayWardrobes[id](true);
    }
    activeWardrobe=style;
  }

  function setEnvironment(name){
    if(name===activeScene) return;
    applySadSpotlight();
    applyKosSpotlight?.();
    activeScene=name;
    const night=name==='trotoar_malam';
    const walking=name==='trotoar'||night;
    const shopping=name==='minimarket';
    const office=name==='lobby_kantor';
    const coastal=name==='pantai';
    const boarding=name==='kos_bima';
    if(boarding&&!kos){
      kos=createKosBima(renderer);
      scene.add(kos.root);
      cameraPresets.kos_bima=kos.cameras;
      actorPlacements.kos_bima=kos.cast;
      applyKosSpotlight=createSadSpotlight(scene,kos.root,kos.cast.bima,{hemi,warm,fill,rimLight},true);
    }
    if(shopping&&!minimarket){
      minimarket=createMinimarket(reflections.trotoar);
      scene.add(minimarket.root);
      softContact(minimarket.root,contact,terraceX,terraceZ,.99,.99,.55);
      for(const cfg of Object.values(minimarketSeating)){
        softContact(minimarket.root,contact,cfg.x,cfg.z,.46,.46,.56);
        for(const side of [-1,1]){
          const x=side*.117,z=.353;
          softContact(minimarket.root,contact,cfg.x+x*Math.cos(cfg.yaw)+z*Math.sin(cfg.yaw),
            cfg.z+z*Math.cos(cfg.yaw)-x*Math.sin(cfg.yaw),.245,.282,.58);
        }
      }
    }
    if(office&&!lobby){
      lobbyReflection=createLobbyReflection(renderer);
      lobby=createOfficeLobby(lobbyReflection);
      scene.add(lobby.root);
      lobby.attachLaptopBag(modelRoots.arif);
      lobbyFootContacts=Object.values(actors).map(actor=>footContacts(lobby.root,actor,contact));
    }
    if(night&&!nightSidewalk){
      nightSidewalk=createSidewalk(reflections.trotoar,true);
      eveningMarket=createNightSidewalk(reflections.trotoar);
      nightSidewalk.root.add(eveningMarket.root);
      scene.add(nightSidewalk.root);
      nightFootContacts=Object.values(actors).map(actor=>footContacts(nightSidewalk.root,actor,contact));
    }
    if(coastal&&!beach){
      beachReflection=createBeachReflection(renderer);
      beach=createBeachEnvironment();
      cafe=createBeachCafe(beachReflection);
      scene.add(beach.root,cafe.root);
      const {x,z,radius}=beachTable;
      softContact(cafe.root,contact,x,z,2.36*radius,2.36*radius,.54);
      for(const {x,z,yaw} of Object.values(beachCast)){
        softContact(cafe.root,contact,x,z,.46,.46,.58);
        for(const foot of [-.117,.117]){
          softContact(cafe.root,contact,x+foot*Math.cos(yaw)+.353*Math.sin(yaw),
            z+.353*Math.cos(yaw)-foot*Math.sin(yaw),.245,.282,.59);
        }
      }
    }
    if(minimarket) minimarket.root.visible=shopping;
    if(lobby) lobby.root.visible=office;
    if(beach) beach.root.visible=cafe.root.visible=coastal;
    if(kos) kos.root.visible=boarding;
    warkop.visible=!walking&&!shopping&&!office&&!coastal&&!boarding;
    sidewalk.root.visible=name==='trotoar';
    if(nightSidewalk) nightSidewalk.root.visible=night;
    camera.far=coastal?460:65;
    scene.background.setHex(walking?0x15283c:0x0d1722);
    scene.fog.color.setHex(walking?0x26384c:0x19202b);
    scene.fog.density=walking?.049:.066;
    hemi.color.setHex(walking?0xaecbea:0xc5d5e9);
    hemi.groundColor.setHex(walking?0x666463:0xae8573);
    hemi.intensity=walking?.92:.87;
    warm.color.setHex(walking?0xffd5a8:0xffd2a1);
    warm.position.set(walking?-3.0:-2.1,walking?3.65:3.15,3.2);
    warm.target.position.set(0,0,0);
    warm.intensity=walking?1.82:2.0;
    fill.position.set(1.8,1.1,2.3);
    fill.target.position.set(0,0,0);
    fill.color.setHex(walking?0xb4cde9:0xffe3ce);
    fill.intensity=walking?.58:.48;
    rimLight.position.set(3,2.25,-3);
    rimLight.target.position.set(0,0,0);
    rimLight.color.setHex(walking?0x8cbbe2:0x94b7ea);
    rimLight.intensity=walking?1.62:1.25;
    if(night){
      scene.background.setHex(0x102133);
      scene.fog.color.setHex(0x21354a);
      scene.fog.density=.035;
      hemi.color.setHex(0xafd0ed);
      hemi.groundColor.setHex(0x6d605a);
      hemi.intensity=.87;
      warm.color.setHex(0xffc99d);
      warm.intensity=1.63;
      fill.intensity=.48;
      rimLight.intensity=1.35;
    }
    if(shopping){
      scene.background.setHex(0x112033);
      scene.fog.color.setHex(0x1d2c3d);
      scene.fog.density=.029;
      hemi.color.setHex(0xd0e2f4);
      hemi.groundColor.setHex(0x84868b);
      hemi.intensity=.90;
      warm.color.setHex(0xedf4ff);
      warm.position.set(terraceX-2.1,3.45,2.65);
      warm.target.position.x=terraceX;
      warm.intensity=1.72;
      fill.color.setHex(0xffc78d);
      fill.intensity=.55;
      rimLight.color.setHex(0xe0edff);
      rimLight.intensity=1.25;
    }
    if(office){
      scene.background.setHex(0xb79a86);
      scene.fog.color.setHex(0xbba899);
      scene.fog.density=.010;
      hemi.color.setHex(0xffebe1);
      hemi.groundColor.setHex(0xa89890);
      hemi.intensity=1.15;
      warm.color.setHex(0xffc898);
      warm.position.set(-3.4,3.1,1.85);
      warm.intensity=2.16;
      fill.color.setHex(0xe9efff);
      fill.intensity=.61;
      rimLight.color.setHex(0xffe4c9);
      rimLight.intensity=.72;
    }
    if(coastal){
      scene.background.setHex(0xce8d7e);
      scene.fog.color.setHex(0xd19487);
      scene.fog.density=.007;
      hemi.color.setHex(0xffe2cd);
      hemi.groundColor.setHex(0xa57d76);
      hemi.intensity=1.16;
      warm.color.setHex(0xffcc9b);
      warm.position.set(-2.4,2.22,-3.45);
      warm.intensity=1.96;
      fill.color.setHex(0xf4c9d6);
      fill.intensity=.53;
      rimLight.color.setHex(0xbec9ff);
      rimLight.intensity=.79;
    }
    if(boarding){
      const {x,z}=kos.cast.bima;
      scene.background.setHex(0x1c2433);
      scene.fog.color.setHex(0x333740);
      scene.fog.density=.019;
      hemi.color.setHex(0xc1cfef);
      hemi.groundColor.setHex(0x96806b);
      hemi.intensity=.68;
      warm.color.setHex(0xffd6a5);
      warm.position.set(x+.55,2.30,z+1.75);
      warm.target.position.set(x,1.20,z);
      warm.intensity=1.36;
      fill.color.setHex(0xb3c9ff);
      fill.position.set(x-1.04,1.46,z+1.96);
      fill.target.position.set(x,1.07,z);
      fill.intensity=.43;
      rimLight.color.setHex(0x98b3f3);
      rimLight.position.set(x+.66,2.16,z-1.59);
      rimLight.target.position.set(x,1.15,z);
      rimLight.intensity=.74;
    }
    const reflection=coastal?beachReflection:office?lobbyReflection:walking||shopping?reflections.trotoar:reflections.warkop;
    for(const material of reflectiveCharacterMaterials){
      if(Boolean(material.envMap)!==Boolean(reflection)) material.needsUpdate=true;
      material.envMap=reflection;
    }
  }

  function showPhone(id,visible,intensity,mount=defaultPhoneMount,pickupMount,lift=1){
    if(visible&&!phones[id]) phones[id]=attachPhone(actors[id]);
    if(!phones[id]) return;
    const {phone,light}=phones[id];
    phone.visible=visible;
    if(pickupMount){
      phone.position.fromArray(pickupMount.offset);
      phone.quaternion.fromArray(pickupMount.quaternion);
    }else{
      phone.position.copy(mount);
      phone.quaternion.identity();
    }
    light.intensity=intensity;
    light.position.z=THREE.MathUtils.lerp(.043,.017,lift);
    light.distance=THREE.MathUtils.lerp(.38,.75,lift);
  }

  function showBedPhone(visible,elapsed){
    if(visible&&!bedPhone){
      const attached=phones.bima??=attachPhone(actors.bima);
      attached.phone.visible=false;
      const phone=attached.phone.clone();
      phone.name='Bima Smartphone on Mattress';
      phone.position.fromArray(bedPhonePickup.position);
      phone.quaternion.fromArray(bedPhonePickup.quaternion);
      phone.scale.setScalar(bedPhonePickup.scale);
      const screen=phone.getObjectByName('Phone Display');
      screen.material=screen.material.clone();
      const light=phone.getObjectByName('Phone Screen Light');
      light.position.z=.043;
      light.distance=.38;
      actors.bima.model.add(phone);
      bedPhone={phone,screen,light};
    }
    if(!bedPhone) return;
    const {phone,screen,light}=bedPhone;
    phone.visible=visible;
    if(!visible) return;
    // The first notification lights the display, dips, and settles by contact.
    const wake=1-.66*Math.sin(Math.PI*clamp(elapsed/bedPhonePickup.at))**2;
    screen.material.color.setScalar(wake);
    light.intensity=.035*wake;
  }

  function stageCast(sceneName,shot,arrival){
    const placements=actorPlacements[sceneName]??cast;
    const solo=sceneName==='kos_bima';
    for(const [id,model] of Object.entries(modelRoots)){
      const pose=arrival?.actor===id?arrival:placements[id]??cast[id];
      model.position.set(pose.x,pose.y??0,pose.z);
      model.rotation.y=pose.yaw;
      const present=arrival?.actor===id?arrival.visible:!shot?.hiddenCast?.includes(id);
      model.visible=present&&(!solo||id==='bima');
    }
  }

  function cameraFrame(shot,shotTime,time,sceneTime,sceneName,selectedCamera,pushIn){
    const walking=sceneName==='trotoar'||sceneName==='trotoar_malam';
    const requested=selectedCamera||shot?.camera||'cam_wide';
    const presets=Object.hasOwn(cameraPresets,sceneName)?cameraPresets[sceneName]:angles;
    const cameraName=Object.hasOwn(presets,requested)?requested:'cam_wide';
    const actorGesture=cameraName==='cam_arif'&&shot?.speaker==='arif'?shot.bodyGesture:undefined;
    // Keep the raised left hand and the phone at waist level in the same shot.
    const facepalmChat=sceneName==='trotoar_malam'&&actorGesture==='stop_facepalm'&&shot.phoneChat;
    const kosSad=sceneName==='kos_bima'&&cameraName==='cam_bima'&&shot?.cameraEffect==='sad_spotlight';
    const arifSad=sceneName==='warkop'&&cameraName==='cam_arif'&&shot?.cameraEffect==='sad_spotlight';
    const sadPortrait=kosSad||arifSad;
    const walletPortrait=sadPortrait&&shot.bodyGesture==='sad_slump';
    const bimaPhone=sceneName==='warkop'&&cameraName==='cam_bima'&&shot?.speaker==='bima'&&shot.bodyGesture==='sad_slump';
    let angle=presets[cameraName];
    if(kosSad) angle=kos.sadCamera;
    else if(cameraName==='cam_bima'&&isBedPickup(sceneName,shot)) angle=kos.bedCamera??angle;
    else if(arifSad) angle=walletPortrait?walletAngle:sadArifAngle;
    else if(facepalmChat) angle=facepalmChatAngle;
    else if(bimaPhone) angle=bimaPhoneAngle;
    else if(sceneName==='warkop'&&cameraName==='cam_wide'&&shot?.entrance) angle=entranceAngle;
    // Frame the chat above the cast for the whole shot so the overlay never moves the camera mid-cut.
    const nightChat=sceneName==='trotoar_malam'&&shot?.phoneChat&&cameraName===shot.camera;
    const chatHeadroom=nightChat&&!facepalmChat?({cam_arif:.225,cam_damar:.19}[cameraName]??0):0;
    const elapsed=shot?shotTime-shot.start:0;
    const duration=shot?shot.end-shot.start:1;
    const effect=(selectedCamera&&selectedCamera!==shot?.camera)?'none':shot?.cameraEffect??'none';
    const start=shot?getCameraEffectStart(shot):0;
    const wide=cameraName==='cam_wide'||cameraName==='cam_minimarket_wide';
    const slow=effect==='slow_push' || (effect==='none'&&wide&&pushIn&&shot?.cameraEffect===undefined);
    const punch=effect==='punch_zoom'?smooth((elapsed-start)/.13):0;
    const shake=effect==='micro_shake'&&elapsed>=start?clamp(1-(elapsed-start)/.3)**1.3:0;
    const push=slow&&(!wide||pushIn!==false)?smooth((elapsed-start)/Math.max(.001,duration-start))*(wide?.044:.087):0;
    const moodProgress=sadPortrait?smooth((elapsed-start)/Math.max(.001,duration-start)):0;
    const sadPush=moodProgress*(walletPortrait?(kosSad?.27:.34):.055);
    // The first bump coincides with the red balance; only the rebound follows.
    const joltElapsed=walletPortrait?elapsed-getSadReactionStart(shot)+1e-7:-1;
    const joltTime=joltElapsed>=0?clamp(joltElapsed/.30):1;
    const jolt=(1-joltTime)**2;
    const joltSide=.017*jolt*Math.cos(joltTime*4.6);
    const joltRise=-.015*jolt*Math.cos(joltTime*5.5-.19);
    const tracking=walking?.023*Math.sin(TAU*sceneTime*.43):0;
    const side=.004*Math.sin(time*1.30)+shake*.017*Math.sin((elapsed-start)*79)+tracking+joltSide;
    const rise=.0035*Math.cos(time*1.52)+shake*.013*Math.cos((elapsed-start)*62)+joltRise+
      (walking?.009*Math.cos(TAU*sceneTime*.85):0);
    const quotes=!sadPortrait&&actorGesture==='sarcastic_quotes';
    const explain=!sadPortrait&&actorGesture==='tired_explain';
    const handRoom=quotes?-.046:explain?-.065:0;
    const eyeShift=walletPortrait?moodProgress:0;
    return {
      name:cameraName,
      position:[angle.p[0]+side,angle.p[1]+rise,angle.p[2]],
      target:[angle.target[0]+side*.30+handRoom+.070*eyeShift,
        angle.target[1]+chatHeadroom+rise*.29+punch*.048+(kosSad?.130:-.030)*eyeShift,
        angle.target[2]+.090*eyeShift],
      roll:shake*.012*Math.sin((elapsed-start)*68)+.009*jolt*Math.cos(joltTime*5.3),
      fov:angle.fov+(quotes?10.5:explain?3.0:0),
      zoom:1+push+punch*.28+sadPush,
    };
  }

  function renderFlashback(shot,time,voice){
    if(!flashback){
      flashback=createOfficeFlashback(reflections.trotoar);
      flashbackScene=new THREE.Scene();
      flashbackScene.background=new THREE.Color(0x65727d);
      flashbackScene.add(flashback.root);
    }
    const elapsed=shot?time-shot.start:0;
    const effectAt=shot?.camera==='cam_flashback_office'?getCameraEffectStart(shot):.4;
    flashback.update({elapsed,effectAt,speechTime:elapsed,duration:shot?shot.end-shot.start:undefined,
      voice:voice??(shot?.text.trim()?textFace(shot,elapsed):null),text:shot?.text??''});
    renderer.render(flashbackScene,camera);
  }

  function draw({shot,previousShot,shots=[],time,voice,selectedCamera,pushIn,scene:sceneName='warkop',previousScene=sceneName,sceneTime=time,wardrobe}){
    setEnvironment(sceneName);
    setWardrobe(sceneName,wardrobe);
    const kosScene=sceneName==='kos_bima';
    const warkopScene=sceneName==='warkop';
    const sadSet=warkopScene&&shot?.speaker==='arif'||kosScene&&shot?.speaker==='bima';
    const sadElapsed=sadSet&&shot.cameraEffect==='sad_spotlight'?time-shot.start-getCameraEffectStart(shot):0;
    const sadness=smooth(sadElapsed/.26);
    const bimaWallet=shot?.speaker==='bima'&&shot.bodyGesture==='sad_slump';
    const wallet=warkopScene&&shot?.speaker==='arif'&&shot.bodyGesture==='sad_slump';
    const lightScene=kosScene?applyKosSpotlight:applySadSpotlight;
    lightScene(sadness,Math.max(0,sadElapsed),kosScene?bimaWallet:wallet);
    const night=sceneName==='trotoar_malam';
    showPhone('arif',night||wallet,night?.35:.11+.15*sadness);
    const bedPickup=isBedPickup(sceneName,shot);
    const pickupElapsed=bedPickup?time-shot.start:0;
    const waitingForPickup=bedPickup&&pickupElapsed+1e-7<bedPhonePickup.at;
    const pickupLift=bedPickup?smooth((pickupElapsed-bedPhonePickup.at)/(bedPhonePickup.liftEnd-bedPhonePickup.at)):1;
    const bimaOpening=kosScene&&shot?.speaker==='bima'&&shot.bodyGesture==='eager_lean';
    const bimaPhoneIntensity=bedPickup?.035+.020*pickupLift:bimaOpening?.055:kosScene?.12+.16*sadness:.14;
    const pickupMount=bedPickup&&!waitingForPickup?bedPhoneMount(shot,time):undefined;
    showPhone('bima',kosScene&&!waitingForPickup||warkopScene&&bimaWallet,bimaPhoneIntensity,
      kosScene?kosPhoneMount:defaultPhoneMount,pickupMount,pickupLift);
    showBedPhone(waitingForPickup,pickupElapsed);
    const arrival=warkopScene?sampleArrival(shot,time):null;
    stageCast(sceneName,shot,arrival);
    const sameScene=previousScene===sceneName;
    const walk=night?sampleNightWalk(shots,sceneTime):undefined;
    const trackingTime=walk?.time??sceneTime;
    let frame=cameraFrame(shot,time,time,trackingTime,sceneName,selectedCamera,pushIn);
    const establishing=sceneName==='minimarket'&&shot?.cameraEffect==='establishing_zoom';
    const coastalReveal=sceneName==='pantai'&&shot?.cameraEffect==='pantai_reveal';
    if(!selectedCamera&&(coastalReveal||establishing||(shot?.cameraEffect==='pull_back'&&sameScene&&previousShot))){
      const start=shot.start+getCameraEffectStart(shot);
      const duration=getCameraTransitionDuration(shot);
      const progress=clamp((time-start)/duration);
      if(coastalReveal&&progress<1){
        const from=cameraFrame(shot,start,start,sceneTime+start-time,sceneName,'cam_pantai_back',pushIn);
        frame=revealBeach(from,frame,time-start,duration);
      }else if(progress<1){
        const from=establishing
          ?cameraFrame(shot,start,start,sceneTime+start-time,sceneName,'cam_minimarket_wide',pushIn)
          :cameraFrame(previousShot,previousShot.end,time,trackingTime,sceneName,'',pushIn);
        // Different rooms don't share a camera path. A transition across rooms cuts at the boundary.
        if((from.name==='cam_flashback_office')===(frame.name==='cam_flashback_office')) frame=blendCamera(from,frame,progress);
      }
    }
    camera.position.set(...frame.position);
    camera.lookAt(...frame.target);
    camera.rotateZ(frame.roll);
    camera.fov=frame.fov;
    camera.zoom=frame.zoom;
    camera.updateProjectionMatrix();
    if(frame.name==='cam_flashback_office'){
      renderFlashback(shot,time,voice);
      return frame.name;
    }
    for(const [i,id] of Object.keys(cast).entries()){
      if(!modelRoots[id].visible) continue;
      animateActor(actors[id],id,shot,time,voice,87+i*114,sceneName,trackingTime,
        sameScene?previousShot:undefined,walk,arrival?.actor===id?arrival:undefined);
    }
    if(warkopScene&&sadness&&!wallet) arifHead.bone.rotateOnAxis(arifPitch,.165*sadness);
    if(sceneName==='trotoar') {
      for(const update of updateFootContacts) update();
      sidewalk.update(sceneTime);
    }else if(walk){
      const distance=walk.time*WALK_PACE;
      for(const update of nightFootContacts) update();
      nightSidewalk.update(sceneTime,distance);
      eveningMarket.update(sceneTime,distance);
    }else if(sceneName==='minimarket') minimarket.update(sceneTime);
    else if(sceneName==='pantai') beach.update(sceneTime);
    else if(sceneName==='lobby_kantor'){
      for(const update of lobbyFootContacts) update();
      lobby.update(sceneTime);
    }
    else if(kosScene) kos.update?.(sceneTime);
    else animateStreet(time);
    renderer.render(scene,camera);
    return frame.name;
  }
  return {canvas:renderer.domElement,size:(w,h)=>renderer.setSize(w,h,false),draw,setBackdrop};
}
