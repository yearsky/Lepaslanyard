import * as THREE from 'three';

export const beachCast = {
  arif:{x:.63,z:.17,yaw:Math.PI-.24},
  damar:{x:0,z:.30,yaw:Math.PI},
  bima:{x:-.63,z:.17,yaw:Math.PI+.24},
};

const tableY = .72;
const cube = new THREE.BoxGeometry(1,1,1);
const sphere = new THREE.SphereGeometry(1,24,16);
const matte = (color, roughness=.72, options={}) => new THREE.MeshStandardMaterial({color,roughness,...options});
const unlit = (color, options={}) => new THREE.MeshBasicMaterial({color,...options});

function group(parent,x=0,y=0,z=0){
  const result=new THREE.Group();
  result.position.set(x,y,z);
  parent.add(result);
  return result;
}

function mesh(parent,geometry,material,x=0,y=0,z=0){
  const result=new THREE.Mesh(geometry,material);
  result.position.set(x,y,z);
  parent.add(result);
  return result;
}

function box(parent,material,width,height,depth,x,y,z){
  const result=mesh(parent,cube,material,x,y,z);
  result.scale.set(width,height,depth);
  return result;
}

function oval(parent,material,x,y,z,width,height,depth){
  const result=mesh(parent,sphere,material,x,y,z);
  result.scale.set(width,height,depth);
  return result;
}

function column(parent,material,radiusTop,radiusBottom,height,x,y,z,segments=20){
  return mesh(parent,new THREE.CylinderGeometry(radiusTop,radiusBottom,height,segments),material,x,y,z);
}

function beam(parent,material,a,b,width,depth=width){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const delta=end.clone().sub(start),center=start.lerp(end,.5);
  const result=box(parent,material,width,delta.length(),depth,center.x,center.y,center.z);
  result.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  return result;
}

function texture(width,height,paint){
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  paint(canvas.getContext('2d'),width,height);
  const result=new THREE.CanvasTexture(canvas);
  result.colorSpace=THREE.SRGBColorSpace;
  result.anisotropy=4;
  return result;
}

function woodGrain(){
  let seed=201912;
  const noise=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  return texture(768,128,(ctx,width,height)=>{
    const base=ctx.createLinearGradient(0,0,0,height);
    base.addColorStop(0,'#74503b');
    base.addColorStop(.29,'#b08255');
    base.addColorStop(.63,'#a6744d');
    base.addColorStop(1,'#865a42');
    ctx.fillStyle=base;
    ctx.fillRect(0,0,width,height);
    for(let i=0;i<740;i++){
      const x=noise()*width,y=noise()*height,length=30+noise()*425;
      ctx.strokeStyle=i%4?'#40291b24':'#eed2a74b';
      ctx.lineWidth=.4+noise()*1.5;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+length*.29,y-2-noise()*3,x+length*.7,y+noise()*3,x+length,y);
      ctx.stroke();
    }
    for(const [x,y] of [[195,38],[541,92]]){
      for(let radius=3;radius<32;radius+=4){
        ctx.strokeStyle='#4b34294f';
        ctx.beginPath();
        ctx.ellipse(x,y,radius,1+radius*.19,-.05,0,Math.PI*2);
        ctx.stroke();
      }
    }
  });
}

function deck(root,wood){
  const support=matte(0x534333,.87);
  const planks=new THREE.InstancedMesh(cube,wood,24);
  const matrix=new THREE.Matrix4();
  const colors=[0xffffff,0xe2d3bf,0xf0dfc9,0xd4c7b8,0xf7e8d5];
  for(let i=0;i<planks.count;i++){
    matrix.makeScale(4.8,.061,.160).setPosition(0,-.0305,-1.60+(i+.5)/6);
    planks.setMatrixAt(i,matrix);
    planks.setColorAt(i,new THREE.Color(colors[(i*3)%colors.length]));
  }
  planks.receiveShadow=true;
  root.add(planks);
  for(const x of [-2.22,-1.03,1.03,2.22]){
    box(root,support,.115,.15,4.01,x,-.13,.40);
  }
  for(const z of [-1.44,.58,2.25]){
    box(root,support,4.81,.16,.13,0,-.17,z);
    for(const x of [-2.13,0,2.13]) box(root,support,.14,.69,.15,x,-.48,z);
  }
  box(root,wood,4.82,.112,.060,0,-.056,-1.615);
  const nails=new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.006,.006,.002,7),matte(0x6d6458,.68,{metalness:.24}),48,
  );
  for(let i=0;i<24;i++){
    for(let side=0;side<2;side++){
      matrix.makeTranslation(side?2.21:-2.21,.001,-1.60+(i+.5)/6);
      nails.setMatrixAt(i*2+side,matrix);
    }
  }
  root.add(nails);
}

function rail(root,wood){
  const fiber=matte(0x957b56,.95);
  const z=-1.45;
  const posts=[-2.26,-1.27,0,1.27,2.26];
  for(const x of posts){
    box(root,wood,.112,.66,.113,x,.33,z);
    box(root,wood,.127,.025,.128,x,.667,z);
    for(const y of [.36,.55]){
      const wrapping=column(root,fiber,.080,.080,.038,x,y,z,10);
      wrapping.rotation.y=.23;
    }
  }
  for(let i=1;i<posts.length;i++){
    const x=posts[i-1], next=posts[i];
    for(const y of [.36,.55]){
      const curve=new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x,y,z),new THREE.Vector3((x+next)*.5,y-.104,z-.011),new THREE.Vector3(next,y,z),
      );
      mesh(root,new THREE.TubeGeometry(curve,14,.015,7,false),fiber);
    }
  }
}

function chair(root,position,wood,wicker){
  const seat=group(root,position.x,0,position.z);
  seat.rotation.y=position.yaw;
  box(seat,wood,.370,.038,.353,0,.406,-.015);
  box(seat,wicker,.328,.016,.314,0,.417,-.014);
  for(const side of [-1,1]){
    beam(seat,wood,[side*.155,.402,.123],[side*.174,.015,.156],.039);
    beam(seat,wood,[side*.157,.820,-.236],[side*.177,.015,-.171],.038);
    beam(seat,wood,[side*.167,.19,-.187],[side*.167,.19,.142],.028);
  }
  for(const y of [.652,.802]){
    box(seat,wood,.357,.040,.035,0,y,-.225);
  }
  box(seat,wicker,.315,.13,.023,0,.728,-.226);
}

function table(root,wood,top){
  for(let i=0;i<5;i++) box(root,top,1.73,.047,.120,0,tableY-.0235,-.55+i*.125);
  for(const x of [-.775,.775]){
    for(const z of [-.53,-.092]){
      beam(root,wood,[x,tableY-.056,z],[x*1.052,.018,z+.009],.064);
    }
    box(root,wood,.055,.071,.48,x,tableY-.080,-.306);
  }
  for(const z of [-.53,-.103]) box(root,wood,1.58,.069,.045,0,tableY-.078,z);
}

function laptop(root,reflection){
  const laptop=group(root,.59,tableY,-.321);
  laptop.name='Laptop Arif';
  laptop.rotation.y=.06;
  const shell=matte(0x373a40,.40,{metalness:.45,envMap:reflection,envMapIntensity:.42});
  const rim=matte(0x141a22,.46);
  const back=matte(0x4a4e57,.51,{metalness:.29});
  const keys=texture(512,320,(ctx,width,height)=>{
    ctx.fillStyle='#626b77';
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#333e4b';
    ctx.fillRect(19,25,474,157);
    for(let row=0;row<5;row++){
      for(let key=0;key<13;key++){
        ctx.fillStyle=key%4?'#181d25':'#26303a';
        ctx.fillRect(29+key*35,33+row*28,30,23);
        ctx.fillStyle='#9daab7';
        ctx.fillRect(36+key*35,39+row*28,8,2);
      }
    }
    ctx.fillStyle='#77828d';
    ctx.fillRect(184,202,144,96);
    ctx.strokeStyle='#414d5a';
    ctx.strokeRect(184,202,144,96);
  });
  box(laptop,shell,.354,.015,.234,0,.008,0);
  const keybed=mesh(laptop,new THREE.PlaneGeometry(.337,.214),matte(0xffffff,.65,{map:keys}),0,.016,0);
  keybed.rotation.x=-Math.PI/2;
  const hinge=group(laptop,0,.011,-.109);
  hinge.rotation.x=-.29;
  box(hinge,back,.351,.219,.011,0,.109,0);
  box(hinge,rim,.337,.203,.006,0,.108,.005);
  const document=texture(640,392,(ctx,width,height)=>{
    ctx.fillStyle='#dbe4f2';
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#304c70';
    ctx.fillRect(0,0,width,41);
    ctx.fillStyle='#ffffff';
    ctx.fillRect(55,62,530,height-72);
    ctx.fillStyle='#253f66';
    ctx.font='700 45px sans-serif';
    ctx.fillText('Laporan Revisi',84,118);
    ctx.fillStyle='#6c8ab7';
    ctx.fillRect(84,140,370,10);
    for(let row=0;row<8;row++){
      ctx.fillStyle=row%2?'#a9b9d1':'#8199ba';
      ctx.fillRect(84,179+row*21,432-(row*41)%106,7);
    }
  });
  const display=unlit(0xffffff,{map:document,toneMapped:false});
  mesh(hinge,new THREE.PlaneGeometry(.312,.178),display,0,.109,.009);
  oval(hinge,unlit(0xbdd6ec),0,.205,.009,.0026,.0026,.0023);
  box(laptop,unlit(0x89cdb4),.012,.002,.004,.137,.011,.119);
}

function coconut(root){
  const fruit=group(root,.238,tableY,-.282);
  fruit.name='Kelapa muda';
  fruit.rotation.y=.50;
  const shell=matte(0x9c9a59,.77);
  const husk=matte(0xd1b575,.78);
  const flesh=matte(0xe3d9b2,.66);
  const profile=[
    [0,.006],[.039,.008],[.078,.026],[.098,.064],[.095,.102],[.079,.132],[.057,.153],[.046,.158],
  ].map(([x,y])=>new THREE.Vector2(x,y));
  mesh(fruit,new THREE.LatheGeometry(profile,14),shell);
  column(fruit,husk,.054,.072,.030,0,.141,0,13);
  column(fruit,flesh,.048,.052,.007,0,.156,0,13);
  column(fruit,matte(0x625942,.38),.026,.028,.002,0,.160,0,16);
  const straw=column(fruit,matte(0xe7b55d,.46),.005,.005,.133,-.009,.206,.003,10);
  straw.rotation.z=.24;
  const carving=oval(fruit,matte(0xa48551,.79),-.073,.061,.051,.014,.045,.011);
  carving.rotation.z=-.20;
}

function icedDrink(root,x,z,liquid,reflection,variant){
  const drink=group(root,x,tableY,z);
  const glass=new THREE.MeshPhysicalMaterial({
    color:0xe8f4f1,roughness:.21,clearcoat:.53,clearcoatRoughness:.17,
    opacity:.27,transparent:true,depthWrite:false,envMap:reflection,envMapIntensity:.43,
  });
  const body=column(drink,matte(liquid,.32,{envMap:reflection,envMapIntensity:.31}),.041,.034,.102,0,.056,0);
  const cup=mesh(drink,new THREE.CylinderGeometry(.049,.040,.124,24,1,true),glass,0,.065,0);
  cup.renderOrder=1;
  body.renderOrder=0;
  const rim=mesh(drink,new THREE.TorusGeometry(.049,.0035,8,24),matte(0xe1f1ed,.34,{
    envMap:reflection,envMapIntensity:.51,transparent:true,opacity:.63,
  }),0,.129,0);
  rim.rotation.x=-Math.PI/2;
  const ice=matte(0xd7ddd4,.32,{transparent:true,opacity:.68});
  for(const [offsetX,offsetZ,angle] of [[-.017,.012,.23],[.018,-.004,.72],[.005,.023,1.18]]){
    const chunk=box(drink,ice,.027,.020,.026,offsetX,.114,offsetZ);
    chunk.rotation.set(angle*.12,angle,angle*.20);
  }
  const straw=column(drink,matte(variant?0xcb9345:0x365c58,.58),.004,.004,.112,-.016,.139,.006,9);
  straw.rotation.z=variant?-.23:.18;
  box(drink,matte(0x8a6345,.81),.148,.007,.143,0,.003,0);
}

function stringLights(root,wood){
  const wire=matte(0x33302c,.75);
  const socket=matte(0x382a22,.50);
  const warm=unlit(0xffd29c,{toneMapped:false});
  const filament=unlit(new THREE.Color(0xffe9b4).multiplyScalar(2.2),{toneMapped:false});
  const haloMap=texture(64,64,(ctx,width)=>{
    const gradient=ctx.createRadialGradient(32,32,0,32,32,width*.50);
    gradient.addColorStop(0,'#fff4c996');
    gradient.addColorStop(.34,'#ffd68a4a');
    gradient.addColorStop(1,'#fda23500');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,width,width);
  });
  const halo=new THREE.SpriteMaterial({map:haloMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});

  for(const z of [-1.26,1.77]){
    for(const x of [-2.31,2.31]) box(root,wood,.073,2.53,.078,x,1.265,z);
    const cable=new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-2.31,2.46,z),new THREE.Vector3(0,1.83,z-.05),new THREE.Vector3(2.31,2.46,z),
    );
    mesh(root,new THREE.TubeGeometry(cable,24,.007,7,false),wire);
    for(let i=1;i<9;i++){
      const at=cable.getPoint(i/9);
      column(root,socket,.014,.015,.030,at.x,at.y-.017,at.z,10);
      oval(root,warm,at.x,at.y-.045,at.z,.019,.024,.019);
      oval(root,filament,at.x,at.y-.049,at.z+.006,.005,.010,.005);
      const glow=new THREE.Sprite(halo);
      glow.position.set(at.x,at.y-.049,at.z);
      glow.scale.setScalar(.115);
      root.add(glow);
    }
  }
  const practical=new THREE.PointLight(0xffbf81,1.02,3.7,2);
  practical.position.set(.09,2.12,.15);
  root.add(practical);
}

function wickerTexture(){
  return texture(128,128,(ctx,width,height)=>{
    ctx.fillStyle='#987453';
    ctx.fillRect(0,0,width,height);
    for(let y=0;y<height;y+=8){
      for(let x=0;x<width;x+=10){
        const highlight=(x/10+y/8)%2;
        ctx.fillStyle=highlight?'#bf986b':'#76553f';
        ctx.fillRect(x,y,9,5);
        ctx.fillStyle=highlight?'#94714e':'#ad865f';
        ctx.fillRect(x+3,y+1,3,7);
      }
    }
  });
}

export function createBeachCafe(reflection){
  const root=new THREE.Group();
  root.name='Kafe Pantai';
  const grain=woodGrain();
  const deckWood=matte(0xe4bf96,.69,{map:grain});
  const furniture=matte(0x9e7351,.67,{map:grain});
  const top=matte(0xe8be8e,.54,{map:grain,envMap:reflection,envMapIntensity:.24});
  const wicker=matte(0xcfb591,.84,{map:wickerTexture()});
  deck(root,deckWood);
  rail(root,furniture);
  table(root,furniture,top);
  for(const position of Object.values(beachCast)) chair(root,position,furniture,wicker);
  laptop(root,reflection);
  coconut(root);
  icedDrink(root,-.146,-.197,0x9c603c,reflection,false);
  icedDrink(root,-.554,-.414,0xad854a,reflection,true);
  stringLights(root,furniture);
  return {root};
}
