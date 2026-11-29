import * as THREE from 'three';

const outfits = {
  arif:{shirt:{color:0x287c75,roughness:.77,print:true},trim:{color:0x337f75,roughness:.72}},
  damar:{
    shirt:{color:0xc5ac86,roughness:.88},
    trim:{color:0xd3b893,roughness:.8},
    undershirt:{color:0xf8f6ee,roughness:.84},
  },
  bima:{shirt:{color:0xe46f54,roughness:.77},trim:{color:0xef8768,roughness:.73}},
};

const wardrobeStates = new WeakMap();
const accessoryName = /lanyard|badge|card|backpack|ransel|strap/i;
const accessoryTokens = /(?:^|[\s_·-])(?:lanyard|badge|id[\s_-]*card|card|backpack|ransel|strap)(?:[\s_·.-]|$)/i;
const torsoName = /^seated[\s_]torso[\s_]and[\s_]arms/i;

function identifyAccessory(mesh,id,part){
  if(accessoryTokens.test(part)) return true;
  if(!mesh.isSkinnedMesh||!torsoName.test(mesh.name)) return false;
  // Blender merges the chest clasp, backpack straps and pockets by material
  // within the torso. Footwear and Damar's eyewear are separate meshes.
  return part==='hardware'||(id==='bima'&&(part==='glasses acetate'||part==='sneaker leather'));
}

let printTexture;
function vacationPrint(){
  if(printTexture) return printTexture;
  const size=128;
  const canvas=document.createElement('canvas');
  canvas.width=size;
  canvas.height=size;
  const ctx=canvas.getContext('2d');
  ctx.translate(size/2,size/2);
  ctx.scale(size,-size);
  ctx.lineWidth=.024;
  ctx.lineCap='round';
  ctx.strokeStyle=ctx.fillStyle='#fff';
  ctx.beginPath();
  ctx.moveTo(-.08,-.33);
  ctx.quadraticCurveTo(-.025,.08,.05,.34);
  ctx.stroke();
  for(let level=0;level<5;level++){
    const y=-.24+level*.105;
    const x=-.066+level*.023;
    const reach=.25-level*.036;
    for(const sign of [-1,1]){
      const sweep=reach*sign;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x+sweep*.70,y+.02,x+sweep,y+.155-level*.009);
      ctx.quadraticCurveTo(x+sweep*.24,y+.125,x,y);
      ctx.fill();
    }
  }
  printTexture=new THREE.CanvasTexture(canvas);
  return printTexture;
}

function vacationCloth(original,profile){
  const material=original.clone();
  material.color.set(profile.color);
  material.roughness=profile.roughness;
  // The cinema grain uses the pre-skinning position. Cloning only copies
  // standard properties, so keep both the original callback and its shader key.
  material.onBeforeCompile=original.onBeforeCompile;
  const programKey=original.customProgramCacheKey();
  material.customProgramCacheKey=()=>programKey;
  if(!profile.print) return material;

  const ink=new THREE.Color(0x9cbc8d);
  const print=vacationPrint();
  material.onBeforeCompile=(shader,renderer)=>{
    original.onBeforeCompile.call(material,shader,renderer);
    shader.uniforms.vacationInk={value:ink};
    shader.uniforms.vacationPrint={value:print};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vVacationPosition;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvVacationPosition=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 vVacationPosition;
        uniform vec3 vacationInk;
        uniform sampler2D vacationPrint;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 pattern=vec2(dot(vVacationPosition,vec3(.82,0.0,.73))*6.1,
                          vVacationPosition.y*6.7);
        float row=mod(floor(pattern.y),2.0);
        vec2 leafUV=fract(pattern+vec2(row*.37,0.0))-.5;
        leafUV.x*=1.0-2.0*row;
        leafUV=mat2(.92,-.392,.392,.92)*leafUV;
        float mask=texture2D(vacationPrint,leafUV+.5).a;
        diffuseColor.rgb=mix(diffuseColor.rgb,vacationInk,.32*mask);`);
  };
  material.customProgramCacheKey=()=>programKey+'-vacation-frond-v1';
  return material;
}

function roundedLens(w,h,r){
  const x=w/2,y=h/2;
  const shape=new THREE.Shape();
  shape.moveTo(-x+r,y);
  shape.lineTo(x-r,y);
  shape.quadraticCurveTo(x,y,x,y-r);
  shape.lineTo(x,-y+r);
  shape.quadraticCurveTo(x,-y,x-r,-y);
  shape.lineTo(-x+r,-y);
  shape.quadraticCurveTo(-x,-y,-x,-y+r);
  shape.lineTo(-x,y-r);
  shape.quadraticCurveTo(-x,y,-x+r,y);
  return shape;
}

function makeSunglasses(pivot){
  const glasses=new THREE.Group();
  glasses.name='VacationSunglasses';
  // HeadPivot is at the base of the skull and Facial surfaces adds .43
  // in the authored units. Place the glasses across the front of the crown.
  glasses.position.set(0,.89,.425);
  glasses.rotation.set(-.49,-.045,.06);
  pivot.add(glasses);

  const acetate=new THREE.MeshStandardMaterial({color:0x29211c,roughness:.31,metalness:.09});
  const tinted=new THREE.MeshPhysicalMaterial({
    color:0x25383a,roughness:.17,metalness:.31,clearcoat:1,clearcoatRoughness:.21,
  });
  const brass=new THREE.MeshStandardMaterial({color:0xb98d55,roughness:.31,metalness:.58});
  const frameGeometry=new THREE.ExtrudeGeometry(roundedLens(.264,.149,.043),{
    depth:.010,bevelEnabled:true,bevelThickness:.006,bevelSize:.006,bevelSegments:2,curveSegments:6,
  });
  const lensGeometry=new THREE.ExtrudeGeometry(roundedLens(.218,.111,.029),{
    depth:.009,bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:2,curveSegments:6,
  });
  const rivetGeometry=new THREE.SphereGeometry(.009,8,5);

  const mount=(geometry,material,x=0,y=0,z=0)=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    glasses.add(mesh);
  };
  const band=(coords,radius)=>new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(coords.map(point=>new THREE.Vector3(...point))),12,radius,6,false,
  );
  for(const side of [-1,1]){
    mount(frameGeometry,acetate,side*.146);
    mount(lensGeometry,tinted,side*.146,0,.013);
    mount(rivetGeometry,brass,side*.268,.033,.019);
    mount(band([
      [side*.277,.038,0],[side*.328,.056,-.11],[side*.34,.083,-.267],[side*.321,.056,-.405],
    ],.013),acetate);
  }
  mount(band([[-.024,.006,.001],[0,.034,.013],[.024,.006,.001]],.015),acetate);
  glasses.visible=false;
  return glasses;
}

function setupWardrobe(actor){
  const id=actor.config.name.toLowerCase();
  const outfit=outfits[id]??{};
  const visibility=[];
  const apparel=[];
  const materials=new Map();
  actor.model.traverse(mesh=>{
    if(!mesh.isMesh) return;
    if(accessoryName.test(mesh.name)){
      visibility.push({mesh,original:mesh.visible});
      return;
    }
    if(Array.isArray(mesh.material)) return;
    const original=mesh.material;
    const part=original.name.split(' · ').at(-1).toLowerCase();
    if(identifyAccessory(mesh,id,part)){
      visibility.push({mesh,original:mesh.visible});
      return;
    }
    if(!Object.hasOwn(outfit,part)||!original.isMeshStandardMaterial) return;
    if(!materials.has(original)) materials.set(original,vacationCloth(original,outfit[part]));
    apparel.push({mesh,original,vacation:materials.get(original)});
  });
  const sunglasses=id==='arif'?makeSunglasses(actor.rig.headPivot):null;
  return {visibility,apparel,sunglasses,active:false};
}

export function setVacationWardrobe(actor,isBeach){
  let state=wardrobeStates.get(actor.model);
  if(!state){
    if(!isBeach) return;
    state=setupWardrobe(actor);
    wardrobeStates.set(actor.model,state);
  }
  if(isBeach===state.active) return;
  for(const {mesh,original} of state.visibility) mesh.visible=isBeach?false:original;
  for(const {mesh,original,vacation} of state.apparel) mesh.material=isBeach?vacation:original;
  if(state.sunglasses) state.sunglasses.visible=isBeach;
  state.active=isBeach;
}
