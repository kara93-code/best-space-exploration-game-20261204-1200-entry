// Kitewake Salvage — bootstrap, game loop and state machine.
// One job: own the frame. Everything else (world, ship, tow, HUD,
// input, audio, shots) plugs in here and nowhere else.

import * as THREE from 'three';
import { CAMPAIGN, SITES, SHIP } from './config.js';
import { buildWorld } from './world.js';
import { buildShip, stepShip, shipForward, syncShipVisual } from './ship.js';
import { buildTow, tryLock, releaseTow, stepTow, checkDelivery } from './tow.js';
import { buildInput } from './input.js';
import { buildAudio } from './audio.js';
import { buildHud, updateHud, logOrigin, feedEvent, showBanner } from './hud.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04070d);
scene.fog = new THREE.FogExp2(0x04070d, 0.00045);
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 4000);

// Stamp map coordinates onto the site table for the HUD and minimap.
for (const site of SITES) {
  const a = (site.angle * Math.PI) / 180;
  site.x = Math.cos(a) * site.radius;
  site.z = Math.sin(a) * site.radius;
}

const world = buildWorld(scene);
const ship = buildShip(scene);
const tow = buildTow(scene);
const input = buildInput(canvas);
const audio = buildAudio();
const hud = buildHud();

const game = {
  phase: 'title',
  frozen: false,
  alloy: 0,
  fuel: CAMPAIGN.fuelMax,
  timeLeft: CAMPAIGN.missionSeconds,
  loggedOrigins: new Set(),
  deliveredSites: new Set(),
  nextSiteIndex: 0,
  scanCooldown: 0,
  scanPulse: 0,
  scanReveal: 0,
  ship, world, tow,
  cameraDirty: false,
  freeModules: [],
  clock: new THREE.Clock(),
  elapsed: 0,
};

// Scan pulse: an expanding ring that tags modules while it travels.
const scanRing = new THREE.Mesh(
  new THREE.RingGeometry(0.96, 1, 64),
  new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
);
scanRing.rotation.x = -Math.PI / 2;
scanRing.visible = false;
scene.add(scanRing);

function startShift() {
  game.phase = 'play';
  hud.overlayStart.classList.add('hidden');
  audio.unlock();
  feedEvent(hud, 'SHIFT START — tow marked modules to the carrier net');
}

function endShift(win) {
  game.phase = 'over';
  hud.endStats.innerHTML = win
    ? `ALL 6 ORIGINS LOGGED — ALLOY ${game.alloy} / ${CAMPAIGN.targetAlloy}<br>SHIFT COMPLETE`
    : `SHIFT OVER — ALLOY ${game.alloy} / ${CAMPAIGN.targetAlloy} · ORIGINS ${game.loggedOrigins.size}/6`;
  hud.overlayEnd.classList.remove('hidden');
  if (!win) audio.alarm();
}

function resetShift() {
  game.alloy = 0;
  game.fuel = CAMPAIGN.fuelMax;
  game.timeLeft = CAMPAIGN.missionSeconds;
  game.loggedOrigins.clear();
  game.deliveredSites.clear();
  game.nextSiteIndex = 0;
  game.scanCooldown = 0;
  game.scanReveal = 0;
  game.freeModules.length = 0;
  for (const mod of world.modules) {
    mod.delivered = false;
    mod.group.visible = true;
    const a = (mod.site.angle * Math.PI) / 180;
    mod.group.position.set(Math.cos(a) * mod.site.radius, 0, Math.sin(a) * mod.site.radius);
  }
  tow.attached = null;
  tow.beam.visible = false;
  tow.tether.visible = false;
  ship.position.set(0, 0, 52);
  ship.velocity.set(0, 0, 0);
  ship.heading = Math.PI;
  document.querySelectorAll('#log-list li').forEach((li) => {
    li.classList.remove('found');
    li.querySelector('.log-mark').textContent = '○';
  });
  hud.overlayEnd.classList.add('hidden');
  game.phase = 'play';
}

function doScan() {
  if (game.scanCooldown > 0 || game.phase !== 'play') return;
  game.scanCooldown = CAMPAIGN.scanCooldown;
  game.scanPulse = 1;
  game.scanReveal = 5;
  audio.scan();
  const found = world.modules.filter((m) => !m.delivered
    && m.group.position.distanceTo(ship.position) < CAMPAIGN.scanRadius);
  feedEvent(hud, `SCAN: ${found.length} MODULE${found.length === 1 ? '' : 'S'} TAGGED IN ${CAMPAIGN.scanRadius} m`);
  for (const mod of found) mod.label.material.opacity = 1;
}

function updateCamera(dt) {
  const forward = shipForward(ship);
  // Pull back and climb while towing: the swinging load must stay in
  // frame without ever sitting on the lens.
  const distance = tow.attached ? 46 : 34;
  const height = tow.attached ? 22 : 15;
  const ideal = new THREE.Vector3(
    ship.position.x - forward.x * distance,
    ship.position.y + height,
    ship.position.z - forward.z * distance,
  );
  if (game.cameraDirty) {
    camera.position.copy(ideal);
    game.cameraDirty = false;
  } else {
    camera.position.lerp(ideal, Math.min(1, dt * 4));
  }
  const look = new THREE.Vector3(
    ship.position.x + forward.x * 26,
    ship.position.y + 1,
    ship.position.z + forward.z * 26,
  );
  camera.lookAt(look);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(game.clock.getDelta(), 0.05);
  game.elapsed += dt;
  input.poll();

  if (game.phase === 'title' && (input.startPressed || input.lockPressed)) startShift();
  if (game.phase === 'over' && input.restartPressed) resetShift();
  if (game.phase === 'title' || game.phase === 'over') {
    // Idle drift behind the overlays: the field keeps breathing.
    for (const piece of world.debris) {
      piece.rotation.x += piece.userData.spin.x * dt;
      piece.rotation.y += piece.userData.spin.y * dt;
    }
    updateCamera(dt);
    renderer.render(scene, camera);
    input.clearEdges();
    return;
  }

  if (!game.frozen) {
    // Fuel and time make every route a decision.
    game.timeLeft -= dt;
    if (input.thrust && game.fuel > 0) game.fuel -= CAMPAIGN.fuelThrustDrain * dt;
    if (tow.attached && game.fuel > 0) game.fuel -= CAMPAIGN.fuelTowDrain * dt;
    const nearCarrier = ship.position.distanceTo(new THREE.Vector3(0, 0, 0)) < CAMPAIGN.refuelRadius;
    if (nearCarrier) game.fuel = Math.min(CAMPAIGN.fuelMax, game.fuel + CAMPAIGN.fuelRefuelRate * dt);
    game.scanCooldown = Math.max(0, game.scanCooldown - dt);
    game.scanReveal = Math.max(0, game.scanReveal - dt);

    if (input.scanPressed) doScan();
    if (input.lockPressed && !tow.attached) {
      const locked = tryLock(tow, world.modules, ship.position);
      if (locked) {
        audio.lock();
        feedEvent(hud, `TRACTOR LOCK: ${locked.site.name} module secured`);
      }
    }
    if (input.releasePressed && tow.attached) {
      const thrown = releaseTow(tow);
      if (thrown) {
        game.freeModules.push({ module: thrown.module, velocity: thrown.velocity, slingTimer: 3 });
        feedEvent(hud, 'SLINGSHOT RELEASE — module flying to the net');
      }
    }

    const accelFactor = tow.attached ? SHIP.towAccelFactor : 1;
    const canThrust = game.fuel > 0;
    stepShip(ship, { ...input, thrust: input.thrust && canThrust }, dt, accelFactor);
    stepTow(tow, ship, dt, game.freeModules);
    const netPos = new THREE.Vector3(0, 0, 19);
    const delivery = checkDelivery(tow, game.freeModules, netPos, game.loggedOrigins);
    if (delivery) {
      const { site, factors } = delivery;
      game.alloy += factors.total;
      game.loggedOrigins.add(site.origin);
      game.deliveredSites.add(SITES.indexOf(site));
      game.nextSiteIndex = Math.min(SITES.length, game.nextSiteIndex + 1);
      logOrigin(hud, site.origin);
      audio.deliver();
      showBanner(
        hud,
        `DELIVERED! +${factors.total} ALLOY — ${site.origin.toUpperCase()} LOGGED`,
        `${factors.base} ALLOY × ${factors.tensionBonus.toFixed(1)} TENSION × ${factors.originBonus.toFixed(1)} ORIGIN${factors.slingBonus > 1 ? ' × 1.5 SLINGSHOT' : ''} = ${factors.total}`,
      );
      feedEvent(hud, `DELIVERY +${factors.total} ALLOY — ${site.origin} logged (${game.loggedOrigins.size}/6)`);
      if (game.nextSiteIndex < SITES.length) {
        feedEvent(hud, `NEW SITE UNLOCKED: ${SITES[game.nextSiteIndex].name}`);
      }
      if (game.loggedOrigins.size === SITES.length) endShift(true);
    }
    if (game.timeLeft <= 0) endShift(false);
    if (game.fuel <= 0 && !tow.attached) {
      // Out of fuel away from the carrier: drift, then the shift ends.
      if (ship.velocity.length() < 2) endShift(false);
    }

    // Debris tumbles; beacons pulse; the carrier beacon blinks.
    for (const piece of world.debris) {
      piece.rotation.x += piece.userData.spin.x * dt;
      piece.rotation.y += piece.userData.spin.y * dt;
      piece.rotation.z += piece.userData.spin.z * dt;
    }
    const pulse = 0.6 + Math.sin(game.elapsed * 2.2) * 0.4;
    world.netGlow.material.opacity = 0.35 + pulse * 0.3;
    world.carrierBeacon.material.color.setHex(Math.sin(game.elapsed * 4) > 0 ? 0xff4444 : 0x881111);
  }

  // Scan ring expands and fades; labels dim again when the reveal ends.
  // Frozen (screenshot) frames hold the ring still.
  if (game.scanPulse > 0) {
    const radius = (1 - game.scanPulse) * CAMPAIGN.scanRadius;
    scanRing.visible = true;
    scanRing.position.copy(ship.position);
    scanRing.scale.set(radius, radius, 1);
    scanRing.material.opacity = game.scanPulse * 0.8;
    if (!game.frozen) game.scanPulse = Math.max(0, game.scanPulse - dt * 0.45);
    if (game.scanPulse === 0) scanRing.visible = false;
  }
  if (game.scanReveal === 0) {
    for (const mod of world.modules) {
      if (!mod.delivered) mod.label.material.opacity = 0.9;
    }
  }

  updateCamera(dt);
  updateHud(hud, game);
  syncShipVisual(ship);
  renderer.render(scene, camera);
  input.clearEdges();
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

if (shotName) {
  stageShot(game, hud, shotName);
  hud.overlayStart.classList.add('hidden');
  updateHud(hud, game);
  updateCamera(1);
} else {
  hud.overlayStart.classList.remove('hidden');
}
animate();
