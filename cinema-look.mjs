import * as THREE from 'three';

const actorMaterials = {
  skin: {roughness:.53, detail:[.98,1,.11,.10]},
  blush: {roughness:.55, detail:[.98,1,.09,.08]},
  lip: {roughness:.49},
  'lower lip': {roughness:.47},
  hair: {roughness:.49},
  shine: {roughness:.43, reflection:.19},
  iris: {roughness:.38, reflection:.25},
  shirt: {roughness:.76, detail:[1.47,1.6,.19,.12]},
  undershirt: {roughness:.78, detail:[1.47,1.6,.15,.09]},
  pants: {roughness:.79, detail:[1.35,1.5,.15,.10]},
  trim: {roughness:.64},
  lanyard: {roughness:.66},
  'ivory sclera': {roughness:.34, reflection:.23},
  'glasses acetate': {roughness:.25, reflection:.43},
  'sneaker leather': {roughness:.47},
};

export function createSurfaceGrain() {
  const size=128;
  const pixels=new Uint8Array(size*size);
  let seed=1621;
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    pixels[i]=seed>>>24;
  }
  const grain=new THREE.DataTexture(pixels,size,size,THREE.RedFormat);
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
  grain.magFilter=THREE.LinearFilter;
  grain.minFilter=THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps=true;
  grain.needsUpdate=true;
  return grain;
}

function addSurfaceDetail(material, values, grain) {
  const profile = new THREE.Vector4(...values);
  // Use the authored position before armature and morph deformation. The GLBs
  // are UV-less and the detail has to stay attached when a character moves.
  material.onBeforeCompile = shader => {
    shader.uniforms.cinemaDetail = {value:profile};
    shader.uniforms.cinemaGrain = {value:grain};
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCinemaPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCinemaPosition = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCinemaPosition;\nuniform vec4 cinemaDetail;\nuniform sampler2D cinemaGrain;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 grainUv = vec2(dot(vCinemaPosition, vec3(.84,.17,.42)),
                            dot(vCinemaPosition, vec3(-.16,.93,-.26)));
        float detailContrast = texture2D(cinemaGrain, grainUv * cinemaDetail.x * vec2(1.0,cinemaDetail.y)).r - .5;
        diffuseColor.rgb *= 1.0 + detailContrast * cinemaDetail.z;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + detailContrast * cinemaDetail.w, 0.12, 1.0);`);
  };
  material.customProgramCacheKey = () => 'cinema-rest-position-detail';
}

export function applyCharacterLook(model, grain) {
  const materials = new Map();
  const reflectedMaterials = [];
  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material?.isMeshStandardMaterial) return;
    const original = mesh.material;
    const key = original.name.split(' · ').at(-1).toLowerCase();
    if (!Object.hasOwn(actorMaterials,key)) return;
    if (!materials.has(original)) {
      const {roughness,reflection,detail} = actorMaterials[key];
      const material = original.clone();
      material.roughness = roughness;
      if (reflection) {
        material.envMapIntensity = reflection;
        reflectedMaterials.push(material);
      }
      if (detail) addSurfaceDetail(material,detail,grain);
      materials.set(original,material);
    }
    mesh.material = materials.get(original);
  });
  return reflectedMaterials;
}

const nightClothes = {
  arif: {shirt:0x865061, trim:0xa96d7b},
  damar: {shirt:0x54728e, trim:0x7291aa, undershirt:0x43434b},
  bima: {shirt:0x8fb59a, trim:0xafccb3},
};

export function createNightWardrobe(model,id) {
  const palette=nightClothes[id];
  const colors=new Map();
  model.traverse(mesh=>{
    const material=mesh.material;
    if(!mesh.isMesh||!material?.isMeshStandardMaterial||colors.has(material)) return;
    const part=material.name.split(' · ').at(-1).toLowerCase();
    if(Object.hasOwn(palette,part)) colors.set(material,{original:material.color.clone(),night:new THREE.Color(palette[part])});
  });
  return isNight=>{
    for(const [material,{original,night}] of colors) material.color.copy(isNight?night:original);
  };
}

function reflectedStage(generator, fill, panels) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(fill);
  for (const [position, size, color, intensity] of panels) {
    const material = new THREE.MeshBasicMaterial({
      color:new THREE.Color(color).multiplyScalar(intensity),
      toneMapped:false,
    });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(...size),material);
    panel.position.set(...position);
    panel.lookAt(0,0,0);
    scene.add(panel);
  }
  const target = generator.fromScene(scene,.045,.1,16,{size:128});
  for (const panel of scene.children) {
    panel.geometry.dispose();
    panel.material.dispose();
  }
  return target.texture;
}

export function createSceneReflections(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return {warkop:null,trotoar:null};
  const generator = new THREE.PMREMGenerator(renderer);
  const reflections = {
    warkop:reflectedStage(generator,0x252125,[
      [[-.8,2.1,2.9],[2.5,1.65],0xffe1b7,3.0],
      [[1.3,1,-2.4],[1.2,.75],0x7898c5,1.55],
      [[-.31,2.7,.25],[.6,.25],0xffc18a,4.6],
    ]),
    trotoar:reflectedStage(generator,0x1e3046,[
      [[-.35,2.9,1.8],[3.6,2.1],0xb3c9e5,2.05],
      [[-1.4,1.35,2.6],[1.1,.72],0xffce94,2.65],
      [[1.4,1.5,-2.2],[2.2,1.25],0x7ea9cb,2.15],
    ]),
  };
  generator.dispose();
  return reflections;
}

export function createLobbyReflection(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null;
  const generator = new THREE.PMREMGenerator(renderer);
  const reflection = reflectedStage(generator,0x62564c,[
    [[-3.1,1.55,.2],[3.3,2.8],0xffc085,3.15],
    [[.6,2.8,-.15],[1.8,2.4],0xfff0da,1.75],
    [[2.7,1.05,1.8],[1.3,2.2],0xacb6c1,1.28],
  ]);
  generator.dispose();
  return reflection;
}

export function createBeachReflection(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null;
  const generator = new THREE.PMREMGenerator(renderer);
  const reflection = reflectedStage(generator,0x826477,[
    [[-1.1,.83,-3.5],[4.5,1.65],0xffb579,3.2],
    [[.48,3.1,-.6],[3.2,2.6],0xf5b4b1,1.68],
    [[2.2,1.05,3.1],[2.6,1.95],0x949eca,1.34],
  ]);
  generator.dispose();
  return reflection;
}
