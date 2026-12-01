import * as THREE from 'three';
import { bindFace } from './face-rig.mjs';
import { cast, clamp, getSadReactionStart, presets, textFace, withoutArticulation } from './episode.mjs';

const sides = ['L', 'R'];
const digits = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];
const torso = ['Hips', 'Spine', 'Chest', 'Neck', 'Head'];
const limbs = ['Shoulder', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Shin', 'Foot'];
const skeletonNames = [...torso, ...sides.flatMap(side => limbs.map(name => name + '_' + side))];
const localY = new THREE.Vector3(0, 1, 0);
const { lerp } = THREE.MathUtils;

const smooth = (t, from, to) => {
  const unit = clamp((t - from) / (to - from));
  return unit * unit * (3 - 2 * unit);
};
const envelope = (t, enter, sustain, release, end) =>
  smooth(t, enter, sustain) * (1 - smooth(t, release, end));
const pulse = (t, peak, width) => envelope(t, peak - width, peak, peak, peak + width);

function blinkWeight(seed, time) {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  let blinkAt = 1 + random() * 1.9;
  while (blinkAt + .14 < time) blinkAt += 2.5 + random() * 2;
  return clamp(1 - Math.abs(time - blinkAt) / .096) ** .72;
}

// Use paced accents on the head. The neck and torso carry the larger movement.
const headBeats = {
  still: () => [0, 0, 0],
  tired_shake: phase => [0, .072 * (pulse(phase, .30, .12) - pulse(phase, .47, .17)), 0],
  eager_nod: phase => [.080 * pulse(phase, .31, .16) + .052 * pulse(phase, .67, .13), 0, 0],
  sarcastic_tilt: phase => [-.022 * envelope(phase, .2, .43, .76, 1), 0, -.10 * envelope(phase, .2, .43, .76, 1)],
  deadpan_turn: phase => [0, .083 * envelope(phase, .32, .56, .80, 1), .014 * pulse(phase, .75, .19)],
};

// Wrist offsets and direction are in actor coordinates, in metres.
const bodyPoses = {
  tired_explain(phase) {
    const lift = envelope(phase, .025, .26, .73, .97);
    const accent = pulse(phase, .39, .10) + .62 * pulse(phase, .63, .085);
    const droop = pulse(phase, .90, .10);
    return {
      spine: [.095 * lift, -.027 * lift, 0],
      chest: [.022 * lift - .030 * droop, 0, -.038 * lift],
      head: [-.023 * lift + .042 * droop, 0, .033 * lift],
      R: {
        offset: [-.042 * lift, .20 * lift + .048 * accent, .025 * lift + .045 * accent],
        direction: [-.50, .59, .64], directionWeight: lift, roll: -.77 * lift,
        curl: [0, .04, .09, .12, .03].map(amount => amount * lift),
      },
    };
  },
  sarcastic_quotes(phase) {
    const lift = envelope(phase, .27, .44, .77, .96);
    const flick = pulse(phase, .56, .072) + pulse(phase, .70, .072);
    const slump = pulse(phase, .91, .09);
    const arm = sign => ({
      raised: [sign * .224, 1.127 + (sign > 0 ? .014 : 0), .219],
      raiseWeight: lift,
      direction: [sign * .035, .98, .18], directionWeight: lift,
      roll: sign * .24 * lift,
      curl: [.55 * flick, .68 * flick, .80 * lift, .89 * lift, .38 * lift],
    });
    return {
      spine: [-.028 * lift + .074 * slump, .027 * lift, 0],
      chest: [-.035 * lift + .045 * slump, -.034 * lift, -.029 * lift],
      shrug: .054 * lift - .087 * slump,
      head: [0, .037 * lift, -.061 * lift],
      L: arm(1),
      R: arm(-1),
    };
  },
  deadpan_chill(phase) {
    const lean = envelope(phase, .10, .34, .78, 1);
    const beat = .53 * pulse(phase, .35, .15) + pulse(phase, .77, .14);
    return {
      spine: [-.022 * lean, .026 * lean, 0],
      chest: [.020 * lean, 0, -.019 * lean],
      head: [.019 * beat, .018 * lean, -.020 * lean],
      L: {
        offset: [-.008 * beat, .027 * beat, .025 * beat],
        direction: [-.24, .34, .90], directionWeight: .30 * beat, roll: .13 * lean,
        curl: [.10, .13, .20, .23, .06].map(amount => amount * beat),
      },
    };
  },
  eager_lean(phase) {
    const lean = envelope(phase, .005, .23, .78, 1);
    const beat = pulse(phase, .43, .16) + .88 * pulse(phase, .65, .15);
    const arm = sign => ({
      offset: [sign * (.008 * lean + .014 * beat), .022 * lean + .054 * beat, .026 * lean],
      direction: [-sign * .16, .31, .95], directionWeight: .44 * beat,
      curl: [.10, .18, .19, .25, .13].map(amount => amount * beat),
    });
    return {
      spine: [.099 * lean, 0, .016 * lean],
      chest: [.039 * lean, -.019 * lean, 0],
      head: [-.030 * lean + .048 * beat, 0, .012 * lean],
      L: arm(1),
      R: arm(-1),
    };
  },
  laugh_chuckle(phase, seconds) {
    const energy = smooth(seconds, 0, .11) * (1 - smooth(phase, .72, 1));
    const beat = Math.sin(2 * Math.PI * 5.5 * seconds);
    const lift = energy * (.48 + .52 * beat);
    const tipBack = pulse(phase, .24, .24);
    const shake = envelope(phase, .22, .41, .78, 1) * Math.sin(2 * Math.PI * 2.8 * (seconds - .32));
    return {
      spine: [-.036 * tipBack, 0, -.009 * shake],
      chest: [-.025 * lift, 0, -.009 * beat * energy],
      chestLift: .015 * lift,
      shrug: .078 * lift,
      head: [-.105 * tipBack + .014 * beat * energy, .118 * shake, -.024 * shake],
      jawScale: .84 + .16 * lift,
    };
  },
  small_chuckle(phase, seconds, id) {
    const t = seconds - ({ damar: .34, bima: .51, arif: .65 }[id] ?? 0);
    const smile = envelope(t, 0, .18, .76, 1.35);
    const laugh = envelope(t, .06, .16, .58, .95);
    const bounce = laugh * (.5 + .5 * Math.sin(2 * Math.PI * 4.8 * t));
    return {
      chest: [-.016 * bounce, 0, 0],
      chestLift: .008 * bounce,
      shrug: .042 * bounce,
      head: [-.032 * smile, 0, .018 * smile],
      chuckleSmile: smile,
      chuckleJaw: .22 * bounce,
    };
  },
  phone_parno(phase, seconds) {
    const lift = smooth(seconds, 0, .46);
    const recheck = pulse(phase, .66, .16);
    return {
      spine: [-.063 * lift, -.025 * lift, .013 * lift],
      chest: [-.035 * lift, -.018 * lift, 0],
      rightShoulderYaw: .53 * lift,
      head: [(.157 + .027 * recheck) * lift, -.041 * lift, .035 * lift],
      phoneGaze: (.69 + .15 * recheck) * lift,
      phoneWorry: .73 * lift,
      R: { phone: { mode: 'read', target: [-.149, .902 + .010 * recheck, .548], amount: lift } },
    };
  },
  stop_facepalm(phase, seconds) {
    const hold = smooth(seconds, 0, .70);
    const shake = envelope(phase, .16, .29, .76, .98) * Math.sin(2 * Math.PI * 2.2 * seconds);
    const lean = hold * (.84 + .16 * pulse(phase, .55, .23));
    return {
      spine: [.064 * lean, .024 * lean, .024 * lean],
      chest: [.039 * lean, -.023 * lean, .049 * lean],
      head: [.143 * hold, .122 * shake, .091 * lean],
      shrug: .064 * hold,
      phoneGaze: .25 * hold,
      phoneWorry: .69 * hold,
      R: { phone: { mode: 'read', target: [-.146, .644, .242], amount: hold } },
      L: {
        // HeadPivot units keep the empty palm at the forehead through the shake.
        forehead: { target: [.389, .474, .321], amount: hold },
        curl: [.09, .065, .045, .07, .11],
      },
    };
  },
  sad_slump(_phase, seconds, id, shot, scene) {
    const hit = seconds - getSadReactionStart(shot);
    const entered = smooth(seconds, 0, .58);
    const blank = smooth(hit, 0, 1.55);
    const inhale = envelope(hit, .03, .72, .86, 1.60);
    const drop = smooth(hit, .86, 1.66);
    const shake = (1 - smooth(hit, -.10, 1.18)) * Math.sin(2 * Math.PI * 1.05 * seconds) * entered;
    const leftWrist = id === 'bima' ? [.012, .754, .348] : [.207, .754, .195];
    const roomHands = scene === 'kos_bima' ? bedReadingHands(seconds, drop) : null;
    return {
      spine: [.110 * entered - .023 * inhale + .043 * drop, .018 * entered, .027 * entered],
      chest: [.062 * entered - .045 * inhale + .037 * drop, .011 * shake, .013 * entered],
      chestLift: .020 * inhale - .009 * drop,
      shrug: -.080 * entered + .090 * inhale - .032 * drop,
      head: [.238 * entered - .456 * blank - .027 * inhale, .065 * shake, .044 * entered - .035 * blank],
      sadEyes: { down: lerp(.77, .035, blank), innerBrow: .115 * (1 - .25 * blank) },
      handsAtTable: true,
      L: roomHands?.L ?? {
        raised: leftWrist, raiseWeight: 1, direction: [.12, -.044, .992],
        directionWeight: 1, roll: .013, curl: [.043, .050, .050, .065, .060],
        tableRest: true,
        elbow: id==='bima' ? [.41,.995,.068] : undefined,
      },
      R: roomHands?.R ?? {
        phone: {
          mode: 'tableRead',
          target: id === 'bima' ? [-.162, .855 - .020 * drop, .326] : [-.129, .841 - .026 * drop, .314],
          amount: 1, seated: true,
        },
        elbow: id==='bima' ? [-.35,1.04,.055] : undefined,
        curl: [.52, .70, .74, .69, .43],
      },
    };
  },
  shock_freeze(phase, seconds) {
    const jolt = envelope(seconds, 0, .11, .19, .47);
    const held = smooth(seconds, 0, .13) * (1 - smooth(phase, .82, 1));
    const arm = sign => ({
      offset: [sign * .041 * jolt, .072 * jolt + .026 * held, -.038 * held],
      direction: [sign * .23, .46, .84], directionWeight: .43 * held,
    });
    return {
      spine: [-.050 * held - .079 * jolt, 0, 0],
      chest: [-.068 * held, 0, .024 * jolt],
      shrug: .080 * held + .069 * jolt,
      head: [-.027 * held - .047 * jolt, 0, -.014 * held],
      L: arm(1),
      R: arm(-1),
    };
  },
};

const modelPosition = (bone, worldToModel) => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(worldToModel);
const modelOrientation = (bone, modelRotationInverse) => modelRotationInverse.clone()
  .multiply(bone.getWorldQuaternion(new THREE.Quaternion()));

function setupArm(bones, side, worldToModel, modelRotationInverse) {
  const upper = bones['UpperArm_' + side];
  const forearm = bones['Forearm_' + side];
  const hand = bones['Hand_' + side];
  const upperRest = modelPosition(upper, worldToModel);
  const elbowRest = modelPosition(forearm, worldToModel);
  const wristRest = modelPosition(hand, worldToModel);
  const restHandRotation = modelOrientation(hand, modelRotationInverse);
  const palmDirection = localY.clone().applyQuaternion(restHandRotation);
  // The authored palm is approximately down in the seated pose. Store this axis in
  // each digit's bind space so curling travels with the hand even when it turns.
  const closing = Math.abs(palmDirection.y) < .86 ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, 1);
  const fingers = digits.map(name => {
    const bone = bones[name + '_' + side];
    if (!bone) return null;
    const inward = closing.clone().applyQuaternion(modelOrientation(bone, modelRotationInverse).invert());
    const hinge = localY.clone().cross(inward).normalize();
    return { bone, hinge, rest: bone.quaternion.clone() };
  });
  const localPalm = closing.clone().applyQuaternion(restHandRotation.clone().invert());
  const inversePalmFrame = gripOrientation(localPalm, localY).invert();
  return {
    upper, forearm, hand, elbowRest, wristRest, restHandRotation, palmDirection, fingers, inversePalmFrame,
    humerus: upperRest.distanceTo(elbowRest), ulna: elbowRest.distanceTo(wristRest),
    upperRest: upper.quaternion.clone(), forearmRest: forearm.quaternion.clone(),
  };
}

function setupLeg(bones, side, worldToModel, modelRotationInverse) {
  const thigh = bones['Thigh_' + side];
  const shin = bones['Shin_' + side];
  const foot = bones['Foot_' + side];
  const thighCenter = modelPosition(thigh, worldToModel);
  const knee = modelPosition(shin, worldToModel);
  const ankle = modelPosition(foot, worldToModel);
  return {
    thigh, shin, foot,
    thighCenter, knee, ankle,
    upperLength: thighCenter.distanceTo(knee),
    lowerLength: knee.distanceTo(ankle),
    thighRest: thigh.quaternion.clone(),
    shinRest: shin.quaternion.clone(),
    footRest: foot.quaternion.clone(),
    footModelRest: modelOrientation(foot, modelRotationInverse),
  };
}

export function prepareActor(model, config) {
  const rig = bindFace(model);
  if (!rig.headPivot) throw new Error('HeadPivot tidak ditemukan untuk ' + config.name);
  const bones = {};
  const brows = [];
  const browRest = new Map();
  const mouth = [];
  model.traverse(object => {
    if (object.isBone) bones[object.name] = object;
    if (object.morphTargetDictionary?.browUp !== undefined && /^Brow_/i.test(object.name)) {
      brows.push(object);
      browRest.set(object, { position: object.position.clone(), quaternion: object.quaternion.clone() });
    }
    if (/^Mouth[_\s]/i.test(object.name)) mouth.push({
      mesh: object, restPosition: object.position.clone(), restRotation: object.quaternion.clone(),
    });
  });
  const missing = skeletonNames.filter(name => !bones[name]);
  if (missing.length) throw new Error(config.name + ' belum punya tulang ' + missing.join(', '));
  model.updateWorldMatrix(true, true);
  const worldToModel = model.matrixWorld.clone().invert();
  const rotationInverse = model.getWorldQuaternion(new THREE.Quaternion()).invert();
  const joints = {};
  for (const name of [...torso, 'Shoulder_L', 'Shoulder_R']) {
    const bone = bones[name];
    const basis = modelOrientation(bone, rotationInverse);
    joints[name] = { bone, rest: bone.quaternion.clone(), basis, inverseBasis: basis.clone().invert() };
  }
  const hips = joints.Hips.bone;
  const hipsCenter = modelPosition(hips, worldToModel);
  const parentScale = hips.parent.getWorldScale(new THREE.Vector3()).x
    / model.getWorldScale(new THREE.Vector3()).x;
  const hipsModelToParent = modelOrientation(hips.parent, rotationInverse).invert();
  const legs = Object.fromEntries(sides.map(side => [side, setupLeg(bones, side, worldToModel, rotationInverse)]));
  const chest = joints.Chest.bone;
  const chestParentScale = chest.parent.getWorldScale(new THREE.Vector3()).y;
  const chestLiftAxis = localY.clone().applyQuaternion(joints.Spine.inverseBasis).divideScalar(chestParentScale);
  return {
    model, rig, brows, browRest, mouth, joints, config, legs, chestLiftAxis, chestRestPosition: chest.position.clone(),
    hipsCenter, hipsRestPosition: hips.position.clone(), hipsModelToParent, hipsParentScale: parentScale,
    arms: Object.fromEntries(sides.map(side => [side, setupArm(bones, side, worldToModel, rotationInverse)])),
    work: {
      modelInverse: new THREE.Matrix4(), modelRotation: new THREE.Quaternion(), rest: new THREE.Quaternion(),
      upper: new THREE.Vector3(), wrist: new THREE.Vector3(), elbow: new THREE.Vector3(),
      towards: new THREE.Vector3(), pole: new THREE.Vector3(), point: new THREE.Vector3(),
      direction: new THREE.Vector3(), target: new THREE.Vector3(), parent: new THREE.Quaternion(),
      priorWrist: new THREE.Vector3(), priorPalm: new THREE.Quaternion(), palm: new THREE.Quaternion(),
      translation: new THREE.Vector3(),
      turn: new THREE.Quaternion(), roll: new THREE.Quaternion(), euler: new THREE.Euler(),
    },
  };
}

function rotateJoint(joint, pitch, yaw, tilt, work) {
  work.euler.set(pitch, yaw, tilt, 'YXZ');
  work.turn.setFromEuler(work.euler);
  joint.bone.quaternion.copy(joint.rest)
    .multiply(work.rest.copy(joint.inverseBasis).multiply(work.turn).multiply(joint.basis));
}

function aimAt(bone, child, point, work) {
  bone.getWorldPosition(work.point);
  work.direction.copy(point).sub(work.point).normalize();
  bone.parent.getWorldQuaternion(work.parent).invert();
  work.direction.applyQuaternion(work.parent);
  work.target.copy(child.position).normalize().applyQuaternion(bone.quaternion);
  bone.quaternion.premultiply(work.turn.setFromUnitVectors(work.target, work.direction));
}

// Retarget the two links using positions in the actor's local metre scale.
// The pole indicates the side of the target line on which the middle joint bends.
function bendLimb(first, second, end, upperLength, lowerLength, actor, extensionEase = 0) {
  const { work, model } = actor;
  first.getWorldPosition(work.upper).applyMatrix4(work.modelInverse);
  work.towards.copy(work.wrist).sub(work.upper);
  const requested = work.towards.length();
  const reach = upperLength + lowerLength - .0005;
  const softStart = reach - extensionEase;
  // Ease into the reach limit with a continuous velocity as the joint unbends.
  const distance = extensionEase > 0 && requested > softStart
    ? reach - extensionEase * Math.exp((softStart - requested) / extensionEase)
    : clamp(requested, Math.abs(upperLength - lowerLength) + .0005, reach);
  work.towards.normalize();
  work.wrist.copy(work.upper).addScaledVector(work.towards, distance);
  work.pole.sub(work.upper).addScaledVector(work.towards, -work.pole.dot(work.towards)).normalize();
  const adjacent = (upperLength ** 2 + distance ** 2 - lowerLength ** 2) / (2 * distance);
  const height = Math.sqrt(Math.max(0, upperLength ** 2 - adjacent ** 2));
  work.elbow.copy(work.upper).addScaledVector(work.towards, adjacent).addScaledVector(work.pole, height);
  aimAt(first, second, work.elbow.applyMatrix4(model.matrixWorld), work);
  aimAt(second, end, work.wrist.applyMatrix4(model.matrixWorld), work);
}

function orientInModel(bone, orientation, work) {
  bone.parent.getWorldQuaternion(work.parent).invert();
  bone.quaternion.copy(work.parent.multiply(work.modelRotation).multiply(orientation));
}

// The phone mounts flat to Hand_R: +Y is the top of the phone and +Z
// is its glass normal. Build each pose directly in character model space.
function gripOrientation(normal, top){
  const z = normal.clone().normalize();
  const x = top.clone().cross(z).normalize();
  const y = z.clone().cross(x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

const holdPhone = {
  carry: gripOrientation(new THREE.Vector3(.862,.124,-.492),new THREE.Vector3(.02,-.981,.191)),
  read: gripOrientation(new THREE.Vector3(.235,.652,-.721),new THREE.Vector3(-.17,.98,.02)),
  tableRead: gripOrientation(new THREE.Vector3(.134,.883,-.451),new THREE.Vector3(-.15,.98,.03)),
};

const bedPhoneFlat = gripOrientation(new THREE.Vector3(0, 1, 0), new THREE.Vector3(.18, 0, 1));
const bedPhoneRead = gripOrientation(new THREE.Vector3(.27, .68, -.69), new THREE.Vector3(-.08, .95, .24));
const bedPhoneAtChest = new THREE.Vector3(-.108, 1.004, .052);
const bedGripRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), .73);
const bedGripOffset = new THREE.Vector3(.033, .173, -.1975).applyQuaternion(bedGripRotation);
const bedGripCurl = [.19, .37, .39, .43, .15];

export const bedPhonePickup = {
  at: .52, liftEnd: 1.2, scale: .52,
  position: [-.307, .516, .015], quaternion: bedPhoneFlat.toArray(),
  offset: bedGripOffset.toArray(),
};

export function bedPhoneMount() {
  return { offset: bedPhonePickup.offset, quaternion: bedGripRotation.toArray() };
}

function phoneInHand(center, orientation) {
  // Solve from the prop center so the same edge grip survives the handoff and lift.
  const rotation = orientation.clone().multiply(bedGripRotation.clone().invert());
  const target = center.clone().addScaledVector(bedGripOffset.clone().applyQuaternion(rotation), -bedPhonePickup.scale);
  return { rotation, target };
}

const bedRestHand = {
  raised: [.175, .739, .098], raiseWeight: 1,
  direction: [-.12, -.14, .98], directionWeight: 1,
  elbow: [.244, .695, -.308], curl: [.035, .054, .065, .084, .044],
};

function bedWarmRight(seconds) {
  const { at, liftEnd } = bedPhonePickup;
  const reach = smooth(seconds, 0, at);
  const lift = smooth(seconds, at, liftEnd);
  const center = new THREE.Vector3().fromArray(bedPhonePickup.position).lerp(bedPhoneAtChest, lift);
  center.y += .070 * Math.sin(Math.PI * lift);
  const orientation = bedPhoneFlat.clone().slerp(bedPhoneRead, lift);
  const hand = phoneInHand(center, orientation);
  if (reach < 1) {
    const start = new THREE.Vector3(-.178, .754, .104);
    hand.target.lerp(start, 1 - reach);
    hand.target.y += .064 * Math.sin(Math.PI * reach);
  }
  return {
    phone: { target: hand.target.toArray(), rotation: hand.rotation, amount: 1, seated: true, exact: true },
    elbow: [-.339 + .098 * lift, .668 + .052 * lift, -.291],
    curl: bedGripCurl,
  };
}

function bedReadingHands(seconds, drop) {
  const brace = smooth(seconds, .02, .82);
  const center = bedPhoneAtChest.clone();
  center.y -= .018 * drop;
  const hand = phoneInHand(center, bedPhoneRead);
  const support = [center.x + .104, center.y - .069, center.z - .026];
  return {
    L: {
      raised: blendAxes(bedRestHand.raised, support, brace), raiseWeight: 1,
      direction: blendAxes(bedRestHand.direction, [-.81, .34, .47], brace), directionWeight: 1,
      elbow: [.247, .697, -.273],
      curl: bedRestHand.curl.map((angle, i) => lerp(angle, [.21, .29, .37, .42, .22][i], brace)),
    },
    R: {
      phone: { target: hand.target.toArray(), rotation: hand.rotation, amount: 1, seated: true, exact: true },
      elbow: [-.241, .720, -.291], curl: bedGripCurl,
    },
  };
}

const foreheadPalm = gripOrientation(new THREE.Vector3(-.39,-.11,-.914),new THREE.Vector3(-.26,.963,-.016));

function phoneTarget(arm, stance, move, work){
  if(stance?.phoneGrip){
    work.wrist.fromArray(stance.wrist);
    work.turn.copy(holdPhone.carry);
  }else{
    work.wrist.copy(arm.wristRest);
    work.turn.copy(arm.restHandRotation);
  }
  const gesture = move?.phone;
  if(!gesture) return;
  work.target.fromArray(gesture.target);
  work.target.y += stance?.lift ?? 0;
  work.wrist.lerp(work.target, gesture.amount);
  work.turn.slerp(gesture.rotation ?? holdPhone[gesture.mode], gesture.amount);
}

function raisePalmToForehead(actor, arm, gesture, work){
  const pivot = actor.rig.headPivot;
  work.target.fromArray(gesture.target);
  pivot.localToWorld(work.target).applyMatrix4(work.modelInverse);
  work.wrist.lerp(work.target, gesture.amount);
  pivot.getWorldQuaternion(work.rest);
  work.roll.copy(work.modelRotation).invert()
    .multiply(work.rest).multiply(foreheadPalm).multiply(arm.inversePalmFrame);
  work.turn.slerp(work.roll, gesture.amount);
}

function armTarget(arm, move, stance, work, actor) {
  if(stance?.phoneGrip || move?.phone?.seated){
    phoneTarget(arm, stance, move, work);
    return;
  }
  work.wrist.copy(arm.wristRest);
  if (stance) {
    work.wrist.y += stance.lift;
    // The dialogue lift eases back into the locomotion or standing arm pose.
    const weight = move?.raiseWeight ?? clamp(Math.max(move?.directionWeight ?? 0, Math.abs(move?.offset?.[1] ?? 0) * 6.5));
    work.wrist.lerp(work.target.fromArray(stance.wrist), 1 - weight);
  }
  if (move?.offset) {
    work.wrist.x += move.offset[0];
    work.wrist.y += move.offset[1];
    work.wrist.z += move.offset[2];
  }
  if (move?.raised) {
    work.target.fromArray(move.raised);
    if (stance) work.target.y += stance.lift;
    work.wrist.lerp(work.target, move.raiseWeight);
  }

  // Orient the palm independently from the lower arm so contacting the table or
  // moving through an arm swing does not flip the hand at the elbow.
  work.turn.identity();
  if (stance) {
    work.direction.fromArray(stance.direction).normalize();
    if (move?.direction) {
      work.target.fromArray(move.direction).normalize();
      work.direction.lerp(work.target, move.directionWeight).normalize();
    }
    work.turn.setFromUnitVectors(arm.palmDirection, work.direction);
  } else if (move?.direction) {
    work.direction.fromArray(move.direction).normalize();
    work.turn.setFromUnitVectors(arm.palmDirection, work.direction);
    work.turn.copy(work.roll.identity().slerp(work.turn, move.directionWeight));
  }
  work.turn.multiply(arm.restHandRotation);
  const roll = (move?.roll ?? 0) + (stance ? stance.roll * (1 - (move?.directionWeight ?? 0)) : 0);
  if (roll) work.turn.multiply(work.roll.setFromAxisAngle(localY, roll));
  if(move?.forehead) raisePalmToForehead(actor, arm, move.forehead, work);
}

function poseArm(arm, move, actor, stance, priorMove, blend) {
  const { work } = actor;
  if (stance?.grip) {
    move = undefined;
    priorMove = undefined;
  } else if(stance?.phoneGrip) {
    if(!move?.phone) move = undefined;
    if(!priorMove?.phone) priorMove = undefined;
  }
  arm.upper.quaternion.copy(arm.upperRest);
  arm.forearm.quaternion.copy(arm.forearmRest);
  if (blend < 1) {
    armTarget(arm, priorMove, stance, work, actor);
    work.priorWrist.copy(work.wrist);
    work.priorPalm.copy(work.turn);
  }
  armTarget(arm, move, stance, work, actor);
  if (blend < 1) {
    work.wrist.lerp(work.priorWrist, 1 - blend);
    work.turn.slerp(work.priorPalm, 1 - blend);
  }
  work.palm.copy(work.turn);
  if(priorMove?.tableRest && !move?.tableRest && blend<1){
    // Retract toward Arif before dropping the left palm below the tabletop.
    const withdraw = envelope(blend, 0, .34, .61, 1);
    work.wrist.z -= .23 * withdraw;
    work.wrist.y += .15 * envelope(blend, 0, .35, .50, .80);
  }
  const forehead = lerp(priorMove?.forehead?.amount ?? 0, move?.forehead?.amount ?? 0, blend);
  if(forehead>0 && forehead<1){
    // Arc the free hand around the shoulder on its way in and out.
    const arc=Math.sin(Math.PI*forehead)**1.6;
    work.wrist.x+=.040*arc;
    work.wrist.z+=.154*arc;
  }

  // Preserve the seated contact points between gestures.
  const moving = stance ? 1 : smooth(work.wrist.distanceTo(arm.wristRest), .006, .065);
  if (stance) work.pole.fromArray(stance.pole);
  else work.pole.copy(arm.elbowRest);
  if(move?.elbow || priorMove?.elbow){
    const rest=work.pole.toArray();
    work.pole.fromArray(blendAxes(priorMove?.elbow??rest,move?.elbow??rest,blend));
  }
  bendLimb(arm.upper, arm.forearm, arm.hand, arm.humerus, arm.ulna, actor, move?.phone?.exact ? 0 : .026 * moving);
  orientInModel(arm.hand, work.palm, work);
  arm.fingers.forEach((finger, index) => {
    if (!finger) return;
    finger.bone.quaternion.copy(finger.rest);
    const restingCurl = stance?.curl[index] ?? 0;
    const curl = lerp(priorMove?.curl?.[index] ?? restingCurl, move?.curl?.[index] ?? restingCurl, blend);
    if (curl) finger.bone.quaternion.multiply(work.turn.setFromAxisAngle(finger.hinge, curl));
  });
}

export const WALK_PACE = .60;
const stanceFraction = .62;
const gait = {
  arif: { period: 1.19, offset: .18, clearance: .078, bob: .010, swing: .121, lean: .040 },
  damar: { period: 1.24, offset: .67, clearance: .068, bob: .006, swing: .083, lean: .024 },
  bima: { period: 1.04, offset: .42, clearance: .094, bob: .013, swing: .144, lean: .058 },
};

function outsoleHeight(pitch) {
  const cosine = Math.cos(pitch);
  const sine = Math.sin(pitch);
  return .05824 * cosine + .0442 * sine + Math.hypot(.03328 * cosine, .1092 * sine);
}

function strideFoot(phase, profile, sign, leg) {
  const sweep = WALK_PACE * profile.period * stanceFraction;
  const contact = phase < stanceFraction;
  const back = -sweep / 2;
  let forward, lift = 0, pitch;
  if (contact) {
    const step = phase / stanceFraction;
    forward = sweep / 2 - sweep * step;
    pitch = -.22 * (1 - smooth(step, 0, .23)) + .36 * smooth(step, .68, 1);
  } else {
    const swing = (phase - stanceFraction) / (1 - stanceFraction);
    const easing = swing * swing * (3 - 2 * swing);
    // Match the stance velocity at both endpoints while the foot arcs forward.
    const endpointSlope = -WALK_PACE * profile.period * (1 - stanceFraction);
    forward = back + sweep * easing + endpointSlope * swing * (1 - swing) * (1 - 2 * swing);
    lift = profile.clearance * Math.sin(Math.PI * swing) ** 2;
    pitch = .36 - .58 * smooth(swing, .10, .80);
  }

  // The outsole is an ellipsoid in the Blender rig. Its rotated lowest point
  // determines ankle height so heel strikes and toe-offs still touch the ground.
  return {
    x: sign * (.096 + .042 * lift),
    height: leg.ankle.y + (outsoleHeight(pitch) - .09152) + lift,
    z: forward + .011,
    pitch,
  };
}

function refreshModelSpace(actor) {
  const { work, model } = actor;
  model.updateWorldMatrix(true, false);
  work.modelInverse.copy(model.matrixWorld).invert();
  model.getWorldQuaternion(work.modelRotation);
}

function resetLegs(actor) {
  if (!actor.legsRetargeted) return;
  actor.legsRetargeted = false;
  const hips = actor.joints.Hips;
  hips.bone.position.copy(actor.hipsRestPosition);
  hips.bone.quaternion.copy(hips.rest);
  for (const { thigh, shin, foot, thighRest, shinRest, footRest } of Object.values(actor.legs)) {
    thigh.quaternion.copy(thighRest);
    shin.quaternion.copy(shinRest);
    foot.quaternion.copy(footRest);
  }
}

function softMin(a, b, width) {
  const overlap = Math.max(0, width - Math.abs(a - b));
  return Math.min(a, b) - overlap * overlap / (4 * width);
}

function reclineOnBed(actor) {
  actor.legsRetargeted = true;
  refreshModelSpace(actor);
  const { work, joints } = actor;
  const pelvisHeight = .659;
  const mattress = .506;
  const lift = pelvisHeight - actor.hipsCenter.y;
  work.translation.set(0, lift, 0).applyQuaternion(actor.hipsModelToParent).divideScalar(actor.hipsParentScale);
  joints.Hips.bone.position.copy(actor.hipsRestPosition).add(work.translation);
  rotateJoint(joints.Hips, -.644, 0, -.027, work);

  for (const side of sides) {
    const leg = actor.legs[side];
    const sign = side === 'L' ? 1 : -1;
    leg.thigh.quaternion.copy(leg.thighRest);
    leg.shin.quaternion.copy(leg.shinRest);
    const footPitch = -1.05 + .065 * sign;
    const ankleX = sign * .129;
    const ankleY = mattress + outsoleHeight(footPitch);
    leg.thigh.getWorldPosition(work.upper).applyMatrix4(work.modelInverse);
    const kneeAngle = THREE.MathUtils.degToRad(13 + sign);
    const reachSquared = leg.upperLength ** 2 + leg.lowerLength ** 2
      + 2 * leg.upperLength * leg.lowerLength * Math.cos(kneeAngle);
    const forward = Math.sqrt(reachSquared - (ankleX - work.upper.x) ** 2 - (ankleY - work.upper.y) ** 2);
    work.wrist.set(ankleX, ankleY, work.upper.z + forward);
    work.pole.set(sign * .153, pelvisHeight + .34, work.upper.z + .29);
    bendLimb(leg.thigh, leg.shin, leg.foot, leg.upperLength, leg.lowerLength, actor);
    work.euler.set(footPitch, sign * .12, 0, 'YXZ');
    work.turn.setFromEuler(work.euler).multiply(leg.footModelRest);
    orientInModel(leg.foot, work.turn, work);
  }
}

function plantLegs(actor, feet, hipY, sway, pitch, yaw, tilt, seat = 0) {
  actor.legsRetargeted = true;
  refreshModelSpace(actor);
  const { work, joints } = actor;
  const lift = hipY - actor.hipsCenter.y;
  work.translation.set(sway, lift, -.009 * (1 - seat)).applyQuaternion(actor.hipsModelToParent).divideScalar(actor.hipsParentScale);
  joints.Hips.bone.position.copy(actor.hipsRestPosition).add(work.translation);
  rotateJoint(joints.Hips, pitch, yaw, tilt, work);

  for (const side of sides) {
    const leg = actor.legs[side];
    const foot = feet[side];
    const sign = side === 'L' ? 1 : -1;
    leg.thigh.quaternion.copy(leg.thighRest);
    leg.shin.quaternion.copy(leg.shinRest);
    work.wrist.set(foot.x, foot.height, foot.z);
    work.pole.set(sign * .145, hipY - .31, .65);
    if(seat) work.pole.lerp(leg.knee, seat);
    bendLimb(leg.thigh, leg.shin, leg.foot, leg.upperLength, leg.lowerLength, actor);
    work.euler.set(foot.pitch, foot.yaw ?? sign * .079, 0, 'YXZ');
    work.turn.setFromEuler(work.euler).multiply(leg.footModelRest);
    orientInModel(leg.foot, work.turn, work);
  }

  return lift;
}

function settlingFoot(foot, leg, sign, blend){
  const pitch = foot.pitch * blend;
  const swingHeight = Math.max(0, foot.height - leg.ankle.y - (outsoleHeight(foot.pitch) - .09152));
  return {
    x: lerp(sign * .108, foot.x, blend),
    z: lerp(.021 + sign * .033, foot.z, blend),
    height: leg.ankle.y + (outsoleHeight(pitch) - .09152) + swingHeight * blend,
    pitch,
  };
}

function prepareLanding(feet, actor, amplitude, turn, seat) {
  const turnStep = Math.sin(Math.PI * turn);
  const forwardPlant = Math.max(smooth(turn, .55, 1) * (1 - amplitude), smooth(seat, 0, .42));
  for(const side of sides){
    const sign = side === 'L' ? 1 : -1;
    const leg = actor.legs[side];
    const foot = feet[side];
    const toePivot = sign * .079 * (1 - forwardPlant);
    const pitch = foot.pitch * (1 - forwardPlant);
    const swingHeight = Math.max(0, foot.height - leg.ankle.y - (outsoleHeight(foot.pitch) - .09152));
    const height = leg.ankle.y + (outsoleHeight(pitch) - .09152)
      + swingHeight * (1 - forwardPlant) + (side === 'R' ? .025 * turnStep * (1 - seat) : 0);
    feet[side]={
      x: lerp(foot.x,leg.ankle.x,forwardPlant),
      z: lerp(foot.z,leg.ankle.z,forwardPlant),
      height,
      pitch,
      yaw: toePivot - .09 * turnStep * (1 - seat),
    };
  }
}

export function walkCycle(actor, id, time, amplitude = 1, landing) {
  const profile = gait[id];
  const cycle = time / profile.period + profile.offset;
  const phase = cycle - Math.floor(cycle);
  const angle = phase * 2 * Math.PI;
  const seat = landing?.seat ?? 0;
  const turn = landing?.turn ?? 0;
  const sway = .021 * Math.sin(angle) * amplitude * (1 - seat);
  const twist = Math.cos(angle) * amplitude * (1 - seat);
  const feet = {
    L: strideFoot(phase, profile, 1, actor.legs.L),
    R: strideFoot((phase + .5) % 1, profile, -1, actor.legs.R),
  };
  if(amplitude<1){
    for(const side of sides) feet[side]=settlingFoot(feet[side],actor.legs[side],side==='L'?1:-1,amplitude);
  }
  if(landing) prepareLanding(feet, actor, amplitude, turn, seat);
  let hipY = .745;
  for (const side of sides) {
    const leg = actor.legs[side];
    const foot = feet[side];
    const reach = leg.upperLength + leg.lowerLength;
    const horizontal = Math.hypot(foot.x - leg.thighCenter.x - sway, foot.z - leg.thighCenter.z);
    const thighOffset = leg.thighCenter.y - actor.hipsCenter.y;
    const limit = foot.height + Math.sqrt(Math.max(0, (reach - .013) ** 2 - horizontal ** 2)) - thighOffset;
    const preferred = reach + leg.ankle.y - (amplitude===1?.050:lerp(.037,.050,amplitude))
      - profile.bob * Math.cos(2 * angle) * amplitude;
    // The pelvis stays within reach of both feet as the supporting leg changes.
    hipY = softMin(softMin(hipY, limit, .010), preferred, .010);
  }

  if(seat) hipY=lerp(hipY,actor.hipsCenter.y,seat);
  const lift = plantLegs(actor, feet, hipY, sway, .013 * (1-seat), -.047 * twist, .029 * Math.sin(angle) * amplitude * (1-seat),seat);

  // Walkers share the ground speed but each advances at their own cadence.
  const arm = (arm, sign) => {
    const swing = -sign * twist * profile.swing;
    const swingLift = profile.swing * twist ** 2 * .15;
    const shoulder = .984 + lift;
    const length = arm.humerus + arm.ulna;
    const wrist = [sign * .248 + sway * .51, shoulder - length + .035 + swingLift, swing + .024];
    const pole = [sign * .325, shoulder - .23, -.195];
    const direction = [sign * -.071, -.98, .15 + swing];
    const curl = [.14, .21, .26, .31, .22];
    return {
      lift,
      wrist: seat ? blendAxes(wrist,arm.wristRest.toArray(),seat) : wrist,
      pole: seat ? blendAxes(pole,arm.elbowRest.toArray(),seat) : pole,
      direction: seat ? blendAxes(direction,arm.palmDirection.toArray(),seat) : direction,
      roll: sign * .7 * (1-seat),
      curl: seat ? curl.map(v=>v*(1-seat)) : curl,
    };
  };
  const leanProfile = amplitude===1?profile:{...profile,lean:lerp(.013,profile.lean,amplitude)};
  const landingProfile = seat?{
    ...leanProfile,
    lean: lerp(leanProfile.lean,seatedPostures[id].lean,seat) + .126 * pulse(seat,.46,.46),
  }:leanProfile;
  return { profile:landingProfile, twist, L: arm(actor.arms.L, 1), R: arm(actor.arms.R, -1) };
}

function nighttimeWalk(actor, id, sceneTime, walkState){
  const stance = walkCycle(actor,id,walkState?.time ?? sceneTime,clamp(walkState?.blend ?? 1));
  if(id==='arif'){
    const grip=stance.R;
    grip.phoneGrip=true;
    grip.wrist[0]-=.015;
    grip.wrist[1]+=.017;
    grip.wrist[2]*=.66;
    grip.curl=[.52,.70,.74,.69,.43];
  }
  return stance;
}

const lobbyPostures = {
  arif: { lean: .024, width: .117, stagger: .037, period: 5.5, offset: .65, balance: -.008 },
  damar: { lean: -.024, width: .109, stagger: -.032, period: 6.4, offset: 2.65, balance: .004 },
  bima: { lean: .013, width: .100, stagger: .024, period: 4.8, offset: 4.2, balance: .008 },
};

export function lobbyStand(actor, id, time) {
  const profile = lobbyPostures[id];
  const angle = time * 2 * Math.PI / profile.period + profile.offset;
  const shift = Math.sin(angle);
  const sway = profile.balance + .020 * shift;
  const feet = {};
  let hipY = .742;
  for (const side of sides) {
    const sign = side === 'L' ? 1 : -1;
    const leg = actor.legs[side];
    const foot = {
      x: sign * profile.width,
      height: leg.ankle.y,
      z: sign * profile.stagger + .018,
      pitch: 0,
      yaw: sign * .11,
    };
    feet[side] = foot;
    const reach = leg.upperLength + leg.lowerLength - .026;
    const dx = foot.x - leg.thighCenter.x - sway;
    const dz = foot.z - leg.thighCenter.z + .009;
    const limit = foot.height + Math.sqrt(Math.max(0, reach ** 2 - dx ** 2 - dz ** 2))
      - (leg.thighCenter.y - actor.hipsCenter.y);
    hipY = softMin(hipY, limit, .006);
  }
  hipY -= .005 * shift ** 2;
  const lift = plantLegs(actor, feet, hipY, sway, .007, .016 * Math.sin(angle - .4), -.044 * shift);

  const arm = (rest, sign) => {
    const grip = id === 'arif' && sign === 1;
    const shoulder = .984 + lift;
    const length = rest.humerus + rest.ulna;
    const wrist = grip
      ? [.273 + sway * .43, shoulder - length + .06, .039]
      : [sign * .245 + sway * .55, shoulder - length + .048, id === 'damar' ? -.026 : .041];
    return {
      lift, wrist, grip,
      pole: [sign * .311, shoulder - .234, -.175],
      direction: grip ? [.025, -.996, .041] : [-sign * .055, -.994, .086],
      roll: sign * (grip ? .79 : .68),
      curl: grip ? [.76, .89, .89, .78, .52] : [.18, .24, .30, .36, .27],
    };
  };
  return { profile, twist: -.21 * shift, L: arm(actor.arms.L, 1), R: arm(actor.arms.R, -1) };
}

const neutral = [0, 0, 0];
const seatedPostures = {
  arif: { lean: .027, chestTilt: .021 },
  damar: { lean: -.069, chestTilt: -.044 },
  bima: { lean: -.002, chestTilt: .003 },
};

const blendAxes = (from = neutral, to = neutral, amount) => [
  lerp(from[0], to[0], amount), lerp(from[1], to[1], amount), lerp(from[2], to[2], amount),
];

function shotMotion(shot, id, resting, time, scene) {
  const focal = shot?.speaker === id;
  const seconds = shot ? Math.max(0, time - shot.start) : 0;
  const phase = shot ? clamp(seconds / (shot.end - shot.start)) : 0;
  const requested = shot?.reactionGestures?.[id] ?? (focal ? shot.bodyGesture : null);
  const seatedRoom = scene === 'warkop' || scene === 'kos_bima' && id === 'bima';
  const gesture = requested === 'sad_slump' && !seatedRoom ? 'tired_explain' : requested;
  const pose = bodyPoses[gesture]?.(phase, seconds, id, shot, scene) ?? {};
  if(scene === 'warkop' && id === 'bima' && shot?.entrance?.actor === id){
    const progress=clamp((seconds-shot.entrance.at)/shot.entrance.duration);
    const brace=smooth(progress,.47,.74);
    pose.head=[.111,-.035,.028];
    pose.spine=[.032,.006,.015];
    pose.R={
      raised:[-.138,.793,.211],raiseWeight:brace,
      direction:[-.12,-.14,.98],directionWeight:brace,
      elbow:blendAxes([-.32,.93,-.13],[-.35,1.04,.055],brace),
      curl:[.08,.12,.17,.22,.12],
    };
  }
  if (scene === 'kos_bima' && id === 'bima') {
    if (gesture === 'bed_pickup_phone' || gesture === 'eager_lean') {
      const reachTime = gesture === 'bed_pickup_phone' ? seconds : bedPhonePickup.liftEnd;
      const reaching = envelope(reachTime, 0, .35, .59, 1.05);
      pose.spine = [.161 * reaching, -.095 * reaching, -.072 * reaching];
      pose.chest = [.025 * reaching, -.050 * reaching, 0];
      pose.head = [.275 + .12 * reaching, -.13 * reaching, .014 * reaching];
      pose.L = bedRestHand;
      pose.R = bedWarmRight(reachTime);
      pose.rightShoulderYaw = -.12 * reaching;
      pose.handsAtTable = true;
      pose.phoneReadEyes = .50;
    } else if (gesture === 'sad_slump') {
      pose.head[0] += .275;
    }
  }
  const preset = shot?.reactions?.[id] ?? (focal ? shot.expression : resting);
  const head = focal ? (headBeats[shot.headMotion] ?? headBeats.still)(phase) : neutral;
  return { focal, seconds, phase, gesture, pose, preset, head };
}

function glanceAt(x, shot, focal, time, seed, weights) {
  const direction = shot && !focal ? Math.sign(cast[shot.speaker].x - x) : 0;
  const amount = direction ? clamp(.16 + .44 * Math.sin(time * .89 + seed)) : 0;
  const intensity = smooth(amount, .14, .24);
  return [
    lerp(weights.lookLeft ?? 0, direction > 0 ? amount : 0, intensity),
    lerp(weights.lookRight ?? 0, direction < 0 ? amount : 0, intensity),
    direction * amount * .145,
  ];
}

function hasGazeCue(shot) {
  return shot?.cues?.some(({ weights }) =>
    Object.hasOwn(weights, 'lookLeft') || Object.hasOwn(weights, 'lookRight'));
}

function applyBody(actor, posture, pose, head, glanceYaw, time, seed, stance, priorPose, blend) {
  const { work, joints } = actor;
  if (!stance) refreshModelSpace(actor);
  const breathing = Math.sin(time * 2 * Math.PI / 4.9 + seed * .29);
  const drift = Math.sin(time * 2 * Math.PI / 9 + seed * .41);
  const spine = priorPose ? blendAxes(priorPose.spine, pose.spine, blend) : pose.spine ?? neutral;
  const chest = priorPose ? blendAxes(priorPose.chest, pose.chest, blend) : pose.chest ?? neutral;
  const headPose = priorPose ? blendAxes(priorPose.head, pose.head, blend) : pose.head ?? neutral;
  const chestLift = lerp(priorPose?.chestLift ?? 0, pose.chestLift ?? 0, blend);
  const shrug = lerp(priorPose?.shrug ?? 0, pose.shrug ?? 0, blend);
  const lean = stance?.profile.lean ?? posture.lean;
  const counterTurn = (stance?.twist ?? 0);
  rotateJoint(joints.Spine, spine[0] + lean + .008 * breathing, spine[1] + .024 * counterTurn, spine[2] + .007 * drift, work);
  joints.Chest.bone.position.copy(actor.chestRestPosition).addScaledVector(actor.chestLiftAxis, chestLift);
  rotateJoint(joints.Chest, chest[0] + .017 * breathing, chest[1] + .078 * counterTurn, chest[2] + posture.chestTilt - .004 * drift, work);
  rotateJoint(joints.Neck, .37 * (head[0] + headPose[0]), .45 * glanceYaw, .31 * headPose[2], work);
  rotateJoint(joints.Head, .63 * (head[0] + headPose[0]) - .010 * breathing,
    head[1] + headPose[1] + .55 * glanceYaw - .030 * counterTurn, head[2] + .69 * headPose[2], work);
  // At the spotlight cut his hands are already braced at the table.
  const armBlend = pose.handsAtTable ? 1 : blend;
  for (const side of sides) {
    const sign = side === 'L' ? 1 : -1;
    const forwardShoulder = side === 'R' ? lerp(priorPose?.rightShoulderYaw ?? 0, pose.rightShoulderYaw ?? 0, blend) : 0;
    rotateJoint(joints['Shoulder_' + side], 0, .006 * breathing + forwardShoulder, sign * (.013 * breathing + shrug), work);
    poseArm(actor.arms[side], pose[side], actor, stance?.[side], priorPose?.[side], armBlend);
  }
}

function tiltSadBrows(actor, amount){
  if(!amount && !actor.sadBrowActive) return;
  actor.sadBrowActive=amount>0;
  for(const brow of actor.brows){
    const rest=actor.browRest.get(brow);
    brow.position.copy(rest.position);
    brow.quaternion.copy(rest.quaternion);
    if(!amount) continue;
    const side=brow.name.includes('_L')?1:-1;
    const pivot=actor.work.target.set(.169*side,.183,0);
    brow.rotateZ(-side*amount);
    actor.work.point.copy(pivot).applyQuaternion(rest.quaternion)
      .sub(pivot.applyQuaternion(brow.quaternion));
    brow.position.add(actor.work.point);
  }
}

export function animateActor(actor, id, shot, time, voice, seed, scene = 'warkop', sceneTime = time, previousShot, walkState, arrival) {
  const { resting, x } = actor.config;
  const { focal, seconds, phase, gesture, pose, preset, head } = shotMotion(shot, id, resting, time, scene);
  const speaking = focal && Boolean(shot.text.trim());
  const withPhone = scene === 'trotoar_malam' && id === 'arif';
  const facepalmCut = withPhone && (gesture === 'stop_facepalm'
    || previousShot?.bodyGesture === 'stop_facepalm'&&previousShot.speaker===id);
  const sadActor = scene === 'warkop' && (id === 'arif' || id === 'bima')
    || scene === 'kos_bima' && id === 'bima';
  const sadCut = sadActor
    && (gesture === 'sad_slump' || previousShot?.bodyGesture === 'sad_slump'&&previousShot.speaker===id);
  const cutTime = sadCut ? .45 : facepalmCut ? .70 : withPhone ? .27 : .12;
  const blendWindow = shot && Math.min(cutTime, (shot.end - shot.start) * .5);
  const blend = shot && previousShot?.end === shot.start ? smooth(seconds, 0, blendWindow) : 1;
  // A shot cut blends only motion targets. Voice and gait still sample the current frame.
  const prior = blend < 1 ? shotMotion(previousShot, id, resting, previousShot.end, scene) : null;
  const weights = speaking ? withoutArticulation(preset) : { ...presets[preset] };
  if (speaking) {
    Object.assign(weights, voice ?? textFace(shot, seconds));
    if (preset === 'KetawaGetir') weights.smile = .72 + .15 * pulse(phase, .66, .23);
  }
  if (gesture === 'shock_freeze') {
    const shock = envelope(seconds, 0, .105, .4, .83);
    const held = smooth(seconds, .01, .12) * (1 - smooth(phase, .80, 1));
    weights.wideEyes = Math.max(weights.wideEyes ?? 0, held * .95);
    weights.browUp = Math.max(weights.browUp ?? 0, held * .76);
    if (!speaking) weights.mouth_O = .17 + .46 * held + .19 * shock;
  }
  if (!speaking && pose.jawScale !== undefined) weights.jawOpen = (weights.jawOpen ?? .52) * pose.jawScale;
  if (!speaking && pose.chuckleSmile) {
    const smile = pose.chuckleSmile;
    weights.smile = Math.max(weights.smile ?? 0, .62 * smile);
    weights.squint = Math.max(weights.squint ?? 0, .43 * smile);
    weights.frown = (weights.frown ?? 0) * (1 - smile);
    weights.browDown = (weights.browDown ?? 0) * (1 - .65 * smile);
    weights.jawOpen = pose.chuckleJaw;
  }
  if (speaking && previousShot?.reactionGestures?.[id] === 'small_chuckle') {
    const rest = presets[actor.config.resting];
    const blend = smooth(seconds, 0, .22);
    for (const key of ['smile', 'squint', 'frown', 'browUp']) {
      weights[key] = (rest[key] ?? 0) * (1 - blend) + (weights[key] ?? 0) * blend;
    }
  }
  const blink = blinkWeight(seed, time);
  weights.blink_L = Math.max(weights.blink_L ?? 0, blink);
  weights.blink_R = Math.max(weights.blink_R ?? 0, blink);

  const glance = glanceAt(x, shot, focal, time, seed, weights);
  const blendGlance = prior && !hasGazeCue(previousShot) && !hasGazeCue(shot);
  const previousGlance = blendGlance ? glanceAt(x, previousShot, prior.focal, time, seed, presets[prior.preset]) : null;
  const [lookLeft, lookRight, glanceYaw] = previousGlance ? blendAxes(previousGlance, glance, blend) : glance;
  weights.lookLeft = lookLeft;
  weights.lookRight = lookRight;
  if(withPhone){
    const down = lerp(prior?.pose.phoneGaze ?? 0, pose.phoneGaze ?? 0, blend);
    const worry = lerp(prior?.pose.phoneWorry ?? 0, pose.phoneWorry ?? 0, blend);
    weights.lookDown = Math.max(weights.lookDown ?? 0, down);
    weights.lookRight = lerp(weights.lookRight, .18, down);
    weights.browDown = Math.max(weights.browDown ?? 0, worry);
    weights.frown = Math.max(weights.frown ?? 0, .55 * worry);
    weights.squint = Math.max(weights.squint ?? 0, .31 * worry);
  }
  if(pose.sadEyes || prior?.pose.sadEyes){
    weights.lookDown=lerp(prior?.pose.sadEyes?.down ?? weights.lookDown ?? 0,
      pose.sadEyes?.down ?? weights.lookDown ?? 0,blend);
  }
  if(pose.phoneReadEyes) weights.lookDown=Math.max(weights.lookDown??0,pose.phoneReadEyes);
  actor.rig.set(weights);
  const inArrival=scene==='warkop' && id==='bima' && arrival;
  const stance = inArrival && arrival.sitProgress<1
    ? walkCycle(actor,id,arrival.walkTime??sceneTime,clamp(arrival.walkWeight??0),{
      turn:clamp(arrival.turnWeight??0),
      seat:clamp(arrival.sitProgress??0),
    })
    : scene === 'trotoar' ? walkCycle(actor, id, sceneTime)
      : scene === 'trotoar_malam' ? nighttimeWalk(actor, id, sceneTime, walkState)
        : scene === 'lobby_kantor' ? lobbyStand(actor, id, sceneTime)
          : null;
  if (scene === 'kos_bima' && id === 'bima') reclineOnBed(actor);
  else if (!stance) resetLegs(actor);
  const headMotion = prior ? blendAxes(prior.head, head, blend) : head;
  applyBody(actor, seatedPostures[id], pose, headMotion, glanceYaw, time, seed, stance, prior?.pose, blend);
  tiltSadBrows(actor,lerp(prior?.pose.sadEyes?.innerBrow ?? 0,pose.sadEyes?.innerBrow ?? 0,blend));

  const sarcastic = preset === 'Sarkas' ? envelope(phase, 0, .18, .81, 1) : 0;
  if (sarcastic) {
    for (const brow of actor.brows) {
      const left = brow.name.includes('_L');
      const { browUp, browDown } = brow.morphTargetDictionary;
      brow.morphTargetInfluences[browUp] = .46 + (left ? .33 : -.35) * sarcastic;
      brow.morphTargetInfluences[browDown] = left ? 0 : .33 * sarcastic;
    }
  }
  const slant = .104 * sarcastic;
  for (const part of actor.mouth) {
    part.mesh.quaternion.copy(part.restRotation);
    part.mesh.position.copy(part.restPosition);
    if (slant) {
      part.mesh.rotateZ(slant);
      part.mesh.position.x -= .234 * Math.sin(slant);
      part.mesh.position.y -= .234 * (1 - Math.cos(slant));
    }
  }
}
