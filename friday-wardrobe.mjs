import * as THREE from 'three';

const outfits = {
  arif:{
    shirt:{color:0x202d46,roughness:.83,plaid:true},
    trim:{color:0x35435b,roughness:.79},
  },
  damar:{
    shirt:{color:0x42474c,roughness:.80},
    trim:{color:0x51565a,roughness:.76},
    undershirt:{color:0x16171a,roughness:.86},
  },
  bima:{
    shirt:{color:0xb98630,roughness:.81},
    trim:{color:0xcca148,roughness:.77},
  },
};

function addFlannel(material, original, programKey) {
  const warp = new THREE.Color(0x4b6381);
  const overcheck = new THREE.Color(0x757086);
  material.onBeforeCompile = (shader, renderer) => {
    original.onBeforeCompile.call(material, shader, renderer);
    shader.uniforms.fridayWarp = {value:warp};
    shader.uniforms.fridayOvercheck = {value:overcheck};
    // The UV-less GLBs use their authored position. Skinning then moves the
    // fabric and the printed checks together when the sleeves bend.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vFridayPosition;
        varying vec3 vFridayNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFridayPosition = position;
        vFridayNormal = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vFridayPosition;
        varying vec3 vFridayNormal;
        uniform vec3 fridayWarp;
        uniform vec3 fridayOvercheck;

        float fridayBand(float coordinate, float offset, float halfWidth) {
          float distanceToBand = abs(fract(coordinate - offset + 0.5) - 0.5);
          float edge = clamp(0.55 * fwidth(coordinate), 0.003, 0.18);
          return 1.0 - smoothstep(halfWidth - edge, halfWidth + edge, distanceToBand);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sides = smoothstep(0.28, 0.84, abs(normalize(vFridayNormal).x));
        vec3 checks = vFridayPosition * vec3(6.7, 6.8, 6.7) + vec3(0.12, 0.15, 0.26);
        float crossWarp = mix(fridayBand(checks.x, 0.0, 0.18),
                              fridayBand(checks.z, 0.0, 0.18), sides);
        float crossWeft = fridayBand(checks.y, 0.0, 0.18);
        float warpPin = mix(fridayBand(checks.x, 0.34, 0.022),
                            fridayBand(checks.z, 0.34, 0.022), sides);
        float weftPin = fridayBand(checks.y, 0.34, 0.022);
        diffuseColor.rgb = mix(diffuseColor.rgb, fridayWarp,
          0.34 * crossWarp + 0.30 * crossWeft + 0.12 * crossWarp * crossWeft);
        diffuseColor.rgb = mix(diffuseColor.rgb, fridayOvercheck,
          0.17 * max(warpPin, weftPin));`);
  };
  material.customProgramCacheKey = () => programKey + '-casual-friday-flannel';
}

function fridayMaterial(original, profile) {
  const material = original.clone();
  material.color.set(profile.color);
  material.roughness = profile.roughness;
  // Three's clone copies material fields but leaves shader hooks behind.
  material.onBeforeCompile = original.onBeforeCompile;
  const programKey = original.customProgramCacheKey();
  material.customProgramCacheKey = () => programKey;
  if (profile.plaid) addFlannel(material, original, programKey);
  return material;
}

export function createFridayWardrobe(model, id) {
  if (!Object.hasOwn(outfits, id)) return () => {};
  const outfit = outfits[id];
  const materials = new Map();
  const pieces = [];
  let active = false;

  function replacement(original) {
    if (!original?.isMeshStandardMaterial) return original;
    const part = original.name.split(' · ').at(-1).toLowerCase();
    if (!Object.hasOwn(outfit, part)) return original;
    if (!materials.has(original)) materials.set(original, fridayMaterial(original, outfit[part]));
    return materials.get(original);
  }

  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const original = mesh.material;
    if (Array.isArray(original)) {
      const friday = original.map(replacement);
      if (friday.some((material, index) => material !== original[index])) pieces.push({mesh, original, friday});
    } else {
      const friday = replacement(original);
      if (friday !== original) pieces.push({mesh, original, friday});
    }
  });

  return function setFriday(enabled) {
    if (enabled === active) return;
    for (const {mesh, original, friday} of pieces) mesh.material = enabled ? friday : original;
    active = enabled;
  };
}
