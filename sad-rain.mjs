import * as THREE from 'three';

function drizzle(uniforms,indoor) {
  const count=indoor?168:480;
  const positions=[],uv=[],detail=[],triangles=[];
  let seed=3187;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  for(let i=0;i<count;i++){
    const x=indoor?-1.75+3.50*random():-3.34+7.18*random();
    const z=indoor?-.69-1.45*random():-1.10-4.46*random();
    const drop=[random(),.42+.41*random(),.029+.108*random(),.35+.65*random()];
    const corner=i*4;
    positions.push(x,0,z,x,0,z,x,0,z,x,0,z);
    uv.push(0,0,1,0,1,1,0,1);
    for(let j=0;j<4;j++) detail.push(...drop);
    triangles.push(corner,corner+1,corner+2,corner,corner+2,corner+3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('drop',new THREE.Float32BufferAttribute(detail,4));
  geometry.setIndex(triangles);
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      uniform float effectTime;
      attribute vec4 drop;
      varying vec2 rainUV;
      varying float glint;
      void main(){
        float fall=fract(drop.x+effectTime*drop.y);
        vec3 p=position;
        p.y=${indoor?'2.53-fall*2.61':'3.09-fall*3.15'}+uv.y*drop.z;
        p.x+=.26*fall-uv.y*drop.z*.20+(uv.x-.5)*(.004+.006*drop.w);
        rainUV=uv;
        glint=drop.w*smoothstep(0.,.085,fall)*(1.-smoothstep(.91,1.,fall));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float mood;
      varying vec2 rainUV;
      varying float glint;
      void main(){
        float glimmer=(1.-rainUV.y)*smoothstep(0.,.17,rainUV.y);
        float softEdge=smoothstep(0.,.22,rainUV.x)*(1.-smoothstep(.78,1.,rainUV.x));
        gl_FragColor=vec4(.22,.45,.75,mood*.44*glint*glimmer*softEdge);
        #include <colorspace_fragment>
      }`,
  });
  const rain=new THREE.Mesh(geometry,material);
  rain.name='Rintik Hujan Sorot Sendu';
  rain.frustumCulled=false;
  return rain;
}

function mist(uniforms,indoor) {
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec2 hazeUV;
      void main(){
        hazeUV=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float effectTime;
      uniform float mood;
      varying vec2 hazeUV;
      void main(){
        vec2 p=hazeUV;
        p.x+=.060*sin(effectTime*.29+p.y*3.);
        float haze=1.-smoothstep(.10,.50,distance(p,vec2(.39,.47)));
        haze+=.56*(1.-smoothstep(.03,.48,distance(p,vec2(.79,.35))));
        float edge=smoothstep(0.,.15,hazeUV.x)*(1.-smoothstep(.85,1.,hazeUV.x));
        edge*=smoothstep(0.,.12,p.y)*(1.-smoothstep(.83,1.,p.y));
        gl_FragColor=vec4(.075,.16,.36,mood*.17*haze*edge);
        #include <colorspace_fragment>
      }`,
  });
  const haze=new THREE.Mesh(new THREE.PlaneGeometry(indoor?3.56:7.2,indoor?2.55:3.72),material);
  haze.name='Kabut Biru Sorot Sendu';
  haze.position.set(indoor?0:-.84,indoor?1.26:1.37,indoor?-1.91:-2.35);
  return haze;
}

export function createSadSpotlight(scene,set,subject,{hemi,warm,fill,rimLight},indoor=false){
  const uniforms={effectTime:{value:0},mood:{value:0}};
  const group=new THREE.Group();
  group.name=indoor?'Sorot Sendu Bima':'Sorot Sendu Arif';
  const originX=indoor?subject.x:0;
  group.position.x=originX;
  group.visible=false;
  group.add(mist(uniforms,indoor),drizzle(uniforms,indoor));
  const spot=new THREE.SpotLight(0xc4dcff,0,6,.37,.73,2);
  spot.name=indoor?'Sorot Biru Atas Bima':'Sorot Biru Atas Arif';
  const localX=subject.x-originX;
  spot.position.set(localX+.055,2.69,subject.z+1.06);
  spot.target.position.set(localX+.034,1.29,subject.z+.082);
  group.add(spot,spot.target);
  scene.add(group);

  const practicals=[];
  const flats=new Map();
  const halos=new Map();
  set.traverse(object=>{
    if(object.isLight) practicals.push([object,object.intensity]);
    const m=object.material;
    if(m?.isMeshBasicMaterial&&!flats.has(m)) flats.set(m,m.color.clone());
    if(m?.isSpriteMaterial&&!halos.has(m)) halos.set(m,m.opacity);
  });
  const channels=[
    [scene,'background',0x080f24],[scene.fog,'color',0x152540],
    [hemi,'color',0x9ab8f6],[hemi,'groundColor',0x404d6b],
    [fill,'color',0x9dc9ff],[rimLight,'color',0x87afe8],
  ].map(([object,property,color])=>({object,property,cool:new THREE.Color(color),original:new THREE.Color()}));
  const lights=[[hemi,.49],[warm,.15],[fill,indoor?.32:.45],[rimLight,indoor?.47:.85]]
    .map(([light,end])=>({light,end,original:0}));
  let wasActive=false;
  let fogDensity;

  return function applySadSpotlight(amount=0,time=0,wallet=false){
    if(!amount&&!wasActive) return;
    if(!wasActive){
      for(const entry of channels) entry.original.copy(entry.object[entry.property]);
      for(const entry of lights) entry.original=entry.light.intensity;
      fogDensity=scene.fog.density;
    }
    for(const {object,property,cool,original} of channels) object[property].copy(original).lerp(cool,amount);
    for(const {light,end,original} of lights){
      const dim=wallet&&light===hemi?original*.20:end;
      light.intensity=THREE.MathUtils.lerp(original,dim,amount);
    }
    const practicalFade=wallet?.80:.93;
    for(const [light,intensity] of practicals) light.intensity=intensity*(1-practicalFade*amount);
    for(const [material,color] of flats) material.color.copy(color).multiplyScalar(1-.88*amount);
    for(const [material,opacity] of halos) material.opacity=opacity*(1-.95*amount);
    scene.fog.density=THREE.MathUtils.lerp(fogDensity,indoor?.095:.151,amount);

    wasActive=amount>0;
    group.visible=wasActive;
    spot.position.y=indoor?2.46:wallet?2.51:2.69;
    spot.position.z=subject.z+(wallet?1.16:1.06);
    spot.intensity=(indoor?8.70:wallet?9.4:8.6)*amount;
    uniforms.mood.value=amount*(indoor?.82:1);
    uniforms.effectTime.value=time;
  };
}
