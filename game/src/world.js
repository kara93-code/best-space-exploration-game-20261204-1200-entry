// Kitewake Salvage — the world: stars, moon, debris field, carrier, sites.
// One job: build every static piece of the 3D scene and expose the
// handles the game loop needs (debris list, target modules, carrier).

import * as THREE from 'three';
import { CAMPAIGN, SITES, WORLD } from './config.js';
import { makeRng } from './random.js';

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function moonTexture(rng) {
  return canvasTexture(512, (ctx, size) => {
    ctx.fillStyle = '#b8b2a4';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const shade = rng.int(120, 205);
      ctx.fillStyle = `rgb(${shade},${shade - 6},${shade - 18})`;
      ctx.beginPath();
      ctx.arc(rng.range(0, size), rng.range(0, size), rng.range(2, 26), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 130; i++) {
      ctx.strokeStyle = 'rgba(70,64,54,0.55)';
      ctx.lineWidth = rng.range(1, 3);
      ctx.beginPath();
      ctx.arc(rng.range(0, size), rng.range(0, size), rng.range(6, 22), 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function glowTexture() {
  return canvasTexture(128, (ctx, size) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

function textSprite(text, color, scale = 1) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = 'bold 44px monospace';
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + 36;
  canvas.width = width;
  canvas.height = 64;
  ctx.font = font;
  ctx.fillStyle = 'rgba(4,10,18,0.72)';
  ctx.fillRect(0, 0, width, 64);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, width - 4, 60);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 18, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(11 * scale * (width / 220), 3.6 * scale, 1);
  return sprite;
}

export function buildWorld(scene) {
  const rng = makeRng(WORLD.seed);
  const glow = glowTexture();
  const handles = { debris: [], modules: [], beacons: [], siteLabels: [], scanRings: [] };

  // Lights: a warm sun key, a cool fill, and a dim ambient so no side is black.
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.position.set(180, 260, 120);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x7fb4ff, 0.9);
  fill.position.set(-220, 80, -160);
  scene.add(fill);
  scene.add(new THREE.AmbientLight(0x445066, 1.1));

  // Starfield: two shells of points, plus a faint coloured nebula backdrop.
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(WORLD.starCount * 3);
  const starCol = new Float32Array(WORLD.starCount * 3);
  for (let i = 0; i < WORLD.starCount; i++) {
    const r = rng.range(900, 1600);
    const t = rng.angle();
    const p = rng.range(-0.5, 0.9);
    starPos[i * 3] = Math.cos(t) * r;
    starPos[i * 3 + 1] = p * 500;
    starPos[i * 3 + 2] = Math.sin(t) * r;
    const warm = rng.next() > 0.72;
    const b = rng.range(0.5, 1);
    starCol[i * 3] = warm ? b : b * 0.75;
    starCol[i * 3 + 1] = b * 0.85;
    starCol[i * 3 + 2] = warm ? b * 0.7 : b;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 2.4, vertexColors: true, sizeAttenuation: false, map: glow, transparent: true, depthWrite: false,
  }));
  scene.add(stars);

  for (const [x, y, z, color, scale] of [
    [-900, 260, -1100, 0x3b2a6e, 900], [1000, -160, -900, 0x143d5e, 800], [300, 420, -1200, 0x5e2a3d, 750],
  ]) {
    const neb = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color, transparent: true, opacity: 0.16, depthWrite: false,
    }));
    neb.position.set(x, y, z);
    neb.scale.set(scale, scale * 0.6, 1);
    scene.add(neb);
  }

  // The small moon: cratered, lit by the sun, always in frame from the field.
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(WORLD.moonRadius, 48, 32),
    new THREE.MeshStandardMaterial({ map: moonTexture(rng), roughness: 0.95, metalness: 0.02 }),
  );
  moon.position.set(...WORLD.moonPosition);
  scene.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow, color: 0xcfd8ff, transparent: true, opacity: 0.22, depthWrite: false,
  }));
  moonGlow.position.copy(moon.position);
  moonGlow.scale.set(420, 420, 1);
  scene.add(moonGlow);

  // Debris field: tumbling plates, girders and tanks, denser near the sites.
  const debrisPalette = [0x8a8f98, 0x6e6a63, 0x9a7d5a, 0x5f7086, 0x7d7468];
  const debrisGeo = [
    new THREE.BoxGeometry(7, 1.2, 5),
    new THREE.BoxGeometry(9, 2, 2.4),
    new THREE.CylinderGeometry(2.4, 2.4, 8, 10),
    new THREE.TetrahedronGeometry(4.5),
    new THREE.BoxGeometry(4, 4, 1),
  ];
  for (let i = 0; i < WORLD.debrisCount; i++) {
    const geo = debrisGeo[Math.floor(rng.next() * debrisGeo.length)];
    const mat = new THREE.MeshStandardMaterial({
      color: debrisPalette[Math.floor(rng.next() * debrisPalette.length)],
      roughness: 0.85, metalness: 0.35,
    });
    const piece = new THREE.Mesh(geo, mat);
    const nearSite = SITES[Math.floor(rng.next() * SITES.length)];
    const a = (nearSite.angle * Math.PI) / 180 + rng.range(-0.35, 0.35);
    const r = nearSite.radius + rng.range(-55, 55);
    piece.position.set(Math.cos(a) * r, rng.range(-14, 14), Math.sin(a) * r);
    piece.rotation.set(rng.angle(), rng.angle(), rng.angle());
    piece.userData.spin = new THREE.Vector3(rng.range(-0.25, 0.25), rng.range(-0.25, 0.25), rng.range(-0.25, 0.25));
    piece.userData.drift = rng.range(0.4, 1.4);
    scene.add(piece);
    handles.debris.push(piece);
  }

  // One marked module per site: the tow target. Amber, lit, with a beacon
  // pillar and a floating name tag, so it reads at a glance.
  const moduleGeo = new THREE.BoxGeometry(9, 5, 6);
  SITES.forEach((site, index) => {
    const a = (site.angle * Math.PI) / 180;
    const pos = new THREE.Vector3(Math.cos(a) * site.radius, 0, Math.sin(a) * site.radius);
    const group = new THREE.Group();
    group.position.copy(pos);
    const body = new THREE.Mesh(moduleGeo, new THREE.MeshStandardMaterial({
      color: site.tint, roughness: 0.5, metalness: 0.55, emissive: site.tint, emissiveIntensity: 0.25,
    }));
    group.add(body);
    // Salvage detail, readable at a glance: bright panel edges, two
    // dark hull stripes and a small beacon on top, so the module reads
    // as a built wreck part — never as a flat placeholder slab.
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(moduleGeo),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }),
    );
    group.add(edges);
    for (const y of [-1.6, 1.6]) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(9.3, 0.5, 6.3),
        new THREE.MeshStandardMaterial({ color: 0x2c3844, roughness: 0.4, metalness: 0.8 }),
      );
      stripe.position.y = y;
      group.add(stripe);
    }
    const beaconDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5544 }),
    );
    beaconDot.position.set(3.4, 3.6, 2.2);
    group.add(beaconDot);
    const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xff6655, transparent: true, opacity: 0.55, depthWrite: false,
    }));
    beaconGlow.position.copy(beaconDot.position);
    beaconGlow.scale.set(7, 7, 1);
    group.add(beaconGlow);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.7, 8),
      new THREE.MeshStandardMaterial({ color: 0x2c3844, roughness: 0.4, metalness: 0.8 }),
    );
    panel.position.y = 3.4;
    group.add(panel);
    const lamp = new THREE.PointLight(site.tint, 26, 60, 1.6);
    lamp.position.y = 6;
    group.add(lamp);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 70, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: site.tint, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    pillar.position.y = 38;
    group.add(pillar);
    const label = textSprite(`${site.name} · ${site.base} ALLOY`, '#ffd166');
    label.position.y = 15;
    group.add(label);
    scene.add(group);
    handles.modules.push({ site, index, group, body, lamp, pillar, label, delivered: false });
    handles.beacons.push(pillar);
  });

  // The carrier: a big salvage hauler with a glowing docking net at its bow.
  const carrier = new THREE.Group();
  carrier.position.set(...WORLD.carrierPosition);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c4, roughness: 0.55, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x33404e, roughness: 0.45, metalness: 0.7 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(58, 9, 20), hullMat);
  carrier.add(hull);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 12, 4), hullMat);
  bow.rotation.z = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.x = 34;
  bow.scale.set(1, 1, 1.9);
  carrier.add(bow);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 10), darkMat);
  bridge.position.set(-14, 7, 0);
  carrier.add(bridge);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 16, 8), darkMat);
  mast.position.set(-14, 16, 0);
  carrier.add(mast);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xff4444 }),
  );
  beacon.position.set(-14, 25, 0);
  carrier.add(beacon);
  for (const z of [-7, 0, 7]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 16, 12), new THREE.MeshStandardMaterial({
      color: 0xc96f2e, roughness: 0.5, metalness: 0.5,
    }));
    tank.rotation.z = Math.PI / 2;
    tank.position.set(-28, -2, z);
    carrier.add(tank);
  }
  // Docking net: a glowing ring on the carrier's flank, the delivery target.
  const net = new THREE.Mesh(
    new THREE.TorusGeometry(15, 1.4, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0x54ff9f }),
  );
  net.position.set(0, 0, 19);
  carrier.add(net);
  const netGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow, color: 0x54ff9f, transparent: true, opacity: 0.5, depthWrite: false,
  }));
  netGlow.position.set(0, 0, 19);
  netGlow.scale.set(46, 46, 1);
  carrier.add(netGlow);
  const netLabel = textSprite('CARRIER · DOCKING NET', '#54ff9f');
  netLabel.position.set(0, 16, 19);
  carrier.add(netLabel);
  const carrierLight = new THREE.PointLight(0xffe8c0, 40, 140, 1.4);
  carrierLight.position.set(0, 14, 0);
  carrier.add(carrierLight);
  scene.add(carrier);
  handles.carrier = carrier;
  handles.net = net;
  handles.netGlow = netGlow;
  handles.carrierBeacon = beacon;

  return handles;
}
