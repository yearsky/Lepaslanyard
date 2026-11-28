import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';

const TAU=2*Math.PI;
const asphaltY=-.14;
const wallZ=-1.11;
const tableY=.72;

export const minimarketTable={x:2.58,z:.37};
export const minimarketSeating={
  arif:{x:1.978,z:.025,yaw:.55},
  damar:{x:2.58,z:-.29,yaw:.015},
  bima:{x:3.182,z:.025,yaw:-.55},
};

const lit=(color,roughness=.72,other={})=>new THREE.MeshStandardMaterial({color,roughness,...other});
const flat=(color,other={})=>new THREE.MeshBasicMaterial({color,...other});
const clamp=(n)=>Math.max(0,Math.min(1,n));
const ease=(n)=>{const x=clamp(n);return x*x*(3-2*x);};

function random(seed){
  let state=seed>>>0;
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}
function surface(root,geometry,material,x,y,z){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  root.add(mesh);
  return mesh;
}
function box(root,material,w,h,d,x,y,z){
  return surface(root,new THREE.BoxGeometry(w,h,d),material,x,y,z);
}
function cyl(root,material,a,b,h,x,y,z,sides=16){
  return surface(root,new THREE.CylinderGeometry(a,b,h,sides),material,x,y,z);
}
const sphere=new THREE.SphereGeometry(1,18,11);
function orb(root,material,x,y,z,sx,sy,sz){
  const mesh=surface(root,sphere,material,x,y,z);
  mesh.scale.set(sx,sy,sz);
  return mesh;
}
function plane(root,material,w,h,x,y,z){
  return surface(root,new THREE.PlaneGeometry(w,h),material,x,y,z);
}
function floor(root,material,w,d,x,y,z){
  const sheet=plane(root,material,w,d,x,y,z);
  sheet.rotation.x=-Math.PI/2;
  sheet.receiveShadow=true;
  return sheet;
}
function beam(root,material,from,to,r,s=10){
  const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to), delta=b.clone().sub(a);
  const center=a.addScaledVector(delta,.5);
  const length=delta.length();
  const rod=cyl(root,material,r,r,length,center.x,center.y,center.z,s);
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  return rod;
}

function batch(root){
  root.updateWorldMatrix(true,true);
  const groups=new Map();
  root.traverse(object=>{
    if(!object.isMesh||object.userData.keepSeparate||object.isInstancedMesh||Array.isArray(object.material)||object.material.transparent) return;
    const key=[object.material.uuid,object.castShadow,object.receiveShadow,object.renderOrder,Boolean(object.geometry.index),
      Object.keys(object.geometry.attributes).sort().join(',')].join('/');
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(object);
  });
  const inverse=root.matrixWorld.clone().invert();
  for(const group of groups.values()){
    if(group.length<2) continue;
    const pieces=group.map(mesh=>mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)));
    const geometry=mergeGeometries(pieces);
    pieces.forEach(piece=>piece.dispose());
    if(!geometry) continue;
    const mesh=new THREE.Mesh(geometry,group[0].material);
    mesh.castShadow=group[0].castShadow;
    mesh.receiveShadow=group[0].receiveShadow;
    mesh.renderOrder=group[0].renderOrder;
    root.add(mesh);
    for(const part of group) part.removeFromParent();
  }
}

function texture(w,h,paint){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
function repeat(map,x,z){
  const copy=map.clone();
  copy.wrapS=copy.wrapT=THREE.RepeatWrapping;
  copy.repeat.set(x,z);
  copy.needsUpdate=true;
  return copy;
}
function floorMaps(){
  const tiles=texture(512,512,(ctx,w,h)=>{
    const noise=random(61);
    ctx.fillStyle='#666d73';ctx.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=128) for(let x=0;x<w;x+=128){
      const shade=157+Math.floor(noise()*21);
      ctx.fillStyle=`rgb(${shade},${shade+3},${shade+6})`;ctx.fillRect(x+2,y+2,124,124);
      ctx.fillStyle='rgba(250,252,251,.24)';ctx.fillRect(x+3,y+3,122,2);
      ctx.fillStyle='rgba(60,65,68,.2)';ctx.fillRect(x+124,y+4,2,120);
    }
    for(let i=0;i<3800;i++){
      ctx.fillStyle=i%3?'#343d4711':'#f1f3f322';ctx.fillRect(noise()*w,noise()*h,noise()*2+1,1);
    }
  });
  const stone=texture(256,256,(ctx,w,h)=>{
    const noise=random(507);
    ctx.fillStyle='#414850';ctx.fillRect(0,0,w,h);
    for(let i=0;i<9000;i++){
      ctx.fillStyle=i%2?'#25384321':'#83939732';ctx.fillRect(noise()*w,noise()*h,noise()*2+1,1);
    }
    for(let i=0;i<12;i++){
      const x=noise()*w,y=noise()*h,r=5+noise()*13;
      const smudge=ctx.createRadialGradient(x,y,0,x,y,r);
      smudge.addColorStop(0,'#13273469');smudge.addColorStop(1,'#13273400');
      ctx.fillStyle=smudge;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
  });
  return {tiles,stone};
}

const terraceWidth=11.5;
const terraceBack=wallZ;
const terraceDepth=2.2;
const terraceFront=terraceBack+terraceDepth;
const parkingEnd=terraceFront+6;
const apronWidth=12;
const roadEnd=parkingEnd+3.8;
const decal={polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,depthWrite:false};

function horizontalMark(parent,material,width,length,x,y,z){
  const mark=plane(parent,material,width,length,x,y,z);
  mark.rotation.x=-Math.PI/2;
  mark.renderOrder=1;
  return mark;
}

function ground(scene,road,reflection){
  const {tiles,stone}=floorMaps();
  const step=lit(0x777e85,.7);
  const foundation=lit(0x414952,.91);
  const markings=lit(0xc3bdab,.67,decal);
  const warmMarks=lit(0xc9ac65,.79,decal);
  const parking=lit(0xb6bcc6,.44,{map:repeat(stone,9,5),envMap:reflection,envMapIntensity:.18});
  const tile=lit(0xd3d9dc,.33,{
    map:repeat(tiles,terraceWidth/1.50,terraceDepth/1.50),envMap:reflection,envMapIntensity:.28,
  });
  const terrace=box(scene,[step,step,tile,foundation,step,step],terraceWidth,-asphaltY,
    terraceDepth,0,asphaltY/2,(terraceBack+terraceFront)/2);
  terrace.name='Terrace Tile and Single Step';
  terrace.receiveShadow=true;

  const lot=floor(scene,parking,11.5,parkingEnd-terraceFront,0,asphaltY,(terraceFront+parkingEnd)/2);
  lot.name='Parking Asphalt';
  lot.userData.keepSeparate=true;
  for(const direction of [-1,1]){
    const apron=floor(scene,parking,apronWidth,parkingEnd-terraceBack,direction*(terraceWidth/2+apronWidth/2),
      asphaltY,(terraceBack+parkingEnd)/2);
    apron.name='Parking Side Apron';
    apron.userData.keepSeparate=true;
  }

  // Decals use the asphalt's plane; offset pulls their fragments forward without a second slab.
  const parkingStallLines=[-5.35,-4.46,-3.57,-2.63,-1.18];
  for(const x of parkingStallLines) horizontalMark(scene,markings,.036,2.14,x,asphaltY,2.36);
  for(const [x,width] of [[-3.27,4.14],[-.12,1.94],[2.58,3.48]]){
    horizontalMark(scene,warmMarks,width,.033,x,asphaltY,1.32);
  }

  const asphalt=lit(0x465361,.56,{map:repeat(stone,18,3),envMap:reflection,envMapIntensity:.22});
  const roadway=floor(road,asphalt,terraceWidth+2*apronWidth,roadEnd-parkingEnd,0,asphaltY,(roadEnd+parkingEnd)/2);
  roadway.name='Adjacent Road Asphalt';
  for(let i=-14;i<=14;i++){
    horizontalMark(road,markings,.82,.031,i*1.23,asphaltY,(roadEnd+parkingEnd)/2);
  }
  horizontalMark(road,warmMarks,32,.023,0,asphaltY,parkingEnd+.24);
  horizontalMark(road,markings,32,.025,0,asphaltY,roadEnd-.24);
  batch(road);
}

function fasciaMap(){
  return texture(2360,220,(ctx,w,h)=>{
    const panel=ctx.createLinearGradient(0,0,0,h);
    panel.addColorStop(0,'#fcf7e9');panel.addColorStop(.57,'#fffdf2');panel.addColorStop(1,'#e6edec');
    ctx.fillStyle=panel;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#ca454a';ctx.fillRect(0,0,w,16);
    ctx.fillStyle='#174795';ctx.fillRect(0,16,w,10);
    ctx.fillStyle='#ffd06b';ctx.fillRect(0,26,w,13);
    ctx.fillStyle='#173d84';ctx.fillRect(0,h-33,w,33);
    ctx.fillStyle='#f9d076';ctx.fillRect(0,h-34,w,3);
    ctx.font='900 128px sans-serif';ctx.textBaseline='middle';ctx.textAlign='left';
    const labelW=ctx.measureText('INI TOKO').width;
    const x=(w-labelW)/2;
    ctx.fillStyle='#ca4447';ctx.fillText('INI',x,119);
    ctx.fillStyle='#164184';ctx.fillText(' TOKO',x+ctx.measureText('INI').width,119);

    ctx.fillStyle='#163b74';
    ctx.beginPath();ctx.roundRect(108,72,290,77,8);ctx.fill();
    ctx.fillStyle='#f8da88';ctx.font='800 49px sans-serif';ctx.textAlign='center';
    ctx.fillText('24 JAM',253,113);
    ctx.fillStyle='#264e88';ctx.font='800 30px sans-serif';ctx.fillText('KOPI  •  CAMILAN',2024,108);
    ctx.font='700 19px sans-serif';ctx.fillText('PILIHAN HARI INI',2024,139);
    ctx.fillStyle='#fbeed0';ctx.font='700 19px sans-serif';
    ctx.fillText('KEBUTUHAN HARIAN',w/2,h-14);
  });
}

function priceMap(kind){
  return texture(704,310,(ctx,w,h)=>{
    const rand=random(609+kind*327);
    ctx.fillStyle=kind===0?'#26394f':'#2e4449';ctx.fillRect(0,0,w,h);
    const labels=['#b54c41','#327d88','#ddac55','#86a466','#ebbda2','#62549c','#407c51','#d78e6d'];
    const shelves=[69,144,219,294];
    for(const baseline of shelves){
      let x=16;
      const gap=rand()*.8;
      while(x<w-18){
        const width=19+rand()*34, height=23+rand()*30, y=baseline-height-7;
        ctx.fillStyle=labels[Math.floor(rand()*labels.length)];
        ctx.fillRect(x,y,width,height);
        ctx.fillStyle='rgba(255,255,235,.61)';ctx.fillRect(x+3,y+height*.23,width-6,5);
        ctx.fillStyle='rgba(255,255,235,.23)';ctx.fillRect(x+3,y+height*.53,width-6,height*.19);
        ctx.fillStyle='rgba(32,35,44,.31)';ctx.fillRect(x+width-4,y,4,height);
        x+=width+5+gap;
      }
      ctx.fillStyle='#b9c6c6';ctx.fillRect(0,baseline-4,w,5);
      ctx.fillStyle='#849398';ctx.fillRect(0,baseline+1,w,7);
      for(let p=7;p<w;p+=27){
        ctx.fillStyle=p%3?'#e9e5c9':'#e6b55b';ctx.fillRect(p,baseline+3,15,4);
      }
    }
  });
}
function doorLabel(){
  return texture(440,288,(ctx,w,h)=>{
    ctx.fillStyle='#163e76';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#f4d37a';ctx.lineWidth=7;ctx.strokeRect(7,7,w-14,h-14);
    ctx.textAlign='center';ctx.fillStyle='#fff3dc';ctx.font='900 107px sans-serif';ctx.fillText('BUKA',w/2,125);
    ctx.font='700 58px sans-serif';ctx.fillText('24 JAM',w/2,212);
  });
}

function shop(root,reflection){
  const facade=new THREE.Group();
  facade.name='INI TOKO Facade';
  root.add(facade);
  const entrance=-2.02;
  const renderCard=lit(0xb0b9bd,.66);
  const fasciaCase=lit(0x333d48,.50,{metalness:.3});
  const mullion=lit(0x47535b,.42,{metalness:.42,envMap:reflection,envMapIntensity:.29});
  const sill=lit(0x718b94,.62);
  const metal=lit(0xc4cbcb,.24,{metalness:.69,envMap:reflection,envMapIntensity:.48});
  const inside=flat(0xc5d2d8);
  const floorMat=flat(0x8d9a9f);
  const led=flat(0xfffff5,{toneMapped:false});
  const nightSide=flat(0x344656);

  box(facade,inside,11.40,.026,3.48,0,3.26,-2.87);
  box(facade,inside,11.44,3.26,.10,0,1.63,-4.63);
  box(facade,nightSide,.12,4.11,3.58,-5.74,2.055,-2.88);
  box(facade,nightSide,.12,4.11,3.58,5.74,2.055,-2.88);
  box(facade,floorMat,11.38,.035,3.465,0,-.018,-2.8625);

  const roof=box(facade,nightSide,11.60,.245,.48,0,4.2775,-1.02);
  roof.name='Facade Roof Edge';
  roof.userData.keepSeparate=true;
  box(facade,fasciaCase,11.59,.850,.235,0,3.731,-1.061);
  const sign=plane(facade,flat(0xffffff,{map:fasciaMap(),toneMapped:false}),11.56,.826,0,3.735,-.940);
  sign.name='INI TOKO Illuminated Fascia';
  box(facade,renderCard,11.55,.08,.262,0,3.271,-1.048);
  box(facade,sill,11.46,.082,.116,0,.043,wallZ);

  for(const x of [-4.7,-3.15,-1.57,0,1.57,3.14,4.71]){
    for(const z of [-1.76,-3.34]){
      box(facade,led,1.18,.020,.081,x,3.231,z);
      box(facade,fasciaCase,1.22,.021,.109,x,3.249,z);
    }
  }

  const shelf=[flat(0xffffff,{map:priceMap(0)}),flat(0xffffff,{map:priceMap(1)})];
  const shelfFrame=flat(0x7c8d92);
  for(const [i,x] of [-4.76,-3.17,-1.58,0,1.58,3.17,4.76].entries()){
    box(facade,shelfFrame,1.50,1.96,.31,x,.98,-4.44);
    plane(facade,shelf[i%2],1.43,1.84,x,1.002,-4.277);
  }
  for(const [i,x] of [-4.29,-.36,1.33,3.36,4.76].entries()){
    box(facade,shelfFrame,.67,1.66,1.52,x,.830,-2.68);
    plane(facade,shelf[i%2],.62,1.57,x,.834,-1.914);
    const side=plane(facade,shelf[i%2],1.47,1.57,x+.339,.832,-2.68);
    side.rotation.y=Math.PI/2;
    const other=plane(facade,shelf[(i+1)%2],1.47,1.57,x-.339,.832,-2.68);
    other.rotation.y=-Math.PI/2;
  }
  const counterBlue=flat(0x3e6495);
  const counterIvory=flat(0xdbe1d9);
  box(facade,counterBlue,1.08,.97,.68,-.76,.485,-1.61);
  box(facade,counterIvory,1.14,.060,.72,-.76,.995,-1.61);
  const till=box(facade,flat(0x263847),.228,.15,.15,-.45,1.101,-1.59);
  till.rotation.x=.24;
  box(facade,flat(0x8faeae),.165,.080,.007,-.45,1.119,-1.506);

  for(const x of [-5.72,-4.40,-3.11,entrance-.84,entrance,entrance+.84,.13,1.53,2.93,4.33,5.72]){
    box(facade,mullion,.047,3.20,.053,x,1.64,wallZ+.024);
  }
  for(const y of [3.216,2.71,.073]) box(facade,mullion,11.48,.049,.057,0,y,wallZ+.025);
  for(const [x,w] of [[-4.30,2.79],[-.57,1.18],[.832,1.39],[2.232,1.39],[3.632,1.39],[5.025,1.37]]){
    box(facade,mullion,w,.022,.043,x,1.112,wallZ+.026);
  }

  const glass=lit(0xaad7dc,.24,{
    transparent:true,opacity:.14,depthWrite:false,metalness:.12,envMap:reflection,envMapIntensity:.74,
  });
  const window=plane(facade,glass,11.43,3.2,0,1.655,wallZ+.042);
  window.name='Clear Glass Shopfront';
  window.renderOrder=1;
  const glint=flat(0xd1f1ff,{transparent:true,opacity:.105,depthWrite:false});
  for(const x of [-4.81,-3.57,-.68,.81,1.94,3.41,4.77]){
    const line=plane(facade,glint,.019,2.72,x,1.619,wallZ+.043);
    line.rotation.z=.122;
    line.renderOrder=2;
  }

  for(const localX of [-.095,.095]){
    const x=entrance+localX;
    beam(facade,metal,[x,.866,wallZ+.131],[x,1.374,wallZ+.131],.017);
    for(const y of [.866,1.374]) beam(facade,metal,[x,y,wallZ+.058],[x,y,wallZ+.143],.017);
  }
  const sticker=plane(facade,flat(0xffffff,{map:doorLabel()}),.273,.178,entrance+.404,1.704,wallZ+.055);
  sticker.renderOrder=3;
  const doorMarker=texture(192,80,(ctx,w,h)=>{
    ctx.fillStyle='#ffdf82';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#23395c';ctx.textAlign='center';ctx.font='900 46px sans-serif';ctx.fillText('TARIK',w/2,55);
  });
  for(const x of [entrance-.226,entrance+.226]){
    const tag=plane(facade,flat(0xffffff,{map:doorMarker}),.120,.050,x,1.325,wallZ+.06);
    tag.renderOrder=3;
  }
  const entranceMap=texture(524,105,(ctx,w,h)=>{
    ctx.fillStyle='#2a4f85';ctx.fillRect(0,0,w,h);
    ctx.textAlign='center';ctx.fillStyle='#f8e9c8';ctx.font='900 59px sans-serif';
    ctx.fillText('PINTU MASUK',w/2,75,w-48);
  });
  plane(facade,flat(0xffffff,{map:entranceMap}),1.01,.20,entrance,2.90,wallZ+.054);
  const coldDrinksMap=texture(248,325,(ctx,w,h)=>{
    ctx.fillStyle='#2d4c7e';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#edca73';ctx.fillRect(12,17,w-24,48);
    ctx.fillStyle='#283958';ctx.font='900 29px sans-serif';ctx.textAlign='center';ctx.fillText('PILIHAN DINGIN',w/2,50);
    ctx.fillStyle='#d4e9df';ctx.textAlign='left';ctx.font='700 25px sans-serif';
    ctx.fillText('TEH MELATI',21,114);ctx.fillText('KOPI SUSU',21,151);ctx.fillText('JAHE MADU',21,188);
    ctx.beginPath();ctx.roundRect(153,213,49,91,12);ctx.fill();
    ctx.fillStyle='#d3a763';ctx.fillRect(154,246,47,18);
  });
  const menuMaterial=flat(0xffffff,{map:coldDrinksMap});
  for(const x of [-5.37,5.36]) plane(facade,menuMaterial,.38,.498,x,1.66,wallZ+.051);
  batch(facade);
}

const seatColors={arif:0x4a7287,damar:0x48525d,bima:0x697d79};

function chair(group,cfg,metal){
  const root=new THREE.Group();
  root.position.set(cfg.x,0,cfg.z-.008);root.rotation.y=cfg.yaw;
  group.add(root);
  const shell=lit(cfg.color,.58);
  const trim=lit(new THREE.Color(cfg.color).multiplyScalar(.72),.61);
  box(root,shell,.354,.034,.358,0,.408,0);
  box(root,trim,.351,.021,.032,0,.39,.161);
  const back=box(root,shell,.344,.205,.034,0,.659,-.177);
  back.rotation.x=.101;
  for(const x of [-.146,.146]){
    beam(root,metal,[x,.389,.129],[x*1.19,.014,.167],.015);
    beam(root,metal,[x,.391,-.124],[x*1.20,.014,-.181],.015);
    beam(root,metal,[x,.381,-.142],[x*.85,.738,-.183],.014);
    beam(root,metal,[x,.17,-.146],[x,.17,.135],.011);
  }
  box(root,trim,.34,.017,.035,0,.569,-.176);
}

function bottleTable(root,reflection){
  const table=new THREE.Group();
  root.add(table);
  const metal=lit(0x303b46,.42,{metalness:.45,envMap:reflection,envMapIntensity:.3});
  const birch=lit(0xb98d63,.49,{map:texture(768,128,(ctx,w,h)=>{
    ctx.fillStyle='#cba985';ctx.fillRect(0,0,w,h);
    const noise=random(463);
    for(let i=0;i<330;i++){
      const x=noise()*w,y=noise()*h,l=90+noise()*630;
      ctx.strokeStyle=i%4?'rgba(108,58,34,.14)':'rgba(255,235,209,.24)';
      ctx.lineWidth=.6+noise()*1.5;ctx.beginPath();ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+l*.3,y-3,x+l*.55,y+3,x+l,y+noise()*2);ctx.stroke();
    }
  })});
  const {x:cx,z:cz}=minimarketTable;
  const top=cyl(table,birch,.44,.44,.039,cx,tableY-.0195,cz,64);
  top.name='Round Tabletop 88 cm';
  top.userData.keepSeparate=true;
  const pillar=cyl(table,metal,.036,.047,.650,cx,.351,cz,32);
  pillar.name='Round Table Single Pedestal';
  pillar.userData.keepSeparate=true;
  const pedestalBase=cyl(table,metal,.189,.203,.027,cx,.0135,cz,48);
  pedestalBase.name='Round Table Floor Base';
  pedestalBase.userData.keepSeparate=true;
  cyl(table,metal,.139,.139,.014,cx,.6785,cz,32);
  for(const [id,cfg] of Object.entries(minimarketSeating)) chair(table,{...cfg,color:seatColors[id]},metal);
  table.traverse(object=>{
    if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}
  });
  batch(table);

  const bottles=new THREE.Group();
  bottles.name='Table Drinks and Tote';
  bottles.position.set(cx,0,cz-.46);
  root.add(bottles);
  const capTop=lit(0xc6d2d3,.53);
  const condensation=lit(0xcee8e8,.25,
    {transparent:true,opacity:.57,depthWrite:false,envMap:reflection,envMapIntensity:.57});
  const flavors=[
    {x:-.341,z:.421,h:.18,r:.043,color:0x9c502e,cap:0x537b53,brand:'TEH',sub:'MELATI',label:'#50785e'},
    {x:.344,z:.408,h:.165,r:.042,color:0xa77b61,cap:0x524943,brand:'KOPI',sub:'SUSU',label:'#874b3f'},
    {x:.072,z:.558,h:.101,r:.027,color:0xd07c27,cap:0xcbc1a1,brand:'JAHE',sub:'MADU',label:'#ad7331'},
  ];
  for(const entry of flavors){
    const {x,z,h,r,color,cap,brand,sub,label}=entry;
    const points=[[0,.008],[r*.84,.008],[r,.014],[r,h*.63],[r*.92,h*.71],
      [r*.64,h*.81],[r*.63,h*.94],[0,h*.94]];
    const geo=new THREE.LatheGeometry(points.map(([a,b])=>new THREE.Vector2(a,b)),24);
    surface(bottles,geo,lit(color,.32,{envMap:reflection,envMapIntensity:.45}),x,tableY,z);
    cyl(bottles,lit(cap,.58),r*.73,r*.74,h*.11,x,tableY+h*.92,z,20);
    cyl(bottles,capTop,r*.52,r*.52,h*.012,x,tableY+h*.978,z,18);
    const labelMap=texture(480,150,(ctx,w,height)=>{
      ctx.fillStyle='#ede9d8';ctx.fillRect(0,0,w,height);
      for(let j=0;j<2;j++){
        ctx.fillStyle=label;ctx.fillRect(j*240+5,8,230,height-16);
        ctx.textAlign='center';ctx.fillStyle='#fff6dc';
        ctx.font='900 56px sans-serif';ctx.fillText(brand,j*240+120,71,212);
        ctx.font='750 31px sans-serif';ctx.fillText(sub,j*240+120,117,194);
      }
    });
    cyl(bottles,lit(0xffffff,.63,{map:labelMap}),r*1.008,r*1.009,h*.28,x,tableY+h*.43,z,24);
    if(h>.12){
      for(let i=0;i<6;i++){
        const angle=-1+i*.39;
        orb(bottles,condensation,x+r*Math.sin(angle),tableY+h*(.14+i*.077),z+r*Math.cos(angle),
          .0036,.0056,.0036);
      }
    }
  }
  const bag=new THREE.Group();
  bag.position.set(.254,tableY,.655);bag.rotation.y=.24;
  bottles.add(bag);
  const canvas=lit(0xdad1b8,.82,{side:THREE.DoubleSide});
  const lining=lit(0xa69b84,.95);
  const bagProfile=new THREE.Shape();
  bagProfile.moveTo(-.090,0);
  bagProfile.lineTo(.090,0);bagProfile.quadraticCurveTo(.103,0,.105,.014);
  bagProfile.lineTo(.111,.151);bagProfile.quadraticCurveTo(.109,.157,.102,.157);
  bagProfile.quadraticCurveTo(0,.149,-.102,.157);bagProfile.quadraticCurveTo(-.109,.157,-.111,.151);
  bagProfile.lineTo(-.105,.014);bagProfile.quadraticCurveTo(-.103,0,-.090,0);
  const shape=new THREE.ExtrudeGeometry(bagProfile,{depth:.098,bevelEnabled:true,
    bevelSize:.004,bevelThickness:.003,bevelSegments:2,curveSegments:4});
  const tote=surface(bag,shape,canvas,0,.004,-.049);
  tote.castShadow=true;
  box(bag,lining,.194,.009,.077,0,.157,.001);
  for(const z of [-.048,.048]){
    const points=[[-.069,.13,z],[-.062,.20,z*.77],[0,.233,z*.51],[.061,.204,z*.77],[.070,.13,z]];
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    surface(bag,new THREE.TubeGeometry(curve,16,.0055,6,false),canvas,0,0,0);
  }
  const label=texture(304,130,(ctx,w,h)=>{
    ctx.fillStyle='#d5ccad';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#a94c47';ctx.fillRect(18,14,w-36,8);
    ctx.fillStyle='#45638d';ctx.fillRect(18,23,w-36,8);
    ctx.fillStyle='#cca660';ctx.fillRect(18,32,w-36,8);
    ctx.fillStyle='#32466b';ctx.font='900 45px sans-serif';ctx.textAlign='center';
    ctx.fillText('INI TOKO',w/2,88);
  });
  plane(bag,lit(0xffffff,.9,{map:label}),.133,.058,0,.082,.062);
  batch(bottles);
}

function bloomTexture(){
  return texture(96,96,(ctx,w,h)=>{
    const spread=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.5);
    spread.addColorStop(0,'#ffffffee');spread.addColorStop(.24,'#ffffff77');
    spread.addColorStop(.63,'#ffffff24');spread.addColorStop(1,'#ffffff00');
    ctx.fillStyle=spread;ctx.fillRect(0,0,w,h);
  });
}
function bloom(root,map,color,x,y,z,r,opacity){
  const material=new THREE.SpriteMaterial({map,color,transparent:true,opacity,
    depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const sprite=new THREE.Sprite(material);
  sprite.position.set(x,y,z);
  sprite.scale.set(r,r,1);
  root.add(sprite);
  return sprite;
}

function lighting(root,glow){
  const fixtures=new THREE.Group();
  fixtures.name='Warm Street Lamps and Cool Entrance Light';
  root.add(fixtures);
  const metal=lit(0x464f5c,.59,{metalness:.25});
  const white=flat(0xfff9ea,{toneMapped:false});
  const amber=flat(0xffd695,{toneMapped:false});
  const lightSpill=flat(0xf7c583,{...decal,map:glow,transparent:true,opacity:.18,
    blending:THREE.AdditiveBlending});
  for(const [x,z] of [[-5.01,5.03],[4.35,2.15]]){
    cyl(fixtures,metal,.032,.049,3.11,x,asphaltY+1.555,z,12);
    cyl(fixtures,metal,.088,.102,.24,x,asphaltY+.12,z,12);
    const inward=Math.sign(x)*-.54;
    box(fixtures,metal,.59,.048,.051,x+inward*.48,2.97,z);
    box(fixtures,metal,.29,.067,.166,x+inward,2.958,z);
    box(fixtures,amber,.228,.024,.104,x+inward,2.906,z);
    bloom(fixtures,glow,0xffbf72,x+inward,2.892,z,.45,.39);
    horizontalMark(fixtures,lightSpill,2.42,2.02,x+inward,asphaltY,z);
    const point=new THREE.PointLight(0xffb674,7.7,7.4,2);
    point.position.set(x+inward,2.89,z);
    fixtures.add(point);
  }
  for(const x of [-4.5,-2.02,0,2.58,4.53]){
    box(fixtures,metal,.40,.05,.169,x,3.233,-.994);
    box(fixtures,white,.35,.015,.127,x,3.203,-.98);
  }
  const entranceLight=new THREE.PointLight(0xd5eeff,6.5,5.2,2);
  entranceLight.position.set(-2.02,3.07,-1.08);
  fixtures.add(entranceLight);
  const terraceLight=new THREE.PointLight(0xd6e7ff,5.7,5.1,2);
  terraceLight.position.set(2.58,3.11,-1.04);
  fixtures.add(terraceLight);
  batch(fixtures);
}

function peopleMaterials(reflection){
  return {
    skin:lit(0xad7658,.72), boot:lit(0x242933,.58),
    pants:lit(0x323c48,.84), shirt:lit(0x394854,.72),
    helmet:lit(0x566473,.37,{envMap:reflection,envMapIntensity:.35}),
    visor:lit(0x263849,.24,{envMap:reflection,envMapIntensity:.70}),
    vest:lit(0xe69738,.67,{emissive:0x58391b,emissiveIntensity:.22}),
    stripes:lit(0xe7e9cc,.56,{emissive:0xe1daac,emissiveIntensity:.21}),
  };
}
function scooter(root,color,reflection,glow,active=false){
  const body=new THREE.Group();
  root.add(body);
  const rubber=lit(0x252933,.78);
  const alloy=lit(0x9fa8af,.37,{metalness:.59,envMap:reflection,envMapIntensity:.34});
  const black=lit(0x2a333c,.61);
  const paint=lit(color,.47,{envMap:reflection,envMapIntensity:.46});
  const seat=lit(0x322d32,.75);
  let lights=null;
  const lens=lit(0xcec7b0,.31,{envMap:reflection,envMapIntensity:.44});
  const rear=lit(0x913e36,.36,{emissive:0x6b2323,emissiveIntensity:.26});

  for(const z of [-.352,.333]){
    const tire=cyl(body,rubber,.129,.129,.078,0,.129,z,16);
    tire.rotation.z=Math.PI/2;
    const hub=cyl(body,alloy,.078,.078,.081,0,.129,z,14);
    hub.rotation.z=Math.PI/2;
  }
  orb(body,paint,0,.279,-.181,.119,.130,.277);
  const tail=box(body,black,.106,.042,.234,0,.206,-.332);
  tail.rotation.x=-.14;
  orb(body,paint,0,.347,.236,.097,.170,.107);
  orb(body,paint,0,.203,.321,.092,.036,.143);
  orb(body,seat,0,.442,-.145,.113,.047,.242);
  box(body,black,.192,.047,.259,0,.219,.064);
  for(const x of [-.046,.046]){
    beam(body,alloy,[x,.151,.332],[x,.486,.224],.014);
    beam(body,black,[x,.150,-.346],[x,.290,-.270],.018);
  }
  beam(body,alloy,[0,.343,.202],[0,.605,.158],.022);
  beam(body,black,[-.193,.599,.154],[.193,.599,.154],.019);
  for(const x of [-.178,.178]){
    beam(body,black,[x,.6,.16],[x*1.03,.655,.178],.008,6);
    orb(body,alloy,x*1.03,.668,.182,.041,.021,.019);
  }
  orb(body,lens,0,.490,.277,.069,.036,.018);
  orb(body,rear,0,.355,-.43,.073,.026,.011);
  if(active){
    lights=new THREE.Group();
    lights.name='Departure Headlight and Taillight';
    const head=orb(lights,flat(0xfff2d0,{toneMapped:false}),0,.49,.295,.063,.031,.009);
    head.name='Departure Headlight';
    const tail=orb(lights,flat(0xff3829,{toneMapped:false}),0,.354,-.441,.068,.018,.008);
    tail.name='Departure Taillight';
    bloom(lights,glow,0xffdb9c,0,.487,.320,.322,.58);
    bloom(lights,glow,0xfb3828,0,.352,-.45,.246,.56);
    const pool=flat(0xffd28f,{...decal,map:glow,transparent:true,opacity:.42,
      blending:THREE.AdditiveBlending,toneMapped:false});
    horizontalMark(lights,pool,.69,1.83,0,.005,1.08);
    root.add(lights);
    lights.visible=false;
  }else{
    beam(body,black,[-.067,.221,-.08],[-.161,.008,-.131],.011,7);
  }
  // The broad body receives the main soft key shadow and the wheels stay visible on the asphalt.
  body.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  batch(body);
  return lights;
}

function rider(root,m){
  const driver=new THREE.Group();
  driver.name='Helmeted Rider';
  root.add(driver);
  const torso=orb(driver,m.shirt,0,.641,-.16,.132,.207,.117);
  torso.rotation.x=-.31;
  orb(driver,m.pants,0,.477,-.141,.126,.079,.13);
  orb(driver,m.helmet,0,.885,-.096,.113,.125,.117);
  orb(driver,m.visor,0,.901,-.021,.105,.065,.059);
  for(const side of [-1,1]){
    beam(driver,m.shirt,[side*.106,.777,-.147],[side*.145,.64,.008],.035);
    beam(driver,m.shirt,[side*.145,.64,.008],[side*.166,.599,.160],.029);
    orb(driver,m.boot,side*.166,.598,.175,.035,.023,.027);
  }
  const legs=[];
  for(const side of [-1,1]){
    beam(driver,m.pants,[side*.086,.514,-.143],[side*.116,.324,.052],.042);
    const lower=new THREE.Group();
    lower.position.set(side*.116,.324,.052);
    driver.add(lower);
    beam(lower,m.pants,[0,0,0],[side*.059,-.263,.008],.035);
    box(lower,m.boot,.086,.054,.142,side*.062,-.277,.039);
    legs.push({lower,side});
  }
  return function moveRider(time,phase){
    const stepMotion=Math.sin(time*TAU*.96);
    for(const {lower,side} of legs){
      const plant=.15*Math.max(0,side*stepMotion)*(1-phase);
      lower.rotation.x=phase*.87+plant;
      lower.rotation.z=side*(.08-phase*.22);
    }
  };
}

function attendant(reflection){
  const m=peopleMaterials(reflection);
  const root=new THREE.Group();
  root.name='Parking Attendant';
  root.position.set(-1.985,asphaltY,3.88);
  root.rotation.y=-.85;
  root.scale.setScalar(1.2);
  const body=new THREE.Group();
  root.add(body);
  orb(body,m.shirt,0,.939,0,.147,.242,.099);
  const vest=orb(body,m.vest,0,.954,.017,.151,.202,.107);
  vest.name='Reflective Vest';
  for(const y of [.862,.923]){
    box(body,m.stripes,.251,.035,.008,0,y,.110);
    box(body,m.stripes,.224,.032,.008,0,y,-.101);
    for(const x of [-.139,.139]){
      box(body,m.stripes,.009,.033,.128,x,y,.004);
    }
  }
  for(const x of [-.075,.075]){
    const mark=box(body,m.stripes,.027,.141,.009,x,1.06,.100);
    mark.rotation.x=-.15;
  }
  box(body,m.shirt,.014,.335,.012,0,.946,.121);
  orb(body,m.pants,0,.704,-.005,.141,.091,.097);
  for(const side of [-1,1]){
    beam(body,m.pants,[side*.068,.709,0],[side*.092,.384,.017],.050);
    beam(body,m.pants,[side*.092,.39,.017],[side*.109,.095,-.006],.042);
    orb(body,m.boot,side*.113,.052,.038,.059,.046,.096);
  }
  cyl(body,m.skin,.032,.036,.083,0,1.164,0,12);
  orb(body,m.skin,0,1.292,.019,.093,.12,.090);
  orb(body,m.skin,0,1.281,.100,.024,.031,.021);
  const cap=lit(0x28394a,.59);
  const peak=lit(0x384452,.61);
  orb(body,cap,0,1.382,-.008,.102,.053,.099);
  orb(body,peak,0,1.368,.071,.102,.012,.088);
  orb(body,m.stripes,0,1.393,.087,.027,.016,.005);
  const limbs=new THREE.Group();
  body.add(limbs);
  beam(limbs,m.shirt,[.13,1.087,0],[.176,.893,.013],.035);
  beam(limbs,m.skin,[.176,.893,.013],[.181,.733,.038],.027);
  orb(limbs,m.skin,.183,.705,.041,.032,.04,.025);
  const arm=new THREE.Group();
  arm.name='Attendant Guide Arm';
  arm.position.set(-.134,1.087,0);
  beam(arm,m.shirt,[0,0,0],[-.035,-.154,0],.035);
  const forearm=new THREE.Group();
  forearm.position.set(-.035,-.154,0);
  beam(forearm,m.skin,[0,0,0],[-.008,-.152,.004],.026);
  orb(forearm,m.skin,-.012,-.177,.007,.035,.039,.025);
  arm.add(forearm);
  batch(limbs);
  batch(forearm);
  batch(body);
  // Reattach the independently articulated right arm after batching the torso.
  body.add(arm);
  return {
    root,
    update(time,beat){
      const cue=1-ease((beat-2.0)/.79);
      const wave=Math.sin(time*TAU*1.56);
      const activity=.72+.28*ease(beat/.28);
      body.rotation.z=.022*Math.sin(time*TAU*.49)+cue*.031;
      body.rotation.y=.041*Math.sin(time*TAU*.37);
      arm.rotation.z=-.16-cue*activity*(1.23+.30*wave);
      arm.rotation.x=-.09-cue*.33;
      forearm.rotation.z=.18+cue*(.57+.38*Math.sin(time*TAU*1.56+.58));
      forearm.rotation.x=-cue*.25;
    }
  };
}

function passingTraffic(road,glow){
  const carGlass=lit(0x25394c,.47);
  const tires=lit(0x222932,.85);
  const chrome=lit(0x576371,.47);
  const lightFront=flat(0xffefcf,{toneMapped:false});
  const lightTail=flat(0xf44738,{toneMapped:false});

  function hatchback(color){
    const car=new THREE.Group();
    const paint=lit(color,.56);
    orb(car,paint,0,.288,0,.281,.173,.711);
    box(car,paint,.504,.144,1.18,0,.214,0);
    orb(car,carGlass,0,.442,-.078,.248,.155,.368);
    for(const x of [-.22,.22]){
      for(const z of [-.425,.402]){
        const wheel=cyl(car,tires,.119,.119,.093,x,.119,z,13);
        wheel.rotation.z=Math.PI/2;
        const rim=cyl(car,chrome,.068,.068,.099,x,.119,z,11);
        rim.rotation.z=Math.PI/2;
      }
      orb(car,lightFront,x*.96,.30,.583,.052,.034,.048);
      orb(car,lightTail,x*.96,.274,-.612,.055,.031,.046);
      bloom(car,glow,0xffd290,x*.96,.3,.622,.233,.45);
      bloom(car,glow,0xfb392d,x*.96,.274,-.638,.180,.40);
    }
    batch(car);
    return car;
  }

  const flow=[
    {node:hatchback(0x405260),lane:8.02,start:-10.96,speed:1.65,scale:1.64},
    {node:hatchback(0x5a525c),lane:9.89,start:11.71,speed:-1.91,scale:1.60},
  ];
  for(const [i,{node,speed,lane,scale}] of flow.entries()){
    node.name='Passing Vehicle '+(i+1);
    node.position.y=asphaltY;
    node.position.z=lane;
    node.rotation.y=Math.sign(speed)*Math.PI/2;
    node.scale.setScalar(scale);
    road.add(node);
  }
  return function updateTraffic(time){
    for(const {node,start,speed} of flow){
      const span=Math.abs(speed)*14;
      node.position.x=((start+time*speed+span/2)%span+span)%span-span/2;
      node.visible=Math.abs(node.position.x)<10.6;
    }
  };
}

function surrounding(root){
  const backdrop=new THREE.Group();
  backdrop.name='Neighborhood Silhouette';
  root.add(backdrop);
  const noise=random(6012);
  const slate=flat(0x202d3b);
  const shade=flat(0x172535);
  const fence=flat(0x4a5b69);
  const window=[flat(0x637a8f),flat(0x899094),flat(0xb49b77)];
  const curb=lit(0x535a60,.81);
  for(const x of [-5.95,5.95]) box(backdrop,curb,.15,.126,4.45,x,-.077,-.89);
  for(let i=0;i<12;i++){
    const x=-9.13+i*1.62;
    const z=-7.28-noise()*2.6;
    const height=3.18+noise()*3.5;
    const width=1+noise()*.73;
    box(backdrop,i%2?slate:shade,width,height,1.82,x,height/2,z);
    for(let row=.68;row<height-.32;row+=.34){
      for(let off=-.34;off<.42;off+=.248){
        if(noise()<.62) continue;
        box(backdrop,window[Math.floor(noise()*window.length)],.112,.095,.021,x+off,row,z+.915);
      }
    }
  }
  for(const x of [-5.91,5.91]){
    for(const z of [-2.61,-.24]){
      box(backdrop,fence,.054,.30,.054,x,.03,z);
    }
  }
  batch(backdrop);
}

export function createMinimarket(reflection=null){
  const root=new THREE.Group();
  root.name='Minimarket Terrace and Lot';
  const road=new THREE.Group();
  road.name='Minimarket Adjacent Road';
  root.add(road);
  const fixed=new THREE.Group();
  root.add(fixed);
  const glow=bloomTexture();
  ground(fixed,road,reflection);
  shop(fixed,reflection);
  bottleTable(fixed,reflection);
  lighting(fixed,glow);
  surrounding(fixed);

  const parked=[
    {x:-4.87,z:2.078,yaw:-3.139,color:0x48617a},
    {x:-4.046,z:2.11,yaw:3.134,color:0x996656},
    {x:-1.92,z:2.44,yaw:2.96,color:0x625a7b},
  ];
  for(const [i,park] of parked.entries()){
    const bike=new THREE.Group();
    bike.name='Parked Motorcycle '+(i+1);
    bike.position.set(park.x,asphaltY,park.z);
    bike.rotation.y=park.yaw;
    bike.scale.set(1.64,1.60,2.02);
    scooter(bike,park.color,reflection,glow);
    root.add(bike);
  }
  batch(fixed);

  const guide=attendant(reflection);
  root.add(guide.root);
  const departure=new THREE.Group();
  departure.name='Departing Motorcycle';
  departure.scale.set(1.64,1.60,2.02);
  const lights=scooter(departure,0x557768,reflection,glow,true);
  const moveRider=rider(departure,peopleMaterials(reflection));
  root.add(departure);
  const updateTraffic=passingTraffic(road);

  function update(time){
    const beat=((time%14)+14)%14;
    const reversing=beat<1.8;
    const departProgress=clamp((beat-1.8)/4);
    const roll=ease(beat/1.8);
    const advance=departProgress*departProgress*(1.6-.6*departProgress);
    departure.visible=beat<5.8;
    lights.visible=!reversing&&departure.visible;
    if(reversing){
      // Clear the adjacent parked scooters before swinging across the aisle.
      const turn=ease((roll-.68)/.32);
      departure.position.set(-3.243+.153*roll*roll,asphaltY,2.44+2.16*roll);
      departure.rotation.set(0,-3.124+1.574*turn,.028*Math.sin(roll*Math.PI));
    }else{
      const laneProgress=clamp((departProgress-.05)/.84);
      const laneDistance=8.02-4.60;
      const z=4.60+laneDistance*ease(laneProgress);
      const dx=-5.82*(3.2*departProgress-1.8*departProgress*departProgress);
      const dz=laneDistance*6*laneProgress*(1-laneProgress)/.84;
      const yaw=departProgress>0?Math.atan2(dx,dz)+(Math.PI/2-1.55)*(1-ease(departProgress/.05)):-1.55;
      departure.position.set(-3.09-5.82*advance,asphaltY,z);
      departure.rotation.set(0,yaw,-.048*Math.sin(departProgress*Math.PI));
    }
    moveRider(beat,ease(departProgress/.21));
    guide.update(time,beat);
    updateTraffic(time);
  }
  update(0);
  return {root,update,road};
}
