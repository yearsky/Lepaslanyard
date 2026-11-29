import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';

export const lobbyCast = {
  arif: {x:-.65,z:.18,yaw:.15},
  damar: {x:0,z:-.04,yaw:.02},
  bima: {x:.66,z:.15,yaw:-.19},
};

const BACK=-1.59;
const LEFT=-2.22;
const WALL_HEIGHT=3.17;
const TOP=3.18;

const lit=(color,roughness=.65,extra={})=>new THREE.MeshStandardMaterial({color,roughness,...extra});
const flat=(color,extra={})=>new THREE.MeshBasicMaterial({color,...extra});
const filament=flat(0xffe3bc,{toneMapped:false});
const softOverlay={transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1};

function random(seed){
  let state=seed;
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}
function surface(root,geo,mat,x,y,z,name=''){
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name=name;
  mesh.position.set(x,y,z);
  root.add(mesh);
  return mesh;
}
function box(root,mat,w,h,d,x,y,z,name){
  return surface(root,new THREE.BoxGeometry(w,h,d),mat,x,y,z,name);
}
function plane(root,mat,w,h,x,y,z,name){
  return surface(root,new THREE.PlaneGeometry(w,h),mat,x,y,z,name);
}
function cylinder(root,mat,a,b,h,x,y,z,n=20){
  return surface(root,new THREE.CylinderGeometry(a,b,h,n),mat,x,y,z);
}
function tube(root,mat,points,r,n=16){
  const curve=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)));
  return surface(root,new THREE.TubeGeometry(curve,n,r,6,false),mat,0,0,0);
}

function texture(w,h,draw){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function batchStatic(root){
  root.updateWorldMatrix(true,true);
  const matrixInverse=root.matrixWorld.clone().invert();
  const groups=new Map();
  root.traverse(node=>{
    if(!node.isMesh||node.name||node.material.transparent||Array.isArray(node.material)) return;
    const key=[node.material.uuid,node.castShadow,node.receiveShadow,Boolean(node.geometry.index),
      Object.keys(node.geometry.attributes).sort().join('/')].join(':');
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(node);
  });
  for(const models of groups.values()){
    if(models.length<2) continue;
    const geometries=models.map(part=>part.geometry.clone().applyMatrix4(matrixInverse.clone().multiply(part.matrixWorld)));
    const result=mergeGeometries(geometries);
    geometries.forEach(geo=>geo.dispose());
    if(!result) continue;
    const mesh=new THREE.Mesh(result,models[0].material);
    mesh.castShadow=models[0].castShadow;mesh.receiveShadow=models[0].receiveShadow;
    root.add(mesh);
    models.forEach(part=>part.removeFromParent());
  }
}

function graniteMap(tiled,seed){
  return texture(512,512,(ctx,w,h)=>{
    const noise=random(seed);
    ctx.fillStyle=tiled?'#a29c94':'#b7aca0';ctx.fillRect(0,0,w,h);
    if(tiled) {
      ctx.fillStyle='#77716d';ctx.fillRect(0,0,2,h);ctx.fillRect(0,0,w,2);
      ctx.fillStyle='#e1d0bf';ctx.fillRect(2,3,1,h-4);ctx.fillRect(4,2,w-5,1);
    }
    for(let i=0;i<155;i++){
      const x=(w-10)*noise()+5,y=(h-10)*noise()+5,r=9+noise()*63;
      const spot=ctx.createRadialGradient(x,y,0,x,y,r);
      spot.addColorStop(0,i%2?'#776f6550':'#ddccbb51');
      spot.addColorStop(1,'#a79f9500');
      ctx.fillStyle=spot;
      ctx.fillRect(Math.max(3,x-r),Math.max(3,y-r),Math.min(w-4,x+r)-Math.max(3,x-r),
        Math.min(h-4,y+r)-Math.max(3,y-r));
    }
    for(let i=0;i<2800;i++){
      const x=3+noise()*(w-5),y=3+noise()*(h-5);
      ctx.fillStyle=i%2?'#635d513e':'#e6d9c747';
      ctx.fillRect(x,y,.6+noise()*1.8,.6+noise()*2);
    }
    for(let i=0;i<22;i++){
      const x=18+noise()*(w-57),y=20+noise()*(h-50),u=28+noise()*105;
      ctx.strokeStyle=i%3?'#70686220':'#f6e8d638';
      ctx.lineWidth=.42+noise()*1.20;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+u*.37,y-9,x+u*.64,y-12,x+u,y-16);
      ctx.stroke();
    }
  });
}

function woodMap(){
  return texture(384,768,(ctx,w,h)=>{
    const noise=random(118);
    const grad=ctx.createLinearGradient(0,0,w,0);
    grad.addColorStop(0,'#775441');grad.addColorStop(.52,'#9f7658');grad.addColorStop(1,'#846346');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    for(let i=0;i<580;i++){
      const x=noise()*w,y=noise()*h,length=90+noise()*540;
      ctx.strokeStyle=i%4?'#49302120':'#efc29b28';
      ctx.lineWidth=.4+noise()*1.4;
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.bezierCurveTo(x-3,y+length*.35,x+4,y+length*.6,x+noise()*4-2,y+length);
      ctx.stroke();
    }
  });
}

function brushedSteelMap(){
  return texture(384,640,(ctx,w,h)=>{
    const noise=random(61);
    const panel=ctx.createLinearGradient(0,0,w,0);
    panel.addColorStop(0,'#969998');panel.addColorStop(.22,'#d7d8d2');panel.addColorStop(.53,'#b8bbb6');
    panel.addColorStop(.75,'#c4c5bf');panel.addColorStop(1,'#818a8b');
    ctx.fillStyle=panel;ctx.fillRect(0,0,w,h);
    for(let i=0;i<1450;i++){
      ctx.fillStyle=i%3?'#353a3616':'#fffaf221';
      const x=noise()*w,y=noise()*h;
      ctx.fillRect(x,y,.45+noise()*.8,.24*h+noise()*.76*h);
    }
  });
}

function floorAndWall(root,reflection){
  const tiles=graniteMap(true,521);
  tiles.wrapS=tiles.wrapT=THREE.RepeatWrapping;
  tiles.repeat.set(4.6,6.4);
  const stone=lit(0xf0e8df,.29,{map:tiles,envMap:reflection,envMapIntensity:.51,metalness:.09});
  const floor=plane(root,stone,5.7,8.08,0,0,2.2,'Polished Granite Lobby Floor');
  floor.rotation.x=-Math.PI/2;
  floor.receiveShadow=true;

  const backfill=lit(0x9a9189,.68);
  const joints=lit(0x6a6059,.76);
  const marble=lit(0xd5ccc5,.49,{map:graniteMap(false,197),envMap:reflection,envMapIntensity:.22});
  const timbers=lit(0xc7aa8c,.57,{map:woodMap()});
  const gap=lit(0x504136,.76);
  const ceiling=lit(0xebe0cc,.79);
  const trim=lit(0x7c695c,.54,{metalness:.21,envMap:reflection,envMapIntensity:.27});

  box(root,backfill,4.77,WALL_HEIGHT,.166,.043,WALL_HEIGHT/2,BACK-.095);
  const slabs=[
    [-1.50,.097],[-1.33,.234],[-.76,1.102],[0,.407],[.76,1.102],[1.46,.260],
  ];
  for(const [x,w] of slabs){
    for(const [y,h] of [[.43,.851],[1.295,.861],[2.16,.861],[2.953,.433]]){
      box(root,marble,w-.004,h-.009,.027,x,y,BACK+.009);
    }
  }
  for(const [i,x] of [-1.40,1.59,2.28].entries()){
    const w=i===0?.047:i===1?.058:.075;
    box(root,gap,w,3.15,.036,x,1.579,BACK+.002);
  }
  box(root,trim,3.11,.088,.024,.041,.044,BACK+.028);
  box(root,gap,.706,WALL_HEIGHT,.055,1.943,WALL_HEIGHT/2,BACK+.035);
  for(let i=0;i<11;i++){
    box(root,timbers,.057,3.15,.021,1.615+i*.064,1.581,BACK+.078+(i%2)*.009);
  }
  box(root,gap,.218,3.15,.025,0,1.58,BACK+.039);
  for(const x of [-.081,-.027,.027,.081]){
    box(root,timbers,.046,3.15,.014,x,1.58,BACK+.061);
  }
  for(const z of [-.86,.55,1.96,3.37,4.78]){
    box(root,marble,.102,3.16,1.408,2.29,1.58,z);
    box(root,joints,.006,.088,1.403,2.236,.044,z);
  }

  box(root,ceiling,4.7,.104,6.14,.026,TOP+.052,1.473,'Office Lobby Ceiling');
  for(const z of [-1.35,.29,1.92,3.56]){
    box(root,trim,4.51,.032,.021,.018,TOP-.017,z);
    box(root,filament,3.69,.006,.011,.02,TOP-.035,z+.022);
  }
  for(const x of [-.76,.76]){
    box(root,trim,1.19,.058,.078,x,2.912,BACK+.072);
    box(root,filament,1.126,.005,.021,x,2.881,BACK+.086);
  }
}

function skylineMap(){
  return texture(1330,650,(ctx,w,h)=>{
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#b8b9b4');sky.addColorStop(.37,'#e5c8a6');
    sky.addColorStop(.58,'#ffcb93');sky.addColorStop(.75,'#f6b37f');sky.addColorStop(1,'#968078');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    const sunX=w*.328,sunY=h*.544;
    const glow=ctx.createRadialGradient(sunX,sunY,9,sunX,sunY,h*.37);
    glow.addColorStop(0,'#fff4c9f4');glow.addColorStop(.26,'#ffe4a5c2');
    glow.addColorStop(.65,'#ffd99842');glow.addColorStop(1,'#ffd99800');
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#fff0c7';ctx.beginPath();ctx.arc(sunX,sunY,h*.040,0,Math.PI*2);ctx.fill();
    const noise=random(4059);
    for(let i=0;i<23;i++){
      const x=noise()*w,y=h*(.13+.42*noise()),rx=30+noise()*195,ry=5+noise()*13;
      ctx.fillStyle=i%4?'#f6dfb727':'#e8ac8325';
      ctx.beginPath();ctx.ellipse(x,y,rx,ry,-.025,0,Math.PI*2);ctx.fill();
    }
    const colors=['#ad9487','#8e7d73','#786e6d'];
    for(let row=0;row<3;row++){
      const base=h*(.82+row*.09);
      for(let x=-30;x<w;){
        const towerW=44+noise()*78, towerH=(28+noise()*87)*(1+row*.34);
        const y=base-towerH;
        ctx.fillStyle=colors[row];ctx.fillRect(x,y,towerW,towerH);
        if(noise()<.4) ctx.fillRect(x+towerW*.12,y-10-noise()*12,towerW*.76,19);
        for(let xx=x+6;xx<x+towerW-5;xx+=10){
          for(let yy=y+10;yy<base-6;yy+=10){
            if(noise()>.51){ctx.fillStyle=row===0?'#e8b69838':'#e3b79863';ctx.fillRect(xx,yy,4,4);}
          }
        }
        x+=towerW+7+noise()*24;
      }
    }
    const haze=ctx.createLinearGradient(0,h*.56,0,h);
    haze.addColorStop(0,'#f9c69700');haze.addColorStop(.7,'#f9c69742');haze.addColorStop(1,'#e8ac7e59');
    ctx.fillStyle=haze;ctx.fillRect(0,h*.56,w,h*.44);
  });
}

function sunOnGraniteMap(){
  return texture(520,410,(ctx,w,h)=>{
    const shade=ctx.createLinearGradient(0,0,w,0);
    shade.addColorStop(0,'#ffcb7a00');shade.addColorStop(.12,'#ffcf82a9');
    shade.addColorStop(.48,'#ffe2a78a');shade.addColorStop(.85,'#ffd69433');shade.addColorStop(1,'#ffdc9700');
    ctx.fillStyle=shade;
    for(const [y,depth] of [[12,.27],[146,.264],[281,.270]]){
      ctx.beginPath();
      ctx.moveTo(0,y+10);ctx.lineTo(w*.92,y-depth*73);
      ctx.lineTo(w,Math.min(h,y+depth*h*.91));ctx.lineTo(0,y+depth*h);
      ctx.closePath();ctx.fill();
    }
    ctx.globalCompositeOperation='destination-in';
    const fade=ctx.createLinearGradient(0,0,0,h);
    fade.addColorStop(0,'#ffffff00');fade.addColorStop(.12,'#ffffffdf');fade.addColorStop(.87,'#ffffffec');fade.addColorStop(1,'#ffffff00');
    ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);
  });
}

function leftWindows(root,reflection){
  const group=new THREE.Group();
  group.name='Golden-hour Left Glass Window';
  root.add(group);
  const view=flat(0xffffff,{map:skylineMap(),toneMapped:false,fog:false});
  const frame=lit(0x746a63,.39,{metalness:.35,envMap:reflection,envMapIntensity:.23});
  const sill=lit(0xd0b498,.46);
  const glass=lit(0xf7d5a4,.30,{...softOverlay,opacity:.13,envMap:reflection,envMapIntensity:.31,metalness:.26});
  const reflectionStripe=flat(0xffedc9,{...softOverlay,opacity:.16});
  const pane=plane(group,view,6.19,3.11,LEFT,1.583,1.54);
  pane.rotation.y=Math.PI/2;
  const sheen=plane(group,glass,6.19,3.11,LEFT+.004,1.583,1.54);
  sheen.rotation.y=Math.PI/2;
  sheen.renderOrder=1;

  // Front-facing return beside Lift A keeps the glass edge visible in portrait shots.
  plane(group,view,.753,3.048,-1.827,1.561,BACK+.044);
  const corner=plane(group,glass,.753,3.048,-1.827,1.561,BACK+.049);
  corner.renderOrder=1;
  for(const x of [LEFT,-1.443]){
    box(group,frame,.041,3.117,.064,x,1.575,BACK+.048);
  }
  for(const z of [-1.55,-.48,.78,2.14,3.48,4.60]){
    box(group,frame,.045,3.153,.045,LEFT+.020,1.577,z);
  }
  for(const y of [.064,1.09,3.127]){
    box(group,frame,.053,.047,6.194,LEFT+.017,y,1.534);
    box(group,frame,.755,.046,.042,-1.83,y,BACK+.060);
  }
  box(group,sill,.171,.103,6.193,LEFT+.013,.051,1.54);
  for(const x of [-2.03,-1.665]){
    const stripe=plane(group,reflectionStripe,.014,2.89,x,1.59,BACK+.053);
    stripe.rotation.z=.063;
    stripe.renderOrder=2;
  }

  const patch=plane(root,flat(0xffffff,{...softOverlay,map:sunOnGraniteMap(),opacity:.32,
    blending:THREE.AdditiveBlending,toneMapped:false}),3.79,4.51,-.39,.001,.62,'Golden Light across Granite');
  patch.rotation.x=-Math.PI/2;
  patch.rotateZ(-.18);
  patch.renderOrder=2;
  const warm=new THREE.DirectionalLight(0xffbf80,.62);
  warm.position.set(-3.85,2.17,.92);
  warm.target.position.set(.13,.70,-.06);
  group.add(warm,warm.target);
}

function indicatorTextures(){
  const numbers=new Map();
  return function face(value){
    if(!numbers.has(value)){
      numbers.set(value,texture(256,110,(ctx,w,h)=>{
        ctx.fillStyle='#252323';ctx.fillRect(0,0,w,h);
        const fill=ctx.createLinearGradient(0,0,0,h);
        fill.addColorStop(0,'#292428');fill.addColorStop(.61,'#130f11');fill.addColorStop(1,'#1d1719');
        ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(2,2,w-4,h-4,9);ctx.fill();
        ctx.strokeStyle='#ff974b27';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(3,3,w-6,h-6,7);ctx.stroke();
        ctx.font='800 78px monospace';ctx.fillStyle='#ff9c50';
        ctx.shadowColor='#fa702f';ctx.shadowBlur=9;
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(String(value),108,57);
        ctx.lineWidth=7;
        ctx.strokeStyle='#ff9c50';ctx.lineCap='round';ctx.lineJoin='round';
        if(value!=='G'){
          ctx.beginPath();ctx.moveTo(198,35);ctx.lineTo(198,74);
          ctx.moveTo(182,57);ctx.lineTo(198,74);ctx.lineTo(214,57);ctx.stroke();
        }
      }));
    }
    return numbers.get(value);
  };
}

function elevatorPair(root,reflection){
  const group=new THREE.Group();
  group.name='Twin Elevator Doors';
  root.add(group);
  const recess=lit(0x444444,.70);
  const blade=lit(0x8e8980,.33,{metalness:.65,envMap:reflection,envMapIntensity:.87});
  const sill=lit(0xad9e89,.43,{metalness:.38,envMap:reflection,envMapIntensity:.49});
  const steel=lit(0xdbdfdf,.34,{map:brushedSteelMap(),metalness:.57,envMap:reflection,envMapIntensity:.96});
  const satin=lit(0xcbd1d1,.39,{map:steel.map,metalness:.56,envMap:reflection,envMapIntensity:.97});
  const plate=lit(0x333338,.44,{metalness:.32,envMap:reflection,envMapIntensity:.29});
  const signal=flat(0xff9745,{toneMapped:false});
  const signalCenter=flat(0x8e472f,{toneMapped:false});
  const read=indicatorTextures();

  const updater=[];
  for(const [index,x] of [-.76,.76].entries()){
    const name=index===0?'A':'B';
    const doorZ=-1.508;
    box(group,recess,1.21,2.32,.105,x,1.162,doorZ-.072);
    box(group,steel,.527,2.214,.048,x-.270,1.129,doorZ);
    box(group,satin,.527,2.214,.048,x+.270,1.129,doorZ);
    for(const sign of [-1,1]){
      const frame=x+sign*.555;
      box(group,recess,.062,2.309,.080,frame,1.158,doorZ+.039);
      box(group,blade,.041,2.298,.082,frame,1.153,doorZ+.054);
      box(group,sill,.013,2.27,.018,frame-sign*.017,1.151,doorZ+.091);
    }
    box(group,blade,1.166,.070,.089,x,2.269,doorZ+.053);
    box(group,sill,1.092,.018,.104,x,.009,doorZ+.086);
    box(group,recess,1.071,.014,.015,x,.023,doorZ+.109);

    const shell=box(group,plate,.449,.174,.044,x,2.532,BACK+.050);
    shell.name='Lift '+name+' Indicator Housing';
    const screen=flat(0xffffff,{map:read(12),toneMapped:false});
    const display=plane(group,screen,.399,.145,x,2.532,BACK+.075,'Lift '+name+' Floor Indicator');
    display.userData.floor=12;
    const desc=texture(224,76,(ctx,w,h)=>{
      ctx.fillStyle='#77695d';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#f7dfbe';ctx.font='700 38px sans-serif';
      ctx.textAlign='center';ctx.fillText('LIFT '+name,w/2,54);
    });
    plane(group,flat(0xffffff,{map:desc}),.177,.060,x,2.418,BACK+.061);
    const callX=index===0?-1.377:1.433;
    box(group,blade,.090,.221,.044,callX,1.189,BACK+.062);
    box(group,plate,.070,.197,.014,callX,1.191,BACK+.091);
    const call=cylinder(group,signal,.022,.022,.010,callX,1.183,BACK+.103,24);
    call.rotation.x=Math.PI/2;
    call.name='Lift '+name+' Orange Call Button';
    cylinder(group,signalCenter,.014,.014,.006,callX,1.183,BACK+.110,20).rotation.x=Math.PI/2;
    const arrow=plane(group,signal,.012,.012,callX,1.183,BACK+.114);
    arrow.rotation.z=Math.PI/4;

    updater.push(time=>{
      const position=Math.max(0,time-index*.39);
      const n=12-Math.floor(position/1.82);
      const current=n>0?n:'G';
      if(display.userData.floor!==current){
        display.userData.floor=current;
        screen.map=read(current);
      }
    });
  }

  return time=>updater.forEach(update=>update(time));
}

function officeDetails(root,reflection){
  const props=new THREE.Group();
  props.name='Office Lobby Details';
  root.add(props);

  const plate=lit(0x41413e,.46,{metalness:.33,envMap:reflection,envMapIntensity:.21});
  const brushed=lit(0xa39283,.45,{metalness:.25,envMap:reflection,envMapIntensity:.32});
  const sign=texture(460,388,(ctx,w,h)=>{
    ctx.fillStyle='#353b3d';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#c8b793';ctx.lineWidth=5;ctx.strokeRect(10,10,w-20,h-20);
    ctx.fillStyle='#f3ddad';ctx.textAlign='left';ctx.font='800 82px sans-serif';
    ctx.fillText('LOBI',40,115);
    ctx.fillStyle='#d0b989';ctx.font='700 38px sans-serif';ctx.fillText('17.00',40,184);
    ctx.fillStyle='#d4c8b1';ctx.font='700 31px sans-serif';
    ctx.fillText('LIFT A  /  B',40,274);
    ctx.font='600 26px sans-serif';ctx.fillText('GEDUNG KANTOR',40,328);
  });
  box(props,plate,.334,.279,.035,1.94,2.108,BACK+.136);
  plane(props,flat(0xffffff,{map:sign}),.31,.258,1.94,2.108,BACK+.155);
  for(const [x,y] of [[1.798,2.012],[1.798,2.211],[2.082,2.012],[2.082,2.211]]){
    cylinder(props,brushed,.008,.008,.005,x,y,BACK+.16,12).rotation.x=Math.PI/2;
  }

  const pot=lit(0x777764,.74);
  const clay=lit(0x9b9680,.68);
  const earth=lit(0x534839,.9);
  const stem=lit(0x536338,.78);
  const branches=new THREE.Group();
  branches.name='Lobby Planter';
  branches.position.set(1.821,0,-.916);
  props.add(branches);
  const vessel=[ [.105,0],[.124,.026],[.147,.255],[.157,.278],[.151,.298],[.138,.299],[.128,.272] ];
  const vesselGeo=new THREE.LatheGeometry(vessel.map(([x,y])=>new THREE.Vector2(x,y)),22);
  surface(branches,vesselGeo,pot,0,0,0).castShadow=true;
  cylinder(branches,clay,.160,.152,.025,0,.279,0,22).castShadow=true;
  cylinder(branches,earth,.139,.123,.009,0,.255,0,22);

  const leaf= new THREE.Shape();
  leaf.moveTo(0,0);
  leaf.quadraticCurveTo(.080,.134,.036,.263);
  leaf.quadraticCurveTo(.018,.310,0,.329);
  leaf.quadraticCurveTo(-.051,.279,-.056,.171);
  leaf.quadraticCurveTo(-.063,.084,0,0);
  const blade = new THREE.ShapeGeometry(leaf,6);
  const foliage=[
    lit(0x556c49,.84,{side:THREE.DoubleSide}),lit(0x708655,.82,{side:THREE.DoubleSide}),
    lit(0x4b6345,.86,{side:THREE.DoubleSide}),
  ];
  for(const [i,unit] of [
    [-.04,.492,.03,-.29,.52],[-.11,.426,-.006,.69,1.05], [.042,.601,-.059,-.04,1.64],
    [.125,.453,.005,-.74,.37],[-.080,.579,.007,.45,.07],[.053,.427,.108,-.4,-.51],
    [-.098,.501,-.058,.58,2.19],[.074,.497,-.117,-.24,1.92],
  ].entries()){
    const [x,y,z,roll,angle]=unit;
    tube(branches,stem,[[0,.255,0],[x*.54,.33+(y-.392)*.27,z*.62],[x,y,z]],.0055,9);
    const frond=surface(branches,blade,foliage[i%3],x,y,z);
    frond.rotation.set(i%2?.32:-.18,angle,roll,'YXZ');
    frond.scale.set(1,1-i*.012,1);
    frond.castShadow=true;
  }
}

function roundedShape(width,height,r){
  const x=width/2,y=height/2;
  const shape=new THREE.Shape();
  shape.moveTo(-x+r,-y);
  shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r);
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);
  shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r);
  shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y);
  return shape;
}

function laptopBag(reflection){
  const bag=new THREE.Group();
  bag.name='Arif Laptop Bag';
  const fabricMap=texture(180,180,(ctx,w,h)=>{
    const rand=random(307);
    ctx.fillStyle='#414246';ctx.fillRect(0,0,w,h);
    for(let i=0;i<2400;i++){
      ctx.fillStyle=i%2?'#c2bbc018':'#0c101926';
      ctx.fillRect(rand()*w,rand()*h,rand()*2+1,1);
    }
  });
  const cloth=lit(0x636267,.82,{map:fabricMap});
  const panel=lit(0x585655,.80,{map:fabricMap});
  const lining=lit(0x383838,.71);
  const stitch=lit(0x766458,.72);
  const zipper=lit(0xb2a18e,.42,{metalness:.36,envMap:reflection,envMapIntensity:.48});

  const width=.31,height=.215,depth=.073;
  const bodyGeo=new THREE.ExtrudeGeometry(roundedShape(width,height,.031),{
    depth,bevelEnabled:true,bevelSize:.007,bevelThickness:.005,bevelSegments:2,curveSegments:5,
  });
  const body=surface(bag,bodyGeo,cloth,-depth/2,-.203,.003);
  body.rotation.y=Math.PI/2;
  body.castShadow=true;
  const pocket=surface(bag,new THREE.ShapeGeometry(roundedShape(.271,.157,.023),8),panel,
    .044,-.218,-.001);
  pocket.rotation.y=Math.PI/2;
  const gusset=surface(bag,new THREE.ShapeGeometry(roundedShape(.29,.179,.022),8),lining,
    -.044,-.206,.003);
  gusset.rotation.y=-Math.PI/2;
  tube(bag,lining,[[.046,-.163,-.124],[.047,-.151,-.093],[.047,-.149,0],
    [.047,-.151,.091],[.047,-.162,.121]],.0040);
  tube(bag,stitch,[[.048,-.256,-.108],[.049,-.275,-.087],[.049,-.281,.080],[.048,-.257,.108]],.0016);
  box(bag,zipper,.006,.019,.007,.049,-.168,.099);
  box(bag,zipper,.010,.004,.029,.049,-.235,.082);

  for(const x of [-.013,.013]){
    tube(bag,lining,[[x,-.105,-.073],[x,-.028,-.067],[x,-.004,-.039],[x,0,0],
      [x,-.004,.039],[x,-.028,.067],[x,-.105,.072]],.0082,18);
    for(const z of [-.073,.072]) box(bag,lining,.018,.026,.028,x,-.101,z);
  }
  const grip=box(bag,lining,.040,.017,.066,0,-.002,0);
  grip.rotation.x=.024;
  batchStatic(bag);
  bag.visible=false;
  return bag;
}

export function createOfficeLobby(reflection=null){
  const root=new THREE.Group();
  root.name='Golden-hour Office Lift Lobby';
  floorAndWall(root,reflection);
  leftWindows(root,reflection);
  const updateIndicators=elevatorPair(root,reflection);
  officeDetails(root,reflection);
  batchStatic(root);

  let actor,hand,bag;
  const gripPoint=new THREE.Vector3();
  function attachLaptopBag(actorModel){
    const candidate=actorModel.getObjectByName('Hand_L');
    if(!candidate?.isBone) throw new Error('Tulang Hand_L untuk tas laptop Arif tidak ditemukan.');
    actor=actorModel;
    hand=candidate;
    if(!bag){
      bag=laptopBag(reflection);
      root.add(bag);
    }
  }
  function update(time){
    updateIndicators(time);
    if(!hand) return;
    // +Y follows Blender's finger direction. Position the handle at the grip,
    // and yaw the upright bag independently so it hangs toward the floor.
    hand.localToWorld(gripPoint.set(0,.112,-.006));
    root.worldToLocal(gripPoint);
    bag.position.copy(gripPoint);
    bag.rotation.set(.020*Math.sin(time*1.82),actor.rotation.y-.57+.025*Math.sin(time*1.31),
      .016*Math.sin(time*1.43),'YXZ');
    bag.visible=true;
  }
  return {root,update,attachLaptopBag};
}
