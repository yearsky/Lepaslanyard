import * as THREE from 'three';

const SEA_Y = -.80;
const SUN = new THREE.Vector3(-.303,.093,-.946).normalize();
const TAU = Math.PI*2;

function seeded(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

function shoreAt(x){
  return -5.38+.34*Math.sin(x*.228)+.38*Math.sin(x*.091+.57);
}

function sandHeight(x,z){
  const relative=z-shoreAt(x);
  const shelf=SEA_Y+.123*Math.min(relative,4.6);
  const roughness=THREE.MathUtils.smoothstep(relative,0,4.5);
  const ripples=roughness*(.035*Math.sin(x*.84+z*.31)+.022*Math.sin(x*1.38-z*.44));
  const dunes=THREE.MathUtils.smoothstep(z,5.3,16.5)*(.23+.19*Math.sin(x*.16+z*.079));
  return shelf+ripples+dunes;
}

function colorMesh(vertices,faces,colors,uvs){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  if(colors) geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  if(uvs) geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function put(root,geo,mat,x=0,y=0,z=0,name=''){
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name=name;
  mesh.position.set(x,y,z);
  root.add(mesh);
  return mesh;
}

const toneMath=`
float hash2(vec2 p){
  return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
float grain(vec2 p){
  vec2 cell=floor(p),a=fract(p);
  a=a*a*(3.0-2.0*a);
  return mix(mix(hash2(cell),hash2(cell+vec2(1.0,0.0)),a.x),
    mix(hash2(cell+vec2(0.0,1.0)),hash2(cell+vec2(1.0,1.0)),a.x),a.y);
}
`;

function sky(root){
  const material=new THREE.ShaderMaterial({
    uniforms:{
      sun:{value:SUN},
      horizon:{value:new THREE.Color(0xfbc49d)},
      peach:{value:new THREE.Color(0xf1a981)},
      blush:{value:new THREE.Color(0xca8ba1)},
      lavender:{value:new THREE.Color(0x9196bb)},
      high:{value:new THREE.Color(0x748bb1)},
      cloudEdge:{value:new THREE.Color(0xffd7ae)},
      cloudDark:{value:new THREE.Color(0xb4818e)},
    },
    side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,
    vertexShader:`
      varying vec3 skyDir;
      void main(){
        skyDir=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
        gl_Position=p.xyww;
      }
    `,
    fragmentShader:`
      uniform vec3 sun,horizon,peach,blush,lavender,high,cloudEdge,cloudDark;
      varying vec3 skyDir;
      ${toneMath}
      void main(){
        vec3 ray=normalize(skyDir);
        float elev=max(ray.y,0.0);
        float facing=max(dot(ray,sun),0.0);
        float diskAngle=acos(clamp(dot(ray,sun),-1.0,1.0));
        float glow=exp(-diskAngle*6.1);
        vec3 color=mix(horizon,peach,smoothstep(.008,.113,elev));
        color=mix(color,blush,smoothstep(.064,.305,elev));
        color=mix(color,lavender,smoothstep(.183,.585,elev));
        color=mix(color,high,smoothstep(.42,.93,elev));
        color=mix(color,vec3(.85,.51,.27),.22*glow+.025*facing);
        float az=atan(ray.x,-ray.z);
        vec2 wind=vec2(az*3.65,ray.y*28.0);
        float aerosol=grain(wind)*.54+grain(wind*2.19+4.2)*.30+grain(wind*4.03-3.0)*.16;
        float seam=smoothstep(.48,.755,aerosol)*smoothstep(.102,.199,elev)*(1.0-smoothstep(.32,.55,elev));
        seam*=smoothstep(.14,.72,grain(vec2(az*4.0,elev*5.5)+17.0));
        vec3 cloud=mix(cloudDark,cloudEdge,glow*.85+.19);
        color=mix(color,cloud,seam*.66);
        float halo=.23*exp(-diskAngle*diskAngle*58.0)+.15*exp(-diskAngle*diskAngle*390.0);
        float ring=1.0-smoothstep(.020,.027,diskAngle);
        float disk=1.0-smoothstep(.0166,.0200,diskAngle);
        color=mix(color,vec3(1.0,.75,.43),halo)+vec3(.64,.49,.26)*ring*.36;
        color=mix(color,vec3(1.12,1.02,.74),disk);
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh=put(root,new THREE.SphereGeometry(38,48,28),material,0,0,0,'Golden Sunset and Horizon Haze');
  mesh.frustumCulled=false;
  mesh.renderOrder=-999;
}

function oceanGrid(){
  const columns=112,rows=112,positions=[],indices=[];
  for(let j=0;j<=rows;j++){
    const t=j/rows;
    const z=-3.66-329.0*t*t*t;
    for(let i=0;i<=columns;i++){
      const k=i/columns*2-1;
      positions.push(Math.sign(k)*260.0*Math.abs(k)**2.22,SEA_Y,z);
    }
  }
  for(let j=0;j<rows;j++){
    for(let i=0;i<columns;i++){
      const a=j*(columns+1)+i,b=a+columns+1;
      indices.push(a,a+1,b,a+1,b+1,b);
    }
  }
  return colorMesh(positions,indices);
}

function ocean(root){
  const clock={value:0};
  const material=new THREE.ShaderMaterial({
    uniforms:{
      clock,sun:{value:SUN},
      deep:{value:new THREE.Color(0x53576e)},
      teal:{value:new THREE.Color(0x627e8c)},
      shallow:{value:new THREE.Color(0x9d827d)},
      reflectionA:{value:new THREE.Color(0xf2aa85)},
      mist:{value:new THREE.Color(0xfbc49d)},
      foam:{value:new THREE.Color(0xffe1ca)},
    },
    vertexShader:`
      uniform float clock;
      varying vec3 seaWorld;
      varying vec2 seaSlope;
      varying float seaHeight;
      void addWave(vec2 p,vec2 direction,float k,float amplitude,float speed,inout float h,inout vec2 derivative){
        float a=dot(p,direction)*k-clock*speed;
        h+=amplitude*sin(a);
        derivative+=amplitude*k*cos(a)*direction;
      }
      float coast(float x){
        return -5.38+.34*sin(x*.228)+.38*sin(x*.091+.57);
      }
      void main(){
        vec3 p=position;
        vec2 l=p.xz;
        float farFromCoast=max(0.0,coast(p.x)-p.z);
        float amplitude=.57+.43*smoothstep(0.0,7.1,farFromCoast);
        float fade=1.0-.90*smoothstep(96.0,320.0,farFromCoast);
        float h=0.0;vec2 derivative=vec2(0.0);
        addWave(l,vec2(.150,.989),1.39,.099,1.15,h,derivative);
        addWave(l,vec2(-.298,.955),2.53,.046,1.82,h,derivative);
        addWave(l,vec2(.578,.816),4.38,.024,2.22,h,derivative);
        addWave(l,vec2(-.877,.481),6.12,.013,3.33,h,derivative);
        float wash=.024*sin(clock*1.28+p.x*.57)*exp(-farFromCoast*.45);
        p.y+=h*amplitude*fade+wash;
        seaHeight=h;
        seaSlope=derivative*amplitude*fade;
        seaWorld=(modelMatrix*vec4(p,1.0)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(seaWorld,1.0);
      }
    `,
    fragmentShader:`
      uniform float clock;
      uniform vec3 sun,deep,teal,shallow,reflectionA,mist,foam;
      varying vec3 seaWorld;
      varying vec2 seaSlope;
      varying float seaHeight;
      ${toneMath}
      float coast(float x){return -5.38+.34*sin(x*.228)+.38*sin(x*.091+.57);}
      void main(){
        vec2 p=seaWorld.xz;
        float offshore=coast(p.x)-p.y;
        float distanceToEye=distance(seaWorld,cameraPosition);
        float detailFade=1.0-smoothstep(66.0,175.0,distanceToEye);
        vec2 d=seaSlope;
        d.x+=(.045*sin(p.y*15.5+p.x*4.8-clock*4.9)+.023*cos(p.y*7.1-p.x*9.3-clock*2.7))*detailFade;
        d.y+=(.091*sin(p.y*13.95-p.x*3.5-clock*5.4)+.042*cos(p.x*4.1+p.y*9.6-clock*2.5))*detailFade;
        vec3 n=normalize(vec3(-d.x,1.0,-d.y));
        vec3 v=normalize(cameraPosition-seaWorld);
        float grazing=pow(1.0-max(dot(n,v),0.0),3.5);
        float low=grain(p*vec2(.25,.36)+vec2(0.0,-clock*.12));
        vec3 base=mix(deep,teal,.36+.24*low+.11*sin(seaHeight*11.0));
        base=mix(shallow,base,smoothstep(-.35,5.8,offshore));
        vec3 r=reflect(-v,n);
        float sunPath=exp(-pow(length(normalize(p-cameraPosition.xz)-normalize(sun.xz))*4.3,2.0));
        vec3 reflected=mix(vec3(.53,.42,.55),reflectionA,.37+.34*sunPath);
        base=mix(base,reflected,grazing*.66);

        vec3 halfWay=normalize(sun+v);
        float highlight=max(dot(n,halfWay),0.0);
        float wind=grain(p*vec2(4.3,12.2)+vec2(clock*.39,-clock*1.05));
        float shards=smoothstep(.24,.77,wind);
        float broad=pow(highlight,70.0)*sunPath;
        float fine=pow(highlight,290.0)*sunPath;
        float ribbons=smoothstep(.2,.77,grain(p*vec2(.49,4.19)+vec2(11.0,-clock*.92)));
        base+=vec3(.26,.102,.029)*broad*(.38+shards*.61);
        base+=vec3(1.84,1.07,.42)*fine*(.43+.8*shards);
        base+=vec3(.34,.124,.045)*sunPath*ribbons*pow(max(dot(r,sun),0.0),41.0)*
          smoothstep(10.0,18.0,distanceToEye);

        float wash=.29*sin(clock*1.29+p.x*.71)+.11*sin(clock*2.03+p.x*.24);
        float edge=abs(offshore+.085+wash*.60);
        float noise=grain(p*vec2(6.2,13.9)-vec2(.0,clock*.61));
        float margin=(1.0-smoothstep(.011,.094+noise*.135,edge))*smoothstep(.25,.88,noise);
        float rollers=max(cos(offshore*2.32+clock*1.94+p.x*.14
          +(grain(p*vec2(1.16,.55))-.5)*1.54),0.0);
        float broken=smoothstep(.34,.66,grain(p*vec2(2.03,1.6)+clock*.11));
        float surf=pow(rollers,20.0)*broken*exp(-max(offshore,0.0)*.18)*smoothstep(-.38,.41,offshore);
        float foamMix=clamp((margin*.64+surf*(.74+.38*noise))*detailFade,0.0,.91);
        base=mix(base,foam,foamMix);
        float horizonHaze=smoothstep(53.0,306.0,distanceToEye);
        base=mix(base,mist,pow(horizonHaze,.74)*.91);
        gl_FragColor=vec4(base,1.0);
        #include <colorspace_fragment>
      }
    `,
    toneMapped:false,
  });
  const water=put(root,oceanGrid(),material,0,0,0,'Meshed Ocean Waves, Breakers, and Foam');
  water.frustumCulled=false;
  return time=>{clock.value=time;};
}

function sandGrain(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=320;
  const ctx=canvas.getContext('2d'),rand=seeded(491);
  ctx.fillStyle='#e3d9cd';ctx.fillRect(0,0,320,320);
  for(let i=0;i<2150;i++){
    const x=rand()*320,y=rand()*320;
    ctx.fillStyle=i%3?'#76695139':'#fff9e674';
    ctx.fillRect(x,y,.5+rand()*1.34,.4+rand()*1.19);
  }
  for(let i=0;i<37;i++){
    const x=rand()*320,y=rand()*320,r=3.4+rand()*16;
    const smear=ctx.createRadialGradient(x,y,0,x,y,r);
    smear.addColorStop(0,i%2?'#8f76582a':'#fff2da38');
    smear.addColorStop(1,'#ffffff00');
    ctx.fillStyle=smear;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function coast(root){
  const positions=[],indices=[],colors=[],uvs=[];
  const near=new THREE.Color(0xca915e),wet=new THREE.Color(0xa37165),dune=new THREE.Color(0xd6aa79);
  const dry=new THREE.Color(0xe3b584),patch=new THREE.Color(0xcba276);
  const c=new THREE.Color();
  const xs=124, rows=78;
  for(let j=0;j<=rows;j++){
    const delta=j<=46?24.0-(j/46)**.63*24.0:-(j-46)*8.7/32;
    for(let i=0;i<=xs;i++){
      const u=i/xs*2-1;
      const x=Math.sign(u)*65*Math.abs(u)**1.72;
      const z=shoreAt(x)+delta;
      const y=sandHeight(x,z);
      const tint=.50+.14*Math.sin(x*.48+z*.52)+.15*Math.sin(x*.86-z*.33);
      c.copy(wet).lerp(near,THREE.MathUtils.smoothstep(delta,-.40,1.85)).lerp(dry,
        THREE.MathUtils.smoothstep(delta,1.65,3.34));
      c.lerp(dune,THREE.MathUtils.smoothstep(delta,3.4,13.0)*.46);
      c.lerp(patch,tint*.16);
      positions.push(x,y,z);colors.push(c.r,c.g,c.b);uvs.push(x*.62,z*.62);
    }
  }
  for(let j=0;j<rows;j++) for(let i=0;i<xs;i++){
    const a=j*(xs+1)+i,b=a+xs+1;
    indices.push(a,a+1,b,a+1,b+1,b);
  }
  const mat=new THREE.MeshStandardMaterial({color:0xffffff,map:sandGrain(),vertexColors:true,
    roughness:.89,metalness:0});
  const beach=put(root,colorMesh(positions,indices,colors,uvs),mat,0,0,0,'Graded Sand Dunes and Wet Tidal Beach');
  beach.receiveShadow=true;
}

function seasideRocks(root){
  const rock=new THREE.IcosahedronGeometry(1,1);
  const materials=[0x6e6071,0x706369,0x8a746e,0x5a586c].map(color=>
    new THREE.MeshStandardMaterial({color,roughness:.88,flatShading:true}));
  const stones=[
    [-4.52,-6.42,.62,.39,.58],[-4.11,-6.14,.49,.26,.54],[-4.82,-6.11,.28,.23,.30],
    [-3.46,-5.64,.21,.13,.27],[-5.19,-6.91,.31,.19,.32],[3.73,-6.77,.46,.31,.56],
    [4.23,-7.01,.59,.38,.46],[4.62,-6.65,.25,.24,.32],[3.3,-6.23,.23,.14,.28],
    [-7.88,-9.93,.82,.49,.95],[-8.32,-10.28,.47,.40,.62],[7.7,-10.71,.44,.25,.51],
    [-22,-30.0,2.19,1.06,1.93],[-24,-31.0,1.71,.67,1.27],[-25.4,-33.0,1.47,.71,1.66],
    [26,-36.0,2.13,1.11,1.82],[27.7,-36.8,1.33,.82,1.19],
  ];
  const rand=seeded(279);
  for(const [i,[x,z,w,h,d]] of stones.entries()){
    const base=z<shoreAt(x)?SEA_Y:sandHeight(x,z);
    const boulder=put(root,rock,materials[i%materials.length],x,base+h*.35,z,'Coastal Basalt Rock');
    boulder.scale.set(w,h,d);
    boulder.rotation.set(rand()*.38-.19,rand()*TAU,rand()*.34-.17);
    boulder.castShadow=z>-12;boulder.receiveShadow=z>-12;
  }
}

function dunePlants(root){
  const rand=seeded(972183);
  const blade=colorMesh([0,0,0,-.016,.094,.005,.018,.098,.008,-.012,.202,.036,.016,.202,.035,.001,.318,.10],
    [0,2,1,1,2,4,1,4,3,3,4,5]);
  const bladeMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.90,side:THREE.DoubleSide});
  const palette=[0x798052,0x8d8e5e,0x636b49,0xa49960,0xb5a471];
  const tuft=new THREE.InstancedMesh(blade,bladeMat,590);
  tuft.name='Low Dune Grasses';
  const dummy=new THREE.Object3D();
  for(let i=0;i<tuft.count;i++){
    const edge=i<304;
    const sign=rand()>.5?1:-1;
    const x=edge?sign*(2.52+Math.pow(rand(),1.4)*6.0):(rand()-.5)*34;
    const z=edge?-3.58+rand()*10.33:3.12+rand()*15.2;
    const y=sandHeight(x,z)+.004;
    dummy.position.set(x,y,z);
    dummy.rotation.set(.23*(rand()-.5),rand()*TAU,.33*(rand()-.5));
    const scale=.50+rand()*.88;
    dummy.scale.set(scale*(.63+rand()*.44),scale,scale);
    dummy.updateMatrix();
    tuft.setMatrixAt(i,dummy.matrix);
    tuft.setColorAt(i,new THREE.Color(palette[Math.floor(rand()*palette.length)]));
  }
  root.add(tuft);

  // Dense low, broad coastal plant clusters catch the warmer light behind the café.
  const coastalBlade=colorMesh(
    [0,0,0,-.049,.201,.015,.050,.204,.017,0,.222,.024,
      -.046,.362,.096,.039,.364,.095,0,.378,.102,
      -.022,.466,.201,.021,.462,.188,0,.477,.209,.008,.487,.354],
    [0,1,3,0,3,2,1,4,6,1,6,3,3,6,5,3,5,2,4,7,9,4,9,6,
      6,9,8,6,8,5,7,10,9,9,10,8],
  );
  const clusters=[
    [-6.15,5.4,1.15],[-4.88,3.31,.86],[-3.62,4.38,1.29],[-2.37,5.86,.98],
    [-1.47,3.87,1.10],[-.52,6.31,.95],[.29,4.16,1.07],[1.2,5.73,1.22],
    [2.4,3.72,.89],[3.37,4.98,1.22],[4.62,4.12,1.15],[5.73,6.07,.84],
    [7.35,5.12,1.06],[-3.36,9.19,1.55],[-.48,9.93,1.38],[3.01,8.83,1.48],
  ];
  const undergrowth=new THREE.InstancedMesh(coastalBlade,bladeMat,clusters.length*18);
  undergrowth.name='Pandan and Coastal Dune Plants behind Café';
  const hues=[0x6f754a,0x556445,0x747a4c,0x8a8756,0x576847,0xaaa26b];
  for(const [index,[cx,cz,height]] of clusters.entries()){
    for(let i=0;i<18;i++){
      const angle=i*2.399+index*.91;
      const spread=.089+rand()*.35;
      const x=cx+spread*Math.sin(angle),z=cz+spread*Math.cos(angle);
      dummy.position.set(x,sandHeight(x,z)+.005,z);
      dummy.rotation.set((rand()-.39)*.62,angle,(rand()-.5)*.42);
      const scale=height*(.59+rand()*.61);
      dummy.scale.set(scale*(.71+rand()*.47),scale,scale);
      dummy.updateMatrix();
      undergrowth.setMatrixAt(index*18+i,dummy.matrix);
      undergrowth.setColorAt(index*18+i,new THREE.Color(hues[Math.floor(rand()*hues.length)]));
    }
  }
  root.add(undergrowth);

  const shrubGeo=new THREE.IcosahedronGeometry(1,1);
  const shrubs=[0x63694b,0x707451,0x66684d,0x8b815c].map(color=>
    new THREE.MeshStandardMaterial({color,roughness:.99,flatShading:true}));
  for(let i=0;i<36;i++){
    const x=(rand()-.5)*46, z=8+rand()*22;
    const size=.41+rand()*.97;
    const shape=put(root,shrubGeo,shrubs[i%shrubs.length],x,sandHeight(x,z)+size*.13,z);
    shape.scale.set(size*(1.3+rand()),size*.39,size*(.82+rand()*.23));
    shape.rotation.y=rand()*TAU;
  }
  const bluff=new THREE.IcosahedronGeometry(1,2);
  const heath=new THREE.MeshStandardMaterial({color:0x887967,roughness:1,flatShading:true});
  for(const [x,z,w,h,d] of [[-17,24,12,1.7,6],[-4,26,8,.99,5],[7,28,9,1.23,6],[17,25,11,1.8,6]]){
    const shape=put(root,bluff,heath,x,-.46,z,'Distant Dune Ridge');
    shape.scale.set(w,h,d);
    shape.rotation.y=rand()*.46-.23;
  }
}

function palmTrunk(group,height,bendX,bendZ){
  const positions=[],faces=[],colors=[];
  const sections=52,sides=10;
  const trunk=new THREE.Color(0x81654c),ridge=new THREE.Color(0xa78b68),shadow=new THREE.Color(0x5b493a);
  const c=new THREE.Color();
  for(let j=0;j<=sections;j++){
    const t=j/sections;
    const curvature=t*t;
    const collar=j%4===0?.012:j%4===1?.004:0;
    const radius=(.133-.066*t)*1.06+collar+(1-t)**7*.044;
    for(let i=0;i<sides;i++){
      const a=i/sides*TAU+Math.sin(t*9)*.032;
      const q=radius*(1+.039*Math.sin(a*3.0+t*3));
      positions.push(bendX*curvature+Math.cos(a)*q,t*height,bendZ*curvature+Math.sin(a)*q);
      c.copy(trunk).lerp(j%4===0?ridge:shadow,j%4===0?.52:.18+.11*Math.sin(a*2+t*6));
      colors.push(c.r,c.g,c.b);
    }
  }
  for(let j=0;j<sections;j++) for(let i=0;i<sides;i++){
    const a=j*sides+i,b=j*sides+(i+1)%sides,c=a+sides,d=b+sides;
    faces.push(a,c,b,b,c,d);
  }
  const bark=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91});
  const tree=put(group,colorMesh(positions,faces,colors),bark,0,0,0,'Curved Palm Trunk');
  tree.castShadow=true;
}

function palmFrond(length,width,lift,drop,shadeIndex,material){
  const positions=[],faces=[],colors=[];
  const edge=new THREE.Color(shadeIndex%3===0?0x7e8e4d:0x507043);
  const facing=new THREE.Color(shadeIndex%2===0?0x83914f:0x647846);
  const shadow=new THREE.Color(0x38513c),tone=new THREE.Color();
  const center=t=>[.036*Math.sin(t*4.05),lift*Math.sin(t*3.0)-drop*t*t,length*t];
  function panel(points,tints,triangles){
    const start=positions.length/3;
    points.forEach(point=>positions.push(...point));
    tints.forEach(color=>colors.push(color.r,color.g,color.b));
    triangles.forEach(index=>faces.push(start+index));
  }
  for(let i=0;i<14;i++){
    const ta=i/14,tb=(i+1)/14,a=center(ta),b=center(tb);
    const wa=.017*(1-ta)+.002,wb=.017*(1-tb)+.002;
    panel([[a[0]-wa,a[1],a[2]],[a[0]+wa,a[1]+.009,a[2]],[b[0]-wb,b[1],b[2]],[b[0]+wb,b[1]+.009,b[2]]],
      [shadow,facing,shadow,facing],[0,1,2,1,3,2]);
  }
  for(let i=0;i<13;i++){
    const t=.08+i*.066;
    const span=width*(Math.sin(t*Math.PI)**.72)*(1.05-.22*t);
    for(const side of [-1,1]){
      const a=center(t),b=center(t+.05),edgeX=b[0]+side*span;
      const rib=tone.copy(edge).lerp(shadow,.08+.18*(i%3));
      const mid=[a[0]+side*.64*span,a[1]-.033-.09*span,a[2]+.103+.08*(1-t)];
      const tip=[edgeX,b[1]-.10-.13*span,b[2]+.151+.13*(1-t)];
      panel([a,[mid[0],mid[1]-.012,mid[2]-.061],mid,tip,[mid[0],mid[1]-.007,mid[2]+.075],b],
        [shadow,shadow,rib,facing,edge,facing],[0,1,2,1,3,2,2,3,4,0,2,5,2,4,5]);
    }
  }
  const geo=colorMesh(positions,faces,colors);
  return new THREE.Mesh(geo,material);
}

function palms(root){
  const foliage=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,side:THREE.DoubleSide});
  const fruit=new THREE.MeshStandardMaterial({color:0x827147,roughness:.85});
  const coconut=new THREE.SphereGeometry(.083,10,7);
  const rand=seeded(77713);
  const trees=[];
  for(const [index,[x,z,height,bendX,bendZ]] of [
    [-2.87,-3.59,3.46,-.41,.16],
    [3.16,-3.87,3.85,.32,-.11],
    [3.81,4.32,3.32,-.29,.11],
  ].entries()){
    const tree=new THREE.Group();
    tree.name='Wind-Animated Coconut Palm '+(index+1);
    tree.position.set(x,sandHeight(x,z),z);
    root.add(tree);
    palmTrunk(tree,height,bendX,bendZ);
    const crown=new THREE.Group();
    crown.position.set(bendX,height,bendZ);
    tree.add(crown);
    const fronds=[];
    for(let i=0;i<12;i++){
      const growth=.91+rand()*.34;
      const blade=palmFrond((i<7?1.50:1.11)*growth,.24+rand()*.12,.31+rand()*.28,
        i<7?.52+rand()*.25:.17+rand()*.25,i,foliage);
      const angle=(i%7)*TAU/7+index*.42+(i>6?.48:0);
      blade.rotation.order='YXZ';
      blade.rotation.y=angle;
      blade.position.y=i<7?-.031:.022;
      blade.castShadow=i<7;
      crown.add(blade);
      fronds.push({blade,pitch:i<7?-.07:-.22,phase:i*.93});
    }
    for(let j=0;j<5;j++){
      const a=j*TAU/5;
      put(crown,coconut,fruit,.08*Math.cos(a),-.11-(j%2)*.032,.08*Math.sin(a));
    }
    trees.push({tree,crown,fronds,phase:index*1.71});
  }
  return time=>{
    for(const {tree,crown,fronds,phase} of trees){
      const wind=Math.sin(time*.91+phase);
      tree.rotation.set(.006*Math.cos(time*.88+phase),0,.010*wind);
      crown.rotation.set(.034*Math.sin(time*1.09+phase),0,.042*wind);
      for(const {blade,pitch,phase:k} of fronds){
        blade.rotation.x=pitch+.085*Math.sin(time*1.27+phase+k)+.022*wind;
        blade.rotation.z=.054*Math.cos(time*.96+phase+k);
      }
    }
  };
}

function gullWing(side,cream,ink){
  const wing=new THREE.Group();
  wing.position.x=side*.043;
  const middle=[
    [0,0,.064],[side*.16,.048,.061],[side*.253,.034,.032],
    [side*.202,-.018,-.065],[side*.102,-.024,-.082],[0,-.014,-.052],
  ];
  const outer=[
    [side*.216,.039,.047],[side*.308,.027,.045],[side*.423,-.011,.002],[side*.435,-.024,-.037],
    [side*.341,-.029,-.042],[side*.253,-.011,-.072],[side*.192,-.012,-.059],
  ];
  put(wing,colorMesh(middle.flat(),[0,1,5,1,2,5,2,4,5,2,3,4]),cream);
  put(wing,colorMesh(outer.flat(),[0,1,6,1,2,6,2,3,5,2,5,6,3,4,5]),ink);
  return wing;
}

function gulls(root){
  const feather=new THREE.MeshStandardMaterial({color:0xe2d5c5,roughness:.80,side:THREE.DoubleSide});
  const slate=new THREE.MeshStandardMaterial({color:0x4d4b56,roughness:.88,side:THREE.DoubleSide});
  const ivory=new THREE.MeshStandardMaterial({color:0xc7bbb3,roughness:.80});
  const bill=new THREE.MeshStandardMaterial({color:0xab754e,roughness:.83});
  const oval=new THREE.SphereGeometry(1,12,8);
  const profiles=[
    [-5.37,-14.2,2.39,.95,0],[-3.28,-16.3,3.0,.83,.81],[-1.80,-12.2,1.77,.76,1.71],
    [-.31,-20,3.2,.86,2.54],
  ];
  const birds=[];
  for(const [index,[x,z,y,scale,phase]] of profiles.entries()){
    const bird=new THREE.Group();
    bird.name='Flying 3D Gull '+(index+1);
    bird.scale.setScalar(scale);
    root.add(bird);
    const body=put(bird,oval,ivory,0,0,0);body.scale.set(.066,.054,.153);
    const head=put(bird,oval,ivory,0,.025,.126);head.scale.set(.051,.047,.050);
    const beak=put(bird,new THREE.ConeGeometry(.014,.054,6),bill,0,.021,.176);
    beak.rotation.x=Math.PI/2;
    put(bird,colorMesh([-.032,-.002,-.083,.032,-.002,-.083,.075,-.016,-.232,0,-.024,-.21,-.075,-.016,-.232],
      [0,1,3,0,3,4,1,2,3]),feather);
    const left=gullWing(1,feather,slate), right=gullWing(-1,feather,slate);
    bird.add(left,right);
    birds.push({bird,left,right,x,z,y,phase});
  }
  return time=>{
    for(const {bird,left,right,x,y,z,phase} of birds){
      const t=time*.19+phase;
      bird.position.set(x+Math.sin(t)*.86,y+.22*Math.sin(t*1.29+phase),z+Math.cos(t*.88)*1.21);
      const dx=.1634*Math.cos(t),dz=-.2023*Math.sin(t*.88);
      bird.rotation.set(.069*Math.cos(t+phase),Math.atan2(dx,dz),.22*Math.sin(t*.81),'YXZ');
      const glide=.24+.27*(1+Math.sin(time*.77+phase));
      const flap=.14+glide*Math.sin(time*8.25+phase);
      left.rotation.z=flap;
      right.rotation.z=-flap;
    }
  };
}

export function createBeachEnvironment(){
  const root=new THREE.Group();
  root.name='Golden Sunset Coastal Environment';
  sky(root);
  coast(root);
  const updateOcean=ocean(root);
  seasideRocks(root);
  dunePlants(root);
  const updatePalms=palms(root);
  const updateGulls=gulls(root);
  function update(time){
    updateOcean(time);
    updatePalms(time);
    updateGulls(time);
  }
  update(0);
  return {root,update};
}
