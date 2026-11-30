import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';

const TAU=Math.PI*2;
const ROAD_Y=-.101;
const PACE=.60;
const offset={polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,depthWrite:false};
const lit=(color,roughness=.72,extra={})=>new THREE.MeshStandardMaterial({color,roughness,...extra});
const flat=(color,extra={})=>new THREE.MeshBasicMaterial({color,...extra});
const wrap=(value,min,max)=>min+((value-min)%(max-min)+max-min)%(max-min);
const clamp=n=>Math.max(0,Math.min(1,n));

function random(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}
function tex(width,height,paint,colorSpace=THREE.SRGBColorSpace){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  paint(canvas.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=colorSpace;
  return map;
}
function mesh(root,geometry,mat,x,y,z,name=''){
  const object=new THREE.Mesh(geometry,mat);
  object.name=name;
  object.position.set(x,y,z);
  root.add(object);
  return object;
}
function box(r,m,w,h,d,x,y,z){
  return mesh(r,new THREE.BoxGeometry(w,h,d),m,x,y,z);
}
function panel(r,m,w,h,x,y,z){
  return mesh(r,new THREE.PlaneGeometry(w,h),m,x,y,z);
}
function ground(r,m,w,d,x,y,z){
  const node=panel(r,m,w,d,x,y,z);
  node.rotation.x=-Math.PI/2;
  node.renderOrder=1;
  return node;
}
function cylinder(r,m,a,b,h,x,y,z,count=12){
  return mesh(r,new THREE.CylinderGeometry(a,b,h,count),m,x,y,z);
}
const sphere=new THREE.SphereGeometry(1,15,10);
function oval(r,m,x,y,z,w,h,d){
  const object=mesh(r,sphere,m,x,y,z);
  object.scale.set(w,h,d);
  return object;
}
function rod(r,m,a,b,radius,segments=8){
  const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b);
  const center=from.clone().lerp(to,.5),delta=to.sub(from);
  const beam=cylinder(r,m,radius,radius,delta.length(),...center,segments);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  return beam;
}
function batch(root){
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  const groups=new Map();
  root.traverse(node=>{
    if(!node.isMesh||node.name||node.material.transparent||Array.isArray(node.material)) return;
    const key=[node.material.uuid,node.renderOrder,Boolean(node.geometry.index),Object.keys(node.geometry.attributes).sort().join(',')].join('/');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(node);
  });
  for(const objects of groups.values()){
    if(objects.length<2)continue;
    const pieces=objects.map(node=>node.geometry.clone().applyMatrix4(inverse.clone().multiply(node.matrixWorld)));
    const geometry=mergeGeometries(pieces);
    pieces.forEach(piece=>piece.dispose());
    if(!geometry)continue;
    const combined=new THREE.Mesh(geometry,objects[0].material);
    combined.renderOrder=objects[0].renderOrder;
    root.add(combined);
    objects.forEach(node=>node.removeFromParent());
  }
}
function haloMap(){
  return tex(96,96,(ctx,w,h)=>{
    const soft=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    soft.addColorStop(0,'#fffffff1');soft.addColorStop(.2,'#ffffff96');
    soft.addColorStop(.5,'#ffffff49');soft.addColorStop(.78,'#ffffff17');soft.addColorStop(1,'#ffffff00');
    ctx.fillStyle=soft;ctx.fillRect(0,0,w,h);
  });
}
function halo(r,map,color,x,y,z,size,opacity){
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map,color,opacity,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false}));
  glow.position.set(x,y,z);
  glow.scale.set(size,size,1);
  r.add(glow);
  return glow;
}

function stallSign(title,line,theme){
  return tex(676,148,(ctx,w,h)=>{
    ctx.fillStyle=theme[0];ctx.fillRect(0,0,w,h);
    ctx.fillStyle=theme[1];ctx.fillRect(0,0,w,13);ctx.fillRect(0,h-15,w,15);
    ctx.strokeStyle='#fff3c89c';ctx.lineWidth=3;ctx.strokeRect(7,17,w-14,h-33);
    ctx.fillStyle='#fff2ce';ctx.textAlign='center';ctx.font='900 61px sans-serif';
    ctx.fillText(title,w/2,78,w-25);
    ctx.font='700 23px sans-serif';ctx.fillText(line,w/2,115,w-38);
  });
}
function canvasTarp(color,edge){
  return tex(320,320,(ctx,w,h)=>{
    const folds=ctx.createLinearGradient(0,0,w,h);
    folds.addColorStop(0,color);folds.addColorStop(.61,color);folds.addColorStop(1,edge);
    ctx.fillStyle=folds;ctx.fillRect(0,0,w,h);
    const rand=random(7266);
    for(let i=0;i<460;i++){
      const x=rand()*w,y=rand()*h;
      ctx.fillStyle=i%3?'#17141621':'#fcddbe24';
      ctx.fillRect(x,y,.21+rand()*1.67,8+rand()*87);
    }
    for(const x of [4,156,316]){
      ctx.strokeStyle='#211a1b3d';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,320);ctx.stroke();
    }
  });
}
function tarpGeometry(){
  const positions=[],uv=[],indices=[];
  const width=18,length=20;
  for(let j=0;j<=length;j++){
    const v=j/length,z=-.82+v*1.64;
    for(let i=0;i<=width;i++){
      const u=i/width,x=-.86+u*1.53;
      const peak=.235*(1-Math.abs(u-.56)*1.68);
      const curl=.023*Math.cos(v*TAU)*Math.sin(u*Math.PI)+.017*Math.sin(v*15.1+.8);
      positions.push(x,1.78+peak+curl,z);
      uv.push(u,v);
    }
  }
  for(let j=0;j<length;j++)for(let i=0;i<width;i++){
    const a=j*(width+1)+i,b=a+width+1;
    indices.push(a,b,a+1,a+1,b,b+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}
function steamMap(){
  return tex(128,176,(ctx,w,h)=>{
    const cloud=[
      [.48,.62,.31,.33],[.56,.42,.34,.29],[.37,.27,.27,.20],[.58,.13,.31,.18],
    ];
    for(const [x,y,sx,sy] of cloud){
      ctx.save();
      ctx.translate(w*x,h*y);ctx.scale(w*sx,h*sy);
      const blur=ctx.createRadialGradient(0,0,.01,0,0,1);
      blur.addColorStop(0,'#fff1dbb6');blur.addColorStop(.32,'#fff7e379');
      blur.addColorStop(.75,'#fff7e322');blur.addColorStop(1,'#fff7e300');
      ctx.fillStyle=blur;ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
  });
}

function foodStalls(root,bloom){
  const metal=lit(0x63727a,.41,{metalness:.3});
  const iron=lit(0x3f3b38,.61,{metalness:.2});
  const wok=lit(0x242830,.53,{metalness:.43});
  const steel=lit(0xb4b4a9,.40,{metalness:.42});
  const rubber=lit(0x262728,.77);
  const pale=flat(0xffd6a1,{toneMapped:false});
  const glass=lit(0xc6d2bc,.26,{transparent:true,opacity:.21,depthWrite:false,metalness:.14});
  const shallot=lit(0xc57453,.64),jar=lit(0xb8ac8b,.45);
  const sauce=[lit(0x8e392a,.49),lit(0x947448,.49),lit(0xb3a95f,.49),lit(0xb39c77,.52)];
  const skin=lit(0xa87954,.70),pants=lit(0x3d4447,.77);
  const sellers=[lit(0x8e7155,.78),lit(0x555f59,.77)];
  const steam=steamMap();
  const brassy=flat(0xfeb45e,{map:bloom,transparent:true,opacity:.33,
    blending:THREE.AdditiveBlending,...offset});
  const styles=[
    {name:'Nasi Goreng',roof:0xd59467,cloth:['#c77b46','#854c43'],wood:0x916048,
      sign:stallSign('NASI GORENG','MASAK DADAKAN  •  TELUR & AYAM',['#6f2f24','#d79756']),
      corner:stallSign('NASI GORENG','PANAS  •  DADAKAN',['#934124','#f3b567']), lantern:0xffbd73},
    {name:'Martabak',roof:0xa5b4c9,cloth:['#41678f','#305677'],wood:0x586b6d,
      sign:stallSign('MARTABAK','MANIS  •  TELUR',['#224e72','#d0a75b']),
      corner:stallSign('MARTABAK','MANIS  •  TELUR',['#2c5973','#f1b971']),lantern:0xffcc91},
  ];
  const units=[];
  const elevatedCanopies=new Set([0,1,10,11]);
  const footprints=[
    [1.79,-4.8,0],[1.84,-8.05,1],[2.02,-13.08,1],[2.12,-15.22,0],
    [1.80,4.38,0],[1.84,6.60,1],[2.08,-20.05,0],[2.12,-22.25,1],
    [1.925,18.30,1],[2.04,20.70,0],
    [1.84,8.85,1],[1.78,11.46,0],[1.91,13.72,1],[1.81,-.95,0],
  ];
  for(const [index,[x,phase,styleIndex]] of footprints.entries()){
    const style=styles[styleIndex];
    const roofLift=elevatedCanopies.has(index)?1.085:0;
    const unit=new THREE.Group();
    unit.name='Warm '+style.name+' Street Food Stall '+(index+1);
    root.add(unit);
    const staticSet=new THREE.Group();
    unit.add(staticSet);
    const cabin=lit(style.wood,.72);
    const accent=flat(0xffffff,{map:style.sign,toneMapped:false});
    const cloth=lit(style.roof,.90,{
      map:canvasTarp(...style.cloth),side:THREE.DoubleSide,
      emissive:roofLift?(styleIndex===0?0xb66132:0x405c7c):0x000000,emissiveIntensity:.45,
    });
    const front=-.382,d=1.34;
    box(staticSet,cabin,.68,.595,d,-.012,.566,0);
    box(staticSet,iron,.705,.054,1.379,-.013,.271,0);
    box(staticSet,steel,.759,.049,1.414,-.018,.894,0);
    box(staticSet,iron,.512,.028,1.325,.012,.925,0);
    box(staticSet,cabin,.049,.591,1.395,front,.567,0);
    const broad=panel(staticSet,accent,1.197,.262,front-.026,.614,.006);
    broad.rotation.y=-Math.PI/2;
    panel(staticSet,accent,.686,.146,-.04,1.713,.818);
    const header=panel(staticSet,accent,1.408,.180,-.746,1.744+roofLift,0);
    header.rotation.y=-Math.PI/2;

    // A warm endcap faces the approaching camera while the larger menu faces the aisle.
    const cornerLight=flat(style.lantern,{toneMapped:false});
    box(staticSet,iron,.567,.231,.041,-.505,1.464,.729);
    box(staticSet,cornerLight,.558,.022,.021,-.505,1.576,.758);
    box(staticSet,cornerLight,.558,.022,.021,-.505,1.352,.758);
    box(staticSet,cornerLight,.013,.211,.021,-.779,1.464,.758);
    box(staticSet,cornerLight,.013,.211,.021,-.231,1.464,.758);
    const corner=panel(staticSet,flat(0xffffff,{map:style.corner,toneMapped:false}),.531,.199,-.505,1.464,.773);
    corner.name=styleIndex===0?'Amber Cart Corner Sign':'Blue Cart Corner Sign';
    rod(staticSet,iron,[-.640,1.313,.53],[-.640,1.469,.714],.008);
    halo(unit,bloom,style.lantern,-.723,1.557,.795,.236,.64);
    if(roofLift){
      const signY=1.666+roofLift;
      box(staticSet,iron,.785,.249,.045,-.421,signY,.809);
      box(staticSet,cornerLight,.781,.244,.019,-.421,signY,.835);
      const hangingMenu=panel(staticSet,accent,.733,.197,-.421,signY,.847);
      hangingMenu.name=styleIndex===0?'Glowing Nasi Goreng Canopy Sign':'Glowing Martabak Canopy Sign';
      for(const hangerX of [-.66,-.18]){
        rod(staticSet,metal,[hangerX,signY+.119,.809],[hangerX,1.861+roofLift,.809],.008);
      }
      const hem=flat(styleIndex===0?0xdc813f:0x597fa4,{toneMapped:false});
      box(staticSet,hem,1.474,.033,.016,-.09,1.788+roofLift,.834);
      box(staticSet,cornerLight,.888,.018,.018,-.367,1.822+roofLift,.835);
      halo(unit,bloom,style.lantern,-.716,1.8+roofLift,.854,.355,.64);
    }
    for(const z of [-.564,.551]){
      cylinder(staticSet,rubber,.219,.219,.064,front-.077,.235,z,18).rotation.z=Math.PI/2;
      cylinder(staticSet,metal,.135,.135,.071,front-.079,.235,z,16).rotation.z=Math.PI/2;
      cylinder(staticSet,steel,.052,.052,.083,front-.079,.235,z,12).rotation.z=Math.PI/2;
      cylinder(staticSet,metal,.019,.019,1.17+roofLift,-.656,1.300+roofLift*.5,z,8);
      cylinder(staticSet,metal,.021,.021,1.02+roofLift,.550,1.344+roofLift*.5,z,8);
      rod(staticSet,metal,[-.656,1.789+roofLift,z],[.55,1.845+roofLift,z],.014);
      rod(staticSet,metal,[-.658,1.425+roofLift,z],[-.489,1.785+roofLift,z],.010);
    }
    rod(staticSet,metal,[-.660,1.791+roofLift,-.764],[-.660,1.791+roofLift,.764],.016);
    rod(staticSet,metal,[.557,1.828+roofLift,-.755],[.557,1.828+roofLift,.755],.016);
    const roof=mesh(unit,tarpGeometry(),cloth,0,roofLift,0,'Folded Terpal Roof');
    const facadeMat=lit(style.roof,.87,{side:THREE.DoubleSide,emissive:cloth.emissive,emissiveIntensity:.45});
    const frontLapel=panel(staticSet,facadeMat,1.60,.085,-.841,1.770+roofLift,0);
    frontLapel.rotation.y=-Math.PI/2;
    const zLapel=panel(staticSet,facadeMat,1.53,.085,-.095,1.798+roofLift,.811);
    zLapel.rotation.x=.02;

    cylinder(staticSet,wok,.157,.095,.060,-.291,.947,-.295,20);
    cylinder(staticSet,steel,.126,.129,.014,-.291,.979,-.295,18);
    oval(staticSet,wok,-.291,.996,-.295,.137,.021,.129);
    rod(staticSet,wok,[-.405,.971,-.387],[-.531,.987,-.492],.017);
    cylinder(staticSet,shallot,.069,.050,.045,-.235,.944,.403,15);

    for(const [i,z] of [.117,.205,.295,.400].entries()){
      cylinder(staticSet,sauce[i],.029,.032,.105,-.29,.971+(.015*(i%2)),z,11);
      cylinder(staticSet,jar,.018,.018,.024,-.29,1.035+(.015*(i%2)),z,9);
    }
    box(staticSet,glass,.36,.219,.354,.066,1.057,.277);
    box(staticSet,steel,.377,.013,.363,.066,1.175,.277);
    box(staticSet,steel,.372,.020,.366,.063,.946,.277);
    for(const [i,z] of [.176,.265,.375].entries()){
      oval(staticSet,sauce[i],.051,.981,z,.093,.021,.038);
    }

    const cookX=.329;
    oval(staticSet,pants,cookX,.614,-.171,.124,.307,.133);
    oval(staticSet,sellers[styleIndex],cookX,1.152,-.153,.131,.252,.159);
    oval(staticSet,skin,cookX-.049,1.494,-.153,.077,.118,.078);
    oval(staticSet,iron,cookX-.032,1.584,-.143,.086,.039,.087);
    rod(staticSet,sellers[styleIndex],[cookX-.035,1.267,-.29],[.050,1.171,-.365],.046);
    const stir=new THREE.Group();
    stir.position.set(.033,1.175,-.365);
    unit.add(stir);
    rod(stir,skin,[0,0,0],[-.236,-.135,.052],.021);
    rod(stir,steel,[-.236,-.135,.052],[-.332,-.173,.070],.009);

    for(const z of [-.419,.435]){
      cylinder(staticSet,iron,.012,.012,.096+roofLift,-.583,1.773+roofLift*.5,z,8);
      oval(staticSet,pale,-.583,1.712,z,.035,.049,.036);
      halo(unit,bloom,0xffae57,-.589,1.713,z,.315,.76);
    }
    ground(unit,brassy,1.92,1.65,-.691,.006,0);
    const wisps=[];
    for(let i=0;i<3;i++){
      const wispy=new THREE.Sprite(new THREE.SpriteMaterial({map:steam,color:0xffe2bc,opacity:.23,
        transparent:true,depthWrite:false,toneMapped:false}));
      wispy.name='Cooking Steam';
      unit.add(wispy);
      wisps.push(wispy);
    }
    batch(staticSet);
    batch(stir);
    units.push({unit,x,phase,roof,stir,wisps,index});
  }
  return function updateStalls(time,distance){
    for(const {unit,x,phase,roof,stir,wisps,index} of units){
      const z=wrap(phase-distance,-46.24,13.16);
      unit.position.set(x,0,z);
      unit.visible=z<7.4&&z>-42;
      roof.rotation.x=.009*Math.sin(time*1.76+index);
      roof.rotation.z=.010*Math.sin(time*1.29+index*.76);
      stir.rotation.z=.10*Math.sin(time*3.5+index);
      stir.rotation.y=.21*Math.sin(time*3.05+index*.71);
      for(const [i,puff] of wisps.entries()){
        const t=(time*.43+i/3+index*.133)%1;
        puff.position.set(-.319-.22*t,.970+.55*t,-.295+.063*Math.sin(time*2.65+i)+.06*t);
        puff.scale.set(.141+.286*t,.22+.344*t,1);
        puff.material.opacity=.33*Math.sin(t*Math.PI)**1.5;
        puff.material.rotation=.27*Math.sin(time*1.12+index+i);
      }
    }
  };
}

function crossing(root,bloom){
  const bridge=new THREE.Group();
  bridge.name='JPO Sudirman at Night';
  root.add(bridge);
  const fixed=new THREE.Group();
  bridge.add(fixed);
  const post=lit(0x667c89,.57,{metalness:.22});
  const rail=lit(0xa2a598,.55,{metalness:.3});
  const dark=lit(0x43555e,.61);
  const light=flat(0xffe4bf,{toneMapped:false});
  const cover=lit(0x647485,.56,{metalness:.22});
  const center=-1.20;
  box(fixed,dark,8.12,.165,1.02,center,2.982,0);
  box(fixed,post,8.27,.075,1.092,center,3.096,0);
  for(const x of [-5.04,2.56]){
    box(fixed,dark,.116,2.92,.113,x,1.46,-.338);
    box(fixed,dark,.116,2.92,.113,x,1.46,.335);
    box(fixed,post,.17,.098,.89,x,2.89,0);
  }
  for(const z of [-.498,.498]){
    box(fixed,rail,8.16,.042,.046,center,3.67,z);
    box(fixed,post,8.16,.038,.046,center,3.21,z);
    for(let k=0;k<=16;k++){
      const x=-5.22+k*.503;
      box(fixed,post,.035,.582,.037,x,3.38,z);
      if(k>0) rod(fixed,dark,[x-.5,3.22,z],[x,3.645,z],.017,7);
    }
  }
  box(fixed,cover,8.27,.091,1.25,center,3.97,0);
  box(fixed,post,8.27,.042,.069,center,3.942,.628);
  for(const x of [-5.1,-3.55,-1.94,-.36,1.18,2.62]){
    for(const z of [-.48,.48]) box(fixed,post,.046,.323,.046,x,3.807,z);
  }
  for(const x of [-4.8,-3.69,-2.56,-1.45,-.32,.81,1.92]){
    box(fixed,rail,.295,.029,.139,x,2.927,.268);
    box(fixed,light,.247,.009,.103,x,2.909,.276);
    halo(bridge,bloom,0xffb36f,x,2.918,.324,.174,.42);
  }
  const title=stallSign('JPO SUDIRMAN','PENYEBERANGAN PEJALAN KAKI',['#42576b','#98a98b']);
  box(fixed,post,1.935,.285,.045,center,3.754,.579);
  panel(fixed,flat(0xffffff,{map:title,toneMapped:false}),1.89,.249,center,3.756,.607);

  for(const [x,side] of [[2.56,1],[-5.04,-1]]){
    for(let i=0;i<19;i++){
      const rise=(i+1)*.161;
      const z=side*(4.13-i*.201);
      box(fixed,post,.757,.062,.226,x,rise-.066,z);
      box(fixed,rail,.755,.014,.025,x,rise-.028,z+side*.103);
    }
    for(const edge of [-.388,.388]){
      rod(fixed,dark,[x+edge,.08,side*4.26],[x+edge,3.06,side*.467],.043,8);
      rod(fixed,rail,[x+edge,.635,side*4.25],[x+edge,3.65,side*.476],.027,8);
      for(let i=0;i<7;i++){
        const t=i/6,z=side*(4.22-t*3.76),rise=.12+t*2.94;
        box(fixed,post,.038,.594,.041,x+edge,rise+.251,z);
      }
    }
  }

  const signal=new THREE.Group();
  signal.name='Pedestrian Crossing Signal';
  signal.position.set(-1.049,0,.765);
  bridge.add(signal);
  cylinder(fixed,post,.029,.040,2.215,-1.049,1.107,.765,12);
  cylinder(fixed,dark,.051,.059,.122,-1.049,.061,.765,12);
  box(fixed,dark,.153,.306,.091,-1.049,2.149,.765);
  box(fixed,post,.176,.037,.174,-1.049,2.294,.81);
  const walkFace=tex(88,96,(ctx,w,h)=>{
    ctx.fillStyle='#263e3c';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#7ff3aa';ctx.lineWidth=8;ctx.lineJoin='round';ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(43,39);ctx.lineTo(48,62);ctx.lineTo(27,83);
    ctx.moveTo(48,62);ctx.lineTo(64,82);ctx.moveTo(43,39);ctx.lineTo(62,51);ctx.lineTo(72,48);
    ctx.moveTo(41,40);ctx.lineTo(25,59);ctx.stroke();
    ctx.fillStyle='#aaffbb';ctx.beginPath();ctx.arc(43,24,8,0,TAU);ctx.fill();
  });
  const stopFace=tex(88,96,(ctx,w,h)=>{
    ctx.fillStyle='#413136';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#ff9877';ctx.lineWidth=8;ctx.lineJoin='round';ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(43,39);ctx.lineTo(43,64);ctx.lineTo(35,83);
    ctx.moveTo(43,64);ctx.lineTo(53,83);ctx.moveTo(43,42);ctx.lineTo(26,65);
    ctx.moveTo(43,42);ctx.lineTo(61,65);ctx.stroke();
    ctx.fillStyle='#ffa07b';ctx.beginPath();ctx.arc(43,25,8,0,TAU);ctx.fill();
  });
  const red=panel(signal,flat(0xffffff,{map:stopFace,toneMapped:false}),.109,.110,0,2.215,.062);
  const green=panel(signal,flat(0xffffff,{map:walkFace,toneMapped:false}),.109,.110,0,2.081,.062);
  box(fixed,dark,.118,.118,.010,-1.049,2.082,.815);
  box(fixed,dark,.118,.118,.010,-1.049,2.215,.815);
  const active=halo(signal,bloom,0x76ffc0,0,2.08,.077,.18,.60);
  const waiting=halo(signal,bloom,0xff7954,0,2.215,.077,.18,.50);
  const stripe=lit(0xb6bbb0,.69,{...offset});
  for(let i=0;i<9;i++) ground(fixed,stripe,.231,1.147,-4.54+i*.395,ROAD_Y+.001,.754);
  batch(fixed);

  return function updateCrossing(time,distance){
    const z=wrap(-14.8-distance,-60,16);
    bridge.position.z=z;
    bridge.visible=z<7.7&&z>-57;
    const cycle=wrap(time,0,9.1);
    const passing=cycle>=3.3;
    const pulsing=cycle<7.25||Math.sin((time+.17)*TAU*2.18)>.07;
    red.visible=!passing;waiting.visible=!passing;
    green.visible=passing&&pulsing;active.visible=green.visible;
    signal.userData.state=passing?(pulsing?'green':'green-off'):'red';
  };
}

function approachPosts(root,bloom){
  const steel=lit(0x7d8790,.56,{metalness:.27});
  const footing=lit(0x5e6971,.81);
  const panelCase=lit(0x374857,.51,{metalness:.21});
  const amber=flat(0xffcf93,{toneMapped:false});
  const arrowMap=tex(256,300,(ctx,w,h)=>{
    const plate=ctx.createLinearGradient(0,0,0,h);
    plate.addColorStop(0,'#496574');
    plate.addColorStop(.47,'#405461');
    plate.addColorStop(1,'#364450');
    ctx.fillStyle=plate;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#f7c68a';ctx.lineWidth=8;ctx.strokeRect(11,11,w-22,h-22);
    ctx.shadowColor='#ffbf86';ctx.shadowBlur=9;
    ctx.fillStyle='#fff1d2';ctx.textAlign='center';ctx.font='900 88px sans-serif';
    ctx.fillText('JPO',w/2,104);
    ctx.font='750 30px sans-serif';ctx.fillText('NAIK',w/2,154);
    ctx.strokeStyle='#ffdfaa';ctx.lineWidth=12;ctx.lineJoin='round';ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(78,218);ctx.lineTo(172,218);
    ctx.moveTo(141,184);ctx.lineTo(176,218);ctx.lineTo(141,250);ctx.stroke();
  });
  const graphic=flat(0xffffff,{map:arrowMap,toneMapped:false});
  const pool=flat(0xe7a45a,{
    map:bloom,transparent:true,opacity:.18,blending:THREE.AdditiveBlending,...offset,
  });
  const posts=[];
  for(const [index,phase] of [-6.36,-2.34,10.38,15.92].entries()){
    const unit=new THREE.Group();
    unit.name='Lit JPO Approach Post '+(index+1);
    root.add(unit);
    box(unit,footing,.195,.076,.189,0,.037,0);
    box(unit,panelCase,.108,.177,.101,0,.139,0);
    box(unit,steel,.064,3.88,.074,0,1.94,0);
    box(unit,panelCase,.100,.061,.103,0,3.859,0);
    box(unit,panelCase,.345,.502,.099,0,3.612,.041);
    panel(unit,graphic,.305,.448,0,3.612,.102).name='Glowing JPO Wayfinding Face';
    box(unit,amber,.338,.018,.032,0,3.850,.095);
    halo(unit,bloom,0xffc787,0,3.842,.124,.274,.72);
    box(unit,amber,.021,.457,.014,0,3.055,.045);
    ground(unit,pool,.77,1.28,-.149,.006,.124);
    batch(unit);
    posts.push({unit,phase});
  }
  return function updatePosts(distance){
    for(const {unit,phase} of posts){
      const z=wrap(phase-distance,-46.24,13.16);
      unit.position.set(1.21,0,z);
      unit.visible=z<7.4&&z>-42;
    }
  };
}

function wetRoad(root,bloom,reflection){
  const shape=tex(176,224,(ctx,w,h)=>{
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    const rand=random(4819);
    ctx.save();
    ctx.translate(w*.5,h*.5);
    ctx.scale(.46*w,.48*h);
    const rings=ctx.createRadialGradient(-.09,-.11,.04,0,0,.99);
    rings.addColorStop(0,'#fff');
    rings.addColorStop(.61,'#deeee8');
    rings.addColorStop(.89,'#647272');
    rings.addColorStop(1,'#000');
    const rim=[];
    for(let i=0;i<=47;i++){
      const t=i/47*TAU;
      const r=.84+.073*Math.sin(t*5+.71)+.07*Math.cos(t*7-.67)+rand()*.031;
      rim.push([Math.cos(t)*r,Math.sin(t)*r]);
    }
    ctx.fillStyle=rings;ctx.beginPath();
    rim.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.fill();
    ctx.restore();
  },THREE.NoColorSpace);
  const damp=lit(0x566675,.24,{alphaMap:shape,envMap:reflection,envMapIntensity:.79,
    metalness:.24,transparent:true,opacity:.66,...offset});
  const streakColors=[0xffb168,0xcf6f46,0xa5c8f2,0x8dadc6,0xf8bd81];
  const puddles=[];
  for(const [i,[x,z,w,d]] of [
    [-2.46,-5.12,1.16,4.03],[-3.45,-8.30,.76,2.34],[-1.90,-12.34,.79,3.47],
    [-2.73,-16.20,1.33,4.22],[-3.53,-20.71,.66,2.96],[-1.70,2.46,.55,3.58],
    [-3.74,6.11,.72,4.12],[-2.36,-25.04,1.04,3.85],[-2.06,-29.81,.83,2.51],
  ].entries()){
    const unit=new THREE.Group();
    unit.name='Wet Asphalt Puddle '+(i+1);
    root.add(unit);
    ground(unit,damp,w,d,0,ROAD_Y+.002,0);
    const tint=flat(streakColors[i%streakColors.length],{map:bloom,transparent:true,
      opacity:.32,blending:THREE.AdditiveBlending,...offset,toneMapped:false});
    ground(unit,tint,w*.74,d*.83,.036,ROAD_Y+.004,.111);
    puddles.push({unit,x,z,tint,index:i});
  }
  return function updatePuddles(time,distance){
    for(const {unit,x,z,tint,index} of puddles){
      unit.position.set(x,0,wrap(z-distance,-49.8,12.8));
      unit.visible=unit.position.z<8.2&&unit.position.z>-45;
      tint.opacity=.19+.147*Math.sin(time*2.4+index*.82)**2;
    }
  };
}

function ojolTraffic(root,bloom){
  const rubber=flat(0x20282c),rim=flat(0x7f8d93),chassis=flat(0x3f505b);
  const seat=flat(0x293537),panelGray=flat(0x657779);
  const jacket=flat(0x54a963),jacketDark=flat(0x388147);
  const reflective=flat(0xbfccb1),pants=flat(0x39454a),skin=flat(0xa58366);
  const shell=flat(0x4d825a),visor=flat(0x353d43);
  const head=flat(0xffedc1,{toneMapped:false}),tail=flat(0xff6759,{toneMapped:false});
  const riders=[];
  for(const [index,[offsetX,phase,speed,scale]] of [
    [-1.658,-13.36,6.75,1.055],[-1.671,-26.68,6.16,1.02],[-4.077,3.87,-6.18,1.025],
  ].entries()){
    const bike=new THREE.Group();
    bike.name='Green Ojol Motorcycle '+(index+1);
    bike.scale.setScalar(scale);
    root.add(bike);
    const form=new THREE.Group();
    bike.add(form);
    const paint=flat([0x526873,0x8f7266,0x627176][index]);
    for(const z of [-.365,.330]){
      cylinder(form,rubber,.130,.130,.072,0,.133,z,16).rotation.z=Math.PI/2;
      cylinder(form,rim,.080,.080,.075,0,.133,z,14).rotation.z=Math.PI/2;
      cylinder(form,chassis,.034,.034,.081,0,.133,z,12).rotation.z=Math.PI/2;
    }
    oval(form,paint,0,.273,-.165,.107,.108,.297);
    oval(form,paint,0,.356,.227,.095,.167,.110);
    oval(form,paint,0,.211,.33,.090,.033,.139);
    oval(form,seat,0,.404,-.107,.108,.043,.233);
    box(form,chassis,.190,.059,.272,0,.195,.055);
    rod(form,panelGray,[-.061,.143,.331],[-.057,.404,.236],.014);
    rod(form,panelGray,[.061,.143,.331],[.057,.404,.236],.014);
    rod(form,chassis,[0,.359,.215],[0,.574,.215],.025);
    rod(form,chassis,[-.173,.569,.215],[.173,.569,.215],.018);
    for(const x of [-.153,.153]){
      rod(form,chassis,[x,.568,.214],[x*1.10,.635,.235],.008);
      oval(form,rim,x*1.10,.637,.236,.038,.023,.010);
    }
    oval(form,head,0,.428,.329,.050,.039,.018);
    oval(form,tail,0,.290,-.443,.055,.021,.011);

    oval(form,pants,0,.470,-.135,.124,.075,.112);
    oval(form,jacket,0,.611,-.145,.106,.192,.111).rotation.x=-.40;
    oval(form,jacketDark,0,.553,-.151,.108,.041,.109).rotation.x=-.40;
    box(form,reflective,.145,.015,.007,0,.641,-.253);
    cylinder(form,skin,.035,.034,.073,0,.813,-.078,9);
    oval(form,shell,0,.916,-.069,.102,.112,.105);
    oval(form,visor,0,.924,.001,.088,.047,.052);
    oval(form,rim,0,.953,-.068,.065,.017,.109);
    for(const side of [-1,1]){
      const x=side*.094;
      rod(form,jacket,[x,.730,-.174],[side*.141,.661,-.034],.038);
      rod(form,jacket,[side*.141,.661,-.034],[side*.145,.579,.197],.027);
      oval(form,chassis,side*.146,.579,.213,.026,.025,.030);
      rod(form,pants,[x,.472,-.15],[side*.123,.339,.013],.044);
      rod(form,pants,[side*.123,.339,.013],[side*.110,.217,-.018],.031);
      oval(form,chassis,side*.112,.205,.015,.039,.033,.075);
    }
    box(form,seat,.210,.228,.180,0,.594,-.402);
    box(form,jacketDark,.198,.041,.016,0,.637,-.497);
    box(form,reflective,.16,.015,.013,0,.550,-.502);
    batch(form);

    halo(bike,bloom,0xffd285,0,.427,.352,.225,.86);
    halo(bike,bloom,0xff5d43,0,.289,-.461,.155,.77);
    const front=flat(0xffd597,{map:bloom,transparent:true,opacity:.42,
      blending:THREE.AdditiveBlending,...offset,toneMapped:false});
    const rearMat=flat(0xea8567,{map:bloom,transparent:true,opacity:.33,
      blending:THREE.AdditiveBlending,...offset,toneMapped:false});
    ground(bike,front,.401,1.295,0,.008,.945);
    ground(bike,rearMat,.303,.727,0,.008,-.63);
    riders.push({bike,x:offsetX,phase,speed,index});
  }
  return function updateTraffic(time,distance){
    for(const {bike,x,phase,speed,index} of riders){
      const z=wrap(phase+time*speed-distance,-40,13);
      const wiggle=.022*Math.sin(time*1.19+index*.2);
      bike.position.set(x+wiggle,ROAD_Y,z);
      bike.rotation.set(0,speed>0?-.065:Math.PI+.05,.019*Math.sin(time*1.26+index),'YXZ');
      bike.visible=z<7.6&&z>-32;
    }
  };
}

export function createNightSidewalk(reflection=null){
  const root=new THREE.Group();
  root.name='Jakarta Night Sidewalk Detail';
  const bloom=haloMap();
  const updateStalls=foodStalls(root,bloom);
  const updateCrossing=crossing(root,bloom);
  const updatePosts=approachPosts(root,bloom);
  const updatePuddles=wetRoad(root,bloom,reflection);
  const updateTraffic=ojolTraffic(root,bloom);
  function update(time,distance=time*PACE){
    updateStalls(time,distance);
    updateCrossing(time,distance);
    updatePosts(distance);
    updatePuddles(time,distance);
    updateTraffic(time,distance);
  }
  update(0,0);
  return {root,update};
}
