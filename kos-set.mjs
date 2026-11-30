import * as THREE from 'three';

const roomOffset = 14;

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function paintedTexture(size, paint, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer?.capabilities?.getMaxAnisotropy?.() ?? 1, 8);
  return texture;
}

function roomMaterials(renderer) {
  const plaster = paintedTexture(256, (ctx, size) => {
    const random = seededRandom(712);
    ctx.fillStyle = '#decdb6';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(115,86,62,.043)' : 'rgba(255,252,239,.13)';
      ctx.fillRect(random() * size, random() * size, 1 + random() * 5, 1 + random() * 3);
    }
  }, renderer);
  const wood = paintedTexture(256, (ctx, size) => {
    const random = seededRandom(816);
    ctx.fillStyle = '#9e6d48';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 430; i++) {
      const y = random() * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(90, y - random() * 5, 180, y + random() * 7, size, y);
      ctx.lineWidth = .25 + random() * 1.65;
      ctx.strokeStyle = i % 2 ? 'rgba(68,38,23,.11)' : 'rgba(238,179,119,.14)';
      ctx.stroke();
    }
  }, renderer);
  const tile = paintedTexture(256, (ctx, size) => {
    const random = seededRandom(217);
    ctx.fillStyle = '#928b7f';
    ctx.fillRect(0, 0, size, size);
    const finish = ctx.createLinearGradient(0, 0, size, size);
    finish.addColorStop(0, '#b4a99a');
    finish.addColorStop(1, '#a89f91');
    ctx.fillStyle = finish;
    ctx.fillRect(2, 2, size - 4, size - 4);
    for (let i = 0; i < 580; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(83,72,63,.15)' : 'rgba(243,227,205,.25)';
      ctx.beginPath();
      ctx.ellipse(4 + random() * (size - 8), 4 + random() * (size - 8), .3 + random() * 1.8, .45 + random() * 1.6, random() * Math.PI, 0, 2 * Math.PI);
      ctx.fill();
    }
  }, renderer);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(8, 9);

  const weave = paintedTexture(256, (ctx, size) => {
    const random = seededRandom(775);
    ctx.fillStyle = '#778c82';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < size; i += 2) {
      ctx.fillStyle = i % 4 ? 'rgba(215,222,200,.14)' : 'rgba(40,62,57,.12)';
      ctx.fillRect(i, 0, 1, size);
      ctx.fillRect(0, i, size, 1);
    }
    for (let i = 0; i < 1750; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(29,50,48,.19)' : 'rgba(226,234,213,.17)';
      ctx.fillRect(random() * size, random() * size, 1 + random(), 1);
    }
    ctx.strokeStyle = 'rgba(220,224,194,.57)';
    ctx.setLineDash([3, 3]);
    for (const inset of [8, 13]) ctx.strokeRect(inset, inset, size - inset * 2, size - inset * 2);
  }, renderer);
  const surface = (color, roughness = .86, map = null) =>
    new THREE.MeshStandardMaterial({color, roughness, map});
  return {
    plaster: surface(0xffffff, 1, plaster),
    tile: surface(0xffffff, .77, tile),
    wood: surface(0xffffff, .68, wood),
    darkWood: surface(0x785c47, .78, wood),
    textile: surface(0xffffff, .96, weave),
    linen: surface(0xe7decb, .94),
    seam: surface(0xc6b8a5, .96),
    olive: surface(0x63816c, .82),
    metal: new THREE.MeshStandardMaterial({color:0x353630, roughness:.48, metalness:.48}),
    warmPaint: surface(0xcfb790),
    offwhite: surface(0xe5dcca),
    terracotta: surface(0x926247),
    paper: surface(0xe1d4bb, .98),
    binding: surface(0x475f59, .85),
  };
}

function roundedBox(width, height, depth, radius) {
  const x = width / 2 - radius;
  const y = height / 2 - radius;
  const shape = new THREE.Shape();
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - radius * 2,
    bevelEnabled: true,
    bevelSize: radius,
    bevelThickness: radius,
    bevelSegments: 3,
    steps: 1,
  });
  geometry.center();
  return geometry;
}

function addMesh(root, geometry, material, x, y, z, shadows = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

function box(root, w, h, d, material, x, y, z, radius = 0) {
  const geometry = radius ? roundedBox(w, h, d, radius) : new THREE.BoxGeometry(w, h, d);
  return addMesh(root, geometry, material, x, y, z);
}

function rod(root, start, end, radius, material, tipRadius = radius) {
  const direction = new THREE.Vector3().fromArray(end).sub(new THREE.Vector3().fromArray(start));
  const mesh = addMesh(root, new THREE.CylinderGeometry(tipRadius, radius, direction.length(), 12),
    material, ...start);
  mesh.position.addScaledVector(direction, .5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function windowView(renderer) {
  return paintedTexture(512, (ctx, size) => {
    const sky = ctx.createLinearGradient(0, 0, 0, size);
    sky.addColorStop(0, '#89b5c5');
    sky.addColorStop(.56, '#c9dce0');
    sky.addColorStop(1, '#dedacf');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size, size);
    const haze = ctx.createRadialGradient(371, 107, 6, 371, 107, 147);
    haze.addColorStop(0, 'rgba(255,246,222,.74)');
    haze.addColorStop(1, 'rgba(255,246,222,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, size, size);
    const random = seededRandom(534);
    for (let i = 0; i < 15; i++) {
      const x = i * 38 + random() * 12 - 32;
      const y = 331 + random() * 101;
      const w = 21 + random() * 48;
      ctx.fillStyle = i % 3 === 0 ? '#a1b0af' : '#b3babc';
      ctx.fillRect(x, y, w, size - y);
      ctx.fillStyle = 'rgba(230,238,230,.34)';
      for (let yy = y + 11; yy < size; yy += 14) ctx.fillRect(x + 5, yy, w - 10, 2);
    }
    ctx.fillStyle = '#8eaa97';
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 21, 486 - random() * 29, 19 + random() * 18, 18 + random() * 18,
        .2, 0, 2 * Math.PI);
      ctx.fill();
    }
  }, renderer);
}

function addWindow(root, materials, renderer) {
  const x = .68, y = 1.87, z = -2.238, w = 1.30, h = 1.01;
  const glass = new THREE.MeshBasicMaterial({map:windowView(renderer)});
  addMesh(root, new THREE.PlaneGeometry(w, h), glass, x, y, z, false);
  const frame = materials.offwhite;
  for (const dx of [-w / 2, 0, w / 2]) box(root, .040, h + .06, .043, frame, x + dx, y, z + .024, .003);
  for (const dy of [-h / 2, -.14, h / 2]) box(root, w + .06, .037, .044, frame, x, y + dy, z + .024, .003);
  box(root, w + .20, .045, .196, materials.wood, x, y - h / 2 - .048, z + .067, .008);
  rod(root, [x - .78, y + .59, z + .15], [x + .78, y + .59, z + .15], .014, materials.metal);
  const curtain = new THREE.MeshStandardMaterial({color:0xf1ddbe, roughness:.97, side:THREE.DoubleSide});
  for (const side of [-1, 1]) {
    const geometry = new THREE.PlaneGeometry(.29, 1.16, 22, 9);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) + .145) / .29;
      const v = (p.getY(i) + .58) / 1.16;
      p.setXYZ(i, p.getX(i) * (.92 + v * .08), p.getY(i) + Math.sin(u * Math.PI * 7) * (1 - v) * .012,
        Math.sin(u * Math.PI * 7 + v * .3) * (.022 + (1 - v) * .008));
    }
    geometry.computeVertexNormals();
    addMesh(root, geometry, curtain, x + side * .69, y -.007, z + .154, false);
  }
  const daylight = new THREE.PointLight(0xc4e0f3, 7.2, 6, 2);
  daylight.position.set(.72, 1.97, -1.76);
  root.add(daylight);
}

function addBed(root, materials) {
  const x = -1.055, z = -1.026, w = 1.105, d = 1.99;
  box(root, w + .06, .22, .073, materials.wood, x, .49, z - d / 2 - .025, .018);
  box(root, w + .04, .10, d + .035, materials.darkWood, x, .29, z, .019);
  for (const dx of [-.48, .48]) {
    for (const dz of [-.89, .89]) box(root, .064, .28, .064, materials.darkWood, x + dx, .14, z + dz, .007);
  }
  box(root, w, .16, d, materials.linen, x, .404, z, .039);
  box(root, w + .002, .024, d + .002, materials.seam, x, .381, z, .010);
  const pillow = addMesh(root, new THREE.SphereGeometry(1, 30, 18), materials.linen,
    x, .517, z - .699);
  pillow.scale.set(.437, .075, .263);
  pillow.rotation.y = -.065;
  // Fold the quilt over the long edges and foot of the mattress.
  const quiltGeometry = new THREE.PlaneGeometry(w + .10, 1.55, 34, 42);
  quiltGeometry.rotateX(-Math.PI / 2);
  const p = quiltGeometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), pz = p.getZ(i);
    const overhang = THREE.MathUtils.smoothstep(Math.abs(px), .52, .60);
    const foot = THREE.MathUtils.smoothstep(pz, .72, .775);
    const folds = .005 * Math.sin(px * 25 + pz * 4) + .004 * Math.sin(pz * 17 - px * 3);
    p.setY(i, folds - .111 * overhang - .058 * foot);
  }
  quiltGeometry.computeVertexNormals();
  const quilt = materials.textile;
  quilt.side = THREE.DoubleSide;
  addMesh(root, quiltGeometry, quilt, x, .506, z + .244);
  box(root, .41, .18, .34, materials.terracotta, x + .12, .100, z + .45, .020);
}

function addDesk(root, materials) {
  const x = .70, z = .625;
  box(root, 1.16, .045, .590, materials.wood, x, .6975, z, .013);
  box(root, 1.08, .080, .515, materials.darkWood, x + .024, .645, z + .017, .010);
  for (const xx of [.34, 1.19]) {
    for (const zz of [.395, .854]) box(root, .050, .650, .052, materials.wood, xx, .326, zz, .007);
    box(root, .04, .045, .49, materials.darkWood, xx, .258, .625, .006);
  }
  const notebook = box(root, .19, .019, .125, materials.binding, .96, .733, .54, .005);
  const pages = box(root, .178, .010, .118, materials.paper, .96, .736, .543, .003);
  notebook.rotation.y = pages.rotation.y = -.19;
  rod(root, [.91,.745,.60], [1.061,.745,.623], .0032, materials.metal);
  const lampX = .48, lampZ = .56;
  addMesh(root, new THREE.CylinderGeometry(.072, .083, .019, 26), materials.metal, lampX,
    .731, lampZ);
  rod(root, [lampX,.74,lampZ], [lampX,.936,lampZ], .012, materials.metal);
  rod(root, [lampX,.936,lampZ], [lampX-.089,1.025,lampZ-.022], .011, materials.metal);
  const shadeX = lampX - .105, shadeZ = lampZ - .034;
  const lampShade = new THREE.MeshStandardMaterial({
    color:0x507265, roughness:.36, metalness:.24, side:THREE.DoubleSide,
  });
  const shade = addMesh(root, new THREE.CylinderGeometry(.036,.087,.080,28,1,true),
    lampShade, shadeX, 1.016, shadeZ);
  shade.rotation.z = -.17;
  const bulb = new THREE.MeshBasicMaterial({color:0xffe2ab});
  const glow = addMesh(root, new THREE.SphereGeometry(.025,16,10), bulb, shadeX + .005,
    .979, shadeZ, false);
  glow.scale.y = .67;
  const practical = new THREE.PointLight(0xffbc78, 2.1, 2.4, 2);
  practical.position.set(shadeX + .009, .963, shadeZ);
  root.add(practical);
}

function addStool(root, materials) {
  const z = .08;
  box(root, .44, .047, .414, materials.darkWood, 0, .405, z, .018);
  box(root, .434, .053, .410, materials.olive, 0, .430, z, .021);
  for (const x of [-.16, .16]) {
    for (const zz of [-.15, .15]) rod(root,
      [x * 1.12,.014,z + zz * 1.12], [x,.409,z + zz], .025, materials.darkWood, .021);
  }
  box(root, .35, .035, .032, materials.darkWood, 0, .153, z + .16, .006);
}

export function createKosBima(renderer) {
  const root = new THREE.Group();
  root.name = 'Kamar Kos Bima';
  root.position.x = roomOffset;
  const materials = roomMaterials(renderer);
  const floor = addMesh(root, new THREE.PlaneGeometry(3.68, 4.46), materials.tile, 0, 0, -.05, false);
  floor.rotation.x = -Math.PI / 2;
  const ceiling = addMesh(root, new THREE.PlaneGeometry(3.68, 4.46), materials.plaster,
    0, 2.62, -.05, false);
  ceiling.rotation.x = Math.PI / 2;
  box(root, 3.68, 2.62, .083, materials.plaster, 0, 1.31, -2.281);
  for (const x of [-1.84, 1.84]) {
    box(root, .084, 2.62, 4.46, materials.plaster, x, 1.31, -.05);
    box(root, .032, .086, 4.38, materials.warmPaint, x * .972, .048, -.05, .003);
  }
  box(root, 3.58, .086, .030, materials.warmPaint, 0, .048, -2.216, .003);
  addWindow(root, materials, renderer);
  addBed(root, materials);
  addDesk(root, materials);
  addStool(root, materials);
  return {
    root,
    cast:{bima:{x:roomOffset,z:.08,yaw:0}},
    cameras:{
      cam_bima:{p:[14.50,1.42,2.57],target:[13.94,1.347,.10],fov:45},
      cam_wide:{p:[14.19,1.46,2.58],target:[13.97,1.015,.12],fov:48},
    },
    sadCamera:{p:[14.02,1.44,2.45],target:[13.84,1.400,.10],fov:44},
  };
}
