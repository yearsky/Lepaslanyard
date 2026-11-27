export const expressions = Object.freeze({
  Netral: {},
  Antusias: { smile: .7, browUp: .67, wideEyes: .65, mouth_E: .48 },
  Lelah: { squint: .64, frown: .37, browUp: .19 },
  Skeptis: { browDown: .55, squint: .64, frown: .22, lookLeft: .38 },
  Kaget: { browUp: .9, wideEyes: .88, mouth_O: .85 },
});

export const visemes = ['mouth_A', 'mouth_I', 'mouth_U', 'mouth_E', 'mouth_O', 'mouth_MBP'];

export const controls = [
  'smile', 'frown', 'browUp', 'browDown', 'blink_L', 'blink_R',
  'squint', 'wideEyes', 'jawOpen', ...visemes,
  'lookLeft', 'lookRight', 'lookUp', 'lookDown',
];

const clampWeight = value => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

export function bindFace(model) {
  const meshes = [];
  let headPivot;
  model.traverse(object => {
    if (object.morphTargetDictionary && object.morphTargetInfluences) meshes.push(object);
    if (/^HeadPivot(?:[._]?[0-9]+)?$/.test(object.name)) headPivot = object;
  });
  if (meshes.length === 0) throw new Error('Model ini tidak memiliki morph target wajah.');

  function set(weights = {}) {
    const value = name => clampWeight(weights[name]);
    const articulation = Math.max(value('jawOpen'), ...visemes.map(value));
    const mouthTotal = value('jawOpen') + visemes.reduce((sum, name) => sum + value(name), 0);
    for (const mesh of meshes) {
      const dict = mesh.morphTargetDictionary;
      const blink = 'blink_L' in dict ? value('blink_L') : value('blink_R');
      for (const [name, index] of Object.entries(dict)) {
        let weight = value(name);
        if (name === 'squint' || name === 'wideEyes' || name.startsWith('look')) weight *= 1 - blink;
        if ('mouth_MBP' in dict && (name === 'smile' || name === 'frown')) weight *= 1 - articulation;
        if (name === 'jawOpen' || visemes.includes(name)) weight /= Math.max(1, mouthTotal);
        mesh.morphTargetInfluences[index] = weight;
      }
    }
  }
  return { set, headPivot };
}

export function sampleCues(cues, time) {
  if (!cues.length) return {};
  if (time <= cues[0].time) return { ...cues[0].weights };
  const nextIndex = cues.findIndex(cue => cue.time > time);
  if (nextIndex === -1) return { ...cues.at(-1).weights };
  const a = cues[nextIndex - 1];
  const b = cues[nextIndex];
  const linear = (time - a.time) / (b.time - a.time);
  const t = linear * linear * (3 - 2 * linear);
  return Object.fromEntries(controls.map(name => {
    const start = clampWeight(a.weights[name]);
    return [name, start + (clampWeight(b.weights[name]) - start) * t];
  }));
}
