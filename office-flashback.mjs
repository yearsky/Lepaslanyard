import * as THREE from 'three';

export const flashbackCamera = {p:[0,2.44,5.60],target:[0,1.39,-.32],fov:46.5};
const cameraPosition = new THREE.Vector3(...flashbackCamera.p);
const cube = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(1, 20, 14);
const lens = new THREE.TorusGeometry(.030, .004, 7, 24);
const matte = (color, roughness = .72, options = {}) => new THREE.MeshStandardMaterial({color, roughness, ...options});
const screen = (color, options = {}) => new THREE.MeshBasicMaterial({color, ...options});
const clamp = x => THREE.MathUtils.clamp(x, 0, 1);
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };

function group(parent, name, x = 0, y = 0, z = 0) {
  const result = new THREE.Group();
  result.name = name;
  result.position.set(x, y, z);
  parent.add(result);
  return result;
}

function mesh(parent, geometry, material, x, y, z) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  parent.add(result);
  return result;
}

function box(parent, material, width, height, depth, x, y, z) {
  const result = mesh(parent, cube, material, x, y, z);
  result.scale.set(width, height, depth);
  return result;
}

function oval(parent, material, x, y, z, width, height, depth) {
  const result = mesh(parent, sphere, material, x, y, z);
  result.scale.set(width, height, depth);
  return result;
}

function join(parent, material, a, b, startRadius, endRadius = startRadius) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const delta = end.clone().sub(start);
  const center = start.addScaledVector(delta, .5);
  const geometry = new THREE.CylinderGeometry(endRadius, startRadius, delta.length(), 12);
  const result = mesh(parent, geometry, material, center.x, center.y, center.z);
  result.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  return result;
}

function flatTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function distantWindow() {
  return flatTexture(512, 256, (ctx, width, height) => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#45627e');
    sky.addColorStop(1, '#a2b2ba');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 13; i++) {
      const x = i * 42 - 13;
      const y = 93 + (i * 43 % 111);
      ctx.fillStyle = i % 2 ? '#526677' : '#5c7180';
      ctx.fillRect(x, y, 39, height - y);
      ctx.fillStyle = '#8195a0';
      for (let row = y + 8; row < height; row += 15) {
        for (let col = x + 5; col < x + 34; col += 8) ctx.fillRect(col, row, 4, 7);
      }
    }
    const glare = ctx.createLinearGradient(0, 0, width, height);
    glare.addColorStop(0, '#e4f5f74d');
    glare.addColorStop(.53, '#f1f7f21b');
    glare.addColorStop(1, '#c6deeb42');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, width, height);
    for (let y = 5; y < height; y += 10) {
      ctx.fillStyle = '#becdd239';
      ctx.fillRect(0, y, width, 2);
    }
  });
}

function clockTexture() {
  return flatTexture(512, 160, (ctx, width, height) => {
    ctx.fillStyle = '#151e27';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#202d37';
    ctx.fillRect(6, 7, width - 12, height - 14);
    ctx.shadowBlur = 9;
    ctx.shadowColor = '#d0eff985';
    ctx.font = '700 122px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d8f6ff';
    ctx.fillText('17:00', width * .5, height * .54);
  });
}

function monitorTexture(kind) {
  return flatTexture(448, 266, (ctx, width, height) => {
    ctx.fillStyle = '#e9edf1';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = ['#315d5a','#426682','#4d5672','#3c6864'][kind];
    ctx.fillRect(0, 0, width, 38);
    ctx.fillStyle = '#f6fcff';
    ctx.font = '700 14px sans-serif';
    ctx.fillText(['Laporan Bulanan','Kotak Masuk','Ringkasan Minggu','Rekap Proyek'][kind], 18, 24);
    ctx.fillStyle = '#c8d1da';
    ctx.fillRect(0, 38, 80, height - 38);
    for (let row = 0; row < 8; row++) {
      const y = 54 + row * 24;
      ctx.fillStyle = row % 2 ? '#f8fafc' : '#dee6ee';
      ctx.fillRect(89, y, 346, 20);
      ctx.fillStyle = '#99adbe';
      ctx.fillRect(107, y + 7, 67 + ((row * 51 + kind * 27) % 118), 5);
      ctx.fillRect(325, y + 7, 35 + ((row * 21) % 48), 5);
    }
  });
}

function room(root) {
  const wall = matte(0x617584, .92);
  const baseboard = matte(0x354755);
  const gray = matte(0x475968, .74);
  const trims = matte(0x2e4351, .67);
  const ceiling = matte(0x788692, .95);
  const grid = matte(0x617282, .85);
  const emission = screen(new THREE.Color(0xe2f0ff).multiplyScalar(2.4), {toneMapped:false});
  const carpet = flatTexture(192, 192, (ctx, width, height) => {
    ctx.fillStyle = '#465562';
    ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 3) {
        ctx.fillStyle = (x * 11 + y * 19) % 17 < 6 ? '#62727f' : '#3d4d5b';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#3e4e58';
    ctx.fillRect(0, 0, width, 2);
    ctx.fillRect(0, 0, 2, height);
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
  carpet.repeat.set(11, 17);
  carpet.anisotropy = 4;
  const floor = mesh(root, new THREE.PlaneGeometry(5.7, 8.6), matte(0xced4da, .96, {map:carpet}), 0, 0, .24);
  floor.rotation.x = -Math.PI / 2;
  box(root, wall, 5.7, 3.20, .10, 0, 1.60, -3.91);
  for (const side of [-1, 1]) box(root, wall, .10, 3.20, 8.6, side * 2.83, 1.60, .24);
  box(root, baseboard, 5.62, .11, .057, 0, .06, -3.84);
  box(root, ceiling, 5.72, .08, 8.6, 0, 3.22, .24);
  for (let x = -2.80; x <= 2.82; x += .70) box(root, grid, .013, .018, 8.5, x, 3.17, .24);
  for (let z = -3.8; z <= 4.1; z += .70) box(root, grid, 5.60, .018, .013, 0, 3.17, z);
  for (const z of [-3.26, -1.90, -.52, .87]) {
    for (const x of [-.72, .72]) {
      box(root, gray, .86, .035, .22, x, 3.13, z);
      for (const bar of [-.062, .062]) box(root, emission, .79, .013, .056, x, 3.104, z + bar);
    }
  }

  box(root, trims, 3.68, 1.15, .055, 0, 1.57, -3.83);
  const window = screen(0xe7f3ff, {map:distantWindow()});
  box(root, window, 3.55, 1.00, .009, 0, 1.57, -3.796);
  for (const x of [-1.17, 0, 1.17]) box(root, trims, .033, 1.05, .028, x, 1.57, -3.783);
  box(root, trims, 3.67, .057, .106, 0, 1.02, -3.78);

  const clock = group(root, 'Jam dinding 17:00', 0, 2.48, -3.78);
  box(clock, matte(0x232b34, .45), 1.02, .34, .077, 0, 0, 0);
  mesh(clock, new THREE.PlaneGeometry(.95, .292), screen(0xffffff, {map:clockTexture(), toneMapped:false}), 0, 0, .041);

  const cabinet = matte(0x566877, .62);
  for (const side of [-1, 1]) {
    box(root, cabinet, .53, .82, .38, side * 2.16, .42, -3.54);
    for (const y of [.20, .40, .60]) {
      box(root, gray, .49, .176, .023, side * 2.16, y, -3.338);
      box(root, trims, .115, .021, .035, side * 2.16, y + .016, -3.31);
    }
  }
}

const people = [
  {x:-.52, z:.79, angle:-1.16, skin:0xb07856, hair:0x201c1b, shirt:0x43566e, style:'short', attitude:-1},
  {x:.52, z:.75, angle:1.15, skin:0xcf9472, hair:0x342321, shirt:0x78544e, style:'bob', attitude:1},
  {x:-.86, z:-1.12, angle:-1.10, skin:0x8a573b, hair:0x241e24, shirt:0x708076, style:'wrap', attitude:1},
  {x:.85, z:-1.06, angle:1.16, skin:0xe4b18d, hair:0x3e2b23, shirt:0x687075, style:'part', attitude:-1},
];

function workstation(station, index, angle, materials) {
  const {frame, vinyl, laminate, divider, metal, rubber, paper, display} = materials;
  box(station, laminate, 1.06, .047, .60, 0, .755, .454);
  box(station, frame, 1.07, .023, .025, 0, .752, .151);
  for (const x of [-.47, .47]) {
    box(station, metal, .042, .73, .045, x, .365, .647);
    box(station, metal, .041, .73, .045, x, .365, .199);
  }
  box(station, divider[index % divider.length], 1.12, .61, .054, 0, .496, .783);
  box(station, metal, 1.14, .022, .060, 0, .804, .783);
  const flank = Math.sign(angle) * -.53;
  box(station, divider[(index + 1) % divider.length], .055, .43, .48, flank, .64, .516);
  box(station, metal, .059, .024, .49, flank, .867, .516);

  const monitor = group(station, 'Layar kerja', .09 * Math.sign(angle), .788, .541);
  monitor.rotation.y = Math.sign(angle) * .50;
  box(monitor, frame, .467, .277, .035, 0, .238, 0);
  box(monitor, frame, .039, .12, .040, 0, .080, 0);
  box(monitor, frame, .16, .015, .105, 0, .013, .012);
  const panel = mesh(monitor, new THREE.PlaneGeometry(.432, .244), display[index], 0, .241, -.019);
  panel.rotation.y = Math.PI;
  box(station, frame, .239, .016, .105, 0, .786, .302);
  for (const row of [-.03, 0, .03]) box(station, rubber, .204, .003, .011, 0, .795, .303 + row);
  oval(station, frame, .208, .793, .31, .039, .012, .046);
  const pad = box(station, paper, .157, .012, .20, -.233, .786, .420);
  pad.rotation.y = .14;
  box(station, matte(0x4d6a6f, .60), .078, .085, .077, -.368, .816, .55);

  box(station, vinyl, .409, .075, .37, 0, .461, -.041);
  oval(station, vinyl, 0, .721, -.235, .205, .229, .064);
  box(station, metal, .036, .47, .034, 0, .49, -.259);
  box(station, metal, .041, .355, .042, 0, .22, -.043);
  for (const angle of [0, 2 * Math.PI / 3, 4 * Math.PI / 3]) {
    const spoke = box(station, metal, .031, .032, .188, Math.sin(angle) * .074, .068, -.043 + Math.cos(angle) * .074);
    spoke.rotation.y = angle;
    oval(station, rubber, Math.sin(angle) * .166, .035, -.043 + Math.cos(angle) * .166, .031, .031, .031);
  }
}

function worker(station, profile, index, materials) {
  const skin = matte(profile.skin, .57);
  const hair = matte(profile.hair, .53);
  const fabric = matte(profile.shirt, .78);
  const clothDark = matte(new THREE.Color(profile.shirt).multiplyScalar(.64), .80);
  const {rubber, eyeWhite, pupil, brow, mouthDark, teeth, collar, glasses} = materials;
  const worker = group(station, 'Pekerja duduk');
  for (const sign of [-1, 1]) {
    const hip = [sign * .105, .515, -.007];
    const knee = [sign * .116, .456, .265];
    const ankle = [sign * .121, .095, .292];
    join(worker, clothDark, hip, knee, .086, .070);
    join(worker, clothDark, knee, ankle, .073, .049);
    oval(worker, rubber, sign * .122, .063, .326, .066, .051, .121);
  }
  oval(worker, fabric, 0, .811, -.022, .219, .314, .115);
  box(worker, collar, .115, .074, .088, 0, 1.066, .024);
  const collarLeft = box(worker, collar, .104, .051, .022, -.048, 1.046, .081);
  collarLeft.rotation.z = -.31;
  const collarRight = box(worker, collar, .104, .051, .022, .048, 1.046, .081);
  collarRight.rotation.z = .31;
  join(worker, skin, [0, 1.063, -.011], [0, 1.185, -.010], .064, .061);
  for (const sign of [-1, 1]) {
    const shoulder = [sign * .172, .975, .005];
    const elbow = [sign * .204, .789, .105];
    const hand = [sign * .113, .812, .268];
    oval(worker, fabric, ...shoulder, .071, .077, .075);
    join(worker, fabric, shoulder, elbow, .066, .052);
    join(worker, fabric, elbow, hand, .051, .038);
    oval(worker, skin, ...hand, .042, .027, .048);
  }

  const head = group(worker, 'Kepala', 0, 1.181, -.005);
  const face = group(head, 'Wajah', 0, .125, 0);
  oval(face, skin, 0, .007, -.011, .134, .167, .121);
  oval(face, skin, 0, -.060, .031, .111, .095, .091);
  oval(face, skin, 0, -.016, .109, .023, .033, .034);
  for (const sign of [-1, 1]) {
    oval(face, skin, sign * .131, -.011, -.008, .028, .046, .027);
  }
  oval(face, hair, 0, .104, -.016, .138, .086, .124);
  if (profile.style === 'wrap') {
    oval(face, hair, 0, .028, -.044, .157, .176, .116);
    for (const sign of [-1, 1]) oval(face, hair, sign * .109, .015, -.021, .048, .146, .104);
    oval(worker, hair, 0, 1.119, -.022, .117, .087, .080);
  } else if (profile.style === 'bob') {
    for (const sign of [-1, 1]) oval(face, hair, sign * .119, .036, -.028, .039, .142, .093);
    const fringe = oval(face, hair, .035, .125, .060, .100, .055, .075);
    fringe.rotation.z = -.17;
  } else {
    for (let i = 0; i < 5; i++) {
      const lock = oval(face, hair, (i - 2) * .040, .135 + (i % 3) * .013, .013 + (i % 2) * .039, .047, .055, .073);
      lock.rotation.z = profile.style === 'part' ? .35 : -.16;
    }
  }

  const eyes = [-1, 1].map(sign => {
    const x = sign * .053;
    const eye = group(face, 'Mata', x, .023, .092);
    oval(eye, eyeWhite, 0, 0, .012, .033, .018, .017);
    oval(eye, pupil, 0, 0, .028, .010, .011, .003);
    const browline = oval(face, brow, x, .054, .105, .032, .0067, .008);
    if (index === 1 || index === 3) {
      const rim = mesh(face, lens, glasses, x, .025, .122);
      rim.scale.set(1.1, .79, 1);
    }
    return {eye, browline, sign};
  });
  if (index === 1 || index === 3) box(face, glasses, .035, .008, .009, 0, .030, .123);

  const mouth = group(face, 'Mulut', 0, -.076, .123);
  oval(mouth, mouthDark, 0, 0, .004, .044, .017, .009);
  oval(mouth, teeth, 0, .008, .012, .034, .006, .003);
  const neutral = oval(face, mouthDark, 0, -.076, .122, .032, .0035, .003);
  const gazeAtCamera = Math.atan2(cameraPosition.x - profile.x, cameraPosition.z - profile.z) - profile.angle;

  return function update({elapsed, effectAt, speechTime, voice, text, duration}) {
    const since = elapsed - effectAt;
    const turn = smooth(since / (.195 + (index % 3) * .012));
    const settle = Math.exp(-Math.max(0, since) * 4.8) * Math.sin(Math.max(0, since) * 14);
    worker.rotation.y = gazeAtCamera * .16 * turn;
    head.rotation.y = gazeAtCamera * .84 * turn;
    head.rotation.x = turn * (-.033 - settle * .069 + .021 * Math.sin(elapsed * 7 + index));
    head.rotation.z = turn * profile.attitude * (.048 + .025 * settle);

    const blinkCenter = .23 + index * .045;
    const blink = 1 - smooth(Math.abs(elapsed - blinkCenter) / .066);
    const squint = 1 - .46 * turn - .77 * blink * (1 - turn);
    for (const {eye, browline, sign} of eyes) {
      eye.scale.y = Math.max(.11, squint + profile.attitude * sign * turn * .055);
      browline.rotation.z = sign * (.03 + .22 * turn);
      browline.position.y = .054 - .008 * turn + .005 * profile.attitude * sign * turn;
    }

    const quoted = Math.max(effectAt + .22, duration * .47);
    const quoteGate = text?.trim() ? smooth((speechTime - quoted) / .11) : 0;
    const faceEnergy = typeof voice === 'number' ? voice : Math.max(voice?.jawOpen ?? 0, .53 * (
      (voice?.mouth_A ?? 0) + (voice?.mouth_O ?? 0) + (voice?.mouth_E ?? 0) + (voice?.mouth_I ?? 0) + (voice?.mouth_U ?? 0)
    ));
    const laugh = smooth((since - .07) / .08) * (1 - smooth((since - .48) / .35));
    const syllable = .36 + .44 * Math.abs(Math.sin((speechTime - quoted) * 14.8 + index * .58));
    const opening = turn * (.16 + laugh * .41 + quoteGate * (.17 + .68 * Math.max(clamp(faceEnergy), syllable)));
    mouth.visible = opening > .028;
    neutral.visible = !mouth.visible;
    mouth.scale.y = .16 + opening * 1.40;
    mouth.scale.x = 1 + turn * (.05 + index * .025);
    mouth.rotation.z = turn * profile.attitude * .14;
  };
}

export function createOfficeFlashback(reflection) {
  const root = new THREE.Group();
  root.name = 'Flashback Kantor';
  room(root);
  const ambient = new THREE.HemisphereLight(0xd4e7fc, 0x5f5868, 1.32);
  const key = new THREE.DirectionalLight(0xe0ecff, 2.22);
  key.position.set(-1.73, 3.55, 4.1);
  const fill = new THREE.DirectionalLight(0x9fc4ef, .78);
  fill.position.set(2.3, 2.65, -.53);
  root.add(ambient, key, fill);

  const materials = {
    frame:matte(0x232e38, .51), vinyl:matte(0x283642, .82), laminate:matte(0x8f8b84, .47),
    divider:[matte(0x576f80), matte(0x647486), matte(0x577381)],
    metal:matte(0x566674, .50, {metalness:.13, envMap:reflection, envMapIntensity:.29}),
    rubber:matte(0x293039, .82), paper:matte(0xd3d9df, .85),
    display:people.map((_, index) => screen(0xe9f0fb, {map:monitorTexture(index), toneMapped:false})),
    eyeWhite:matte(0xe1e2e2, .42), pupil:matte(0x261b1a, .34), brow:matte(0x342724),
    mouthDark:matte(0x281c23, .74), teeth:matte(0xe5dfcd, .52), collar:matte(0xc7cfd3, .75),
    glasses:matte(0x2b3541, .34, {metalness:.13, envMap:reflection, envMapIntensity:.35}),
  };
  const workers = people.map((profile, index) => {
    const station = group(root, 'Meja kubikel', profile.x, 0, profile.z);
    station.rotation.y = profile.angle;
    workstation(station, index, profile.angle, materials);
    return worker(station, profile, index, materials);
  });
  return {
    root,
    update({elapsed = 0, effectAt = .4, speechTime = elapsed, voice, text, duration = 4.9} = {}) {
      for (const pose of workers) pose({elapsed, effectAt, speechTime, voice, text, duration});
    },
  };
}
