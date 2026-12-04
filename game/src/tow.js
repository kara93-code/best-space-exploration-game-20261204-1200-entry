// Kitewake Salvage — tractor beam, tether swing and delivery scoring.
// One job: the tow mechanic. The module hangs on a spring tether behind
// the ship, swings with momentum, and pays on delivery by its factors.

import * as THREE from 'three';
import { CAMPAIGN, deliveryFactors } from './config.js';

export function buildTow(scene) {
  const beamMat = new THREE.LineBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.9 });
  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const beam = new THREE.Line(beamGeo, beamMat);
  beam.visible = false;
  beam.frustumCulled = false;
  scene.add(beam);

  const tetherMat = new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95 });
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const tether = new THREE.Line(tetherGeo, tetherMat);
  tether.visible = false;
  tether.frustumCulled = false;
  scene.add(tether);

  return {
    beam, tether,
    attached: null, // { module, velocity, slingshot, slingTimer }
    tension: 0,
    lastDelivery: null,
  };
}

export function towAnchorPoint(shipPos, heading) {
  // The load trails behind the ship but offset to starboard and slightly
  // low, so it never sits on the chase camera's sightline.
  const back = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
  const side = new THREE.Vector3(-back.z, 0, back.x);
  return new THREE.Vector3(
    shipPos.x + back.x * 10 + side.x * 12,
    shipPos.y - 3,
    shipPos.z + back.z * 10 + side.z * 12,
  );
}

// Lock the nearest undelivered module inside tow range of the ship.
export function tryLock(tow, modules, shipPos) {
  if (tow.attached) return null;
  let best = null;
  let bestDist = CAMPAIGN.towRange;
  for (const mod of modules) {
    if (mod.delivered) continue;
    const d = mod.group.position.distanceTo(shipPos);
    if (d < bestDist) { best = mod; bestDist = d; }
  }
  if (!best) return null;
  tow.attached = {
    module: best,
    velocity: new THREE.Vector3(),
    slingshot: false,
    slingTimer: 0,
  };
  best.label.visible = false; // the HUD names the tow; the tag would fill the lens
  best.pillar.visible = false; // the beacon is for finding, not for towing
  tow.beam.visible = true;
  tow.tether.visible = true;
  return best;
}

// Release the module with its current swing velocity: a slingshot throw
// toward wherever it is already flying.
export function releaseTow(tow) {
  if (!tow.attached) return null;
  const mod = tow.attached.module;
  tow.attached.slingshot = true;
  tow.attached.slingTimer = 3;
  const released = tow.attached;
  tow.attached = null;
  mod.label.visible = true;
  mod.pillar.visible = true;
  tow.beam.visible = false;
  tow.tether.visible = false;
  return { module: mod, velocity: released.velocity.clone(), slingshot: true };
}

// Spring the towed module toward its anchor point; tension is how far
// the tether is stretched past its rest length, plus the swing speed.
export function stepTow(tow, shipState, dt, freeModules) {
  const anchor = towAnchorPoint(shipState.position, shipState.heading);
  if (tow.attached) {
    const att = tow.attached;
    const mod = att.module;
    const toAnchor = new THREE.Vector3().subVectors(anchor, mod.group.position);
    const stretch = toAnchor.length() - CAMPAIGN.tetherLength;
    const spring = 5.2;
    att.velocity.addScaledVector(toAnchor.normalize(), Math.max(0, stretch) * spring * dt);
    att.velocity.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
    // The module keeps some of the ship's own momentum: that is the swing.
    att.velocity.addScaledVector(shipState.velocity, 0.9 * dt);
    mod.group.position.addScaledVector(att.velocity, dt);
    const tension = THREE.MathUtils.clamp(
      (Math.max(0, stretch) / (CAMPAIGN.tetherMaxStretch - CAMPAIGN.tetherLength)) * 0.7
      + Math.min(0.3, att.velocity.length() / 160),
      0, 1,
    );
    tow.tension = tension;
    const pos = tow.tether.geometry.attributes.position;
    pos.setXYZ(0, anchor.x, anchor.y, anchor.z);
    pos.setXYZ(1, mod.group.position.x, mod.group.position.y, mod.group.position.z);
    pos.needsUpdate = true;
    const beamPos = tow.beam.geometry.attributes.position;
    beamPos.setXYZ(0, shipState.position.x, shipState.position.y, shipState.position.z);
    beamPos.setXYZ(1, mod.group.position.x, mod.group.position.y, mod.group.position.z);
    beamPos.needsUpdate = true;
    mod.group.rotation.y += dt * 0.4;
    mod.group.rotation.x = Math.sin(att.velocity.length() * 0.05) * 0.2;
    return { attached: true, tension };
  }
  // A released module coasts on its throw and slows down.
  for (const free of freeModules) {
    if (!free.velocity || free.velocity.lengthSq() < 0.01) continue;
    free.module.group.position.addScaledVector(free.velocity, dt);
    free.velocity.multiplyScalar(Math.max(0, 1 - 0.5 * dt));
    free.slingTimer -= dt;
    if (free.slingTimer <= 0) free.velocity.set(0, 0, 0);
  }
  tow.tension = 0;
  return { attached: false, tension: 0 };
}

// Delivery: the module (towed or slingshot) is inside the docking net.
export function checkDelivery(tow, freeModules, netPosition, loggedOrigins) {
  const candidates = [];
  if (tow.attached) candidates.push({ module: tow.attached.module, slingshot: false });
  for (const free of freeModules) {
    if (free.velocity && free.velocity.lengthSq() > 0.01) {
      candidates.push({ module: free.module, slingshot: free.slingTimer > 0 });
    }
  }
  for (const cand of candidates) {
    const d = cand.module.group.position.distanceTo(netPosition);
    if (d > CAMPAIGN.dockRadius) continue;
    const site = cand.module.site;
    const firstOrigin = !loggedOrigins.has(site.origin);
    const factors = deliveryFactors(site.base, tow.tension, firstOrigin, cand.slingshot);
    cand.module.delivered = true;
    cand.module.group.visible = false;
    if (tow.attached && tow.attached.module === cand.module) {
      tow.attached = null;
      tow.beam.visible = false;
      tow.tether.visible = false;
    }
    for (let i = freeModules.length - 1; i >= 0; i--) {
      if (freeModules[i].module === cand.module) freeModules.splice(i, 1);
    }
    tow.lastDelivery = { site, factors, tension: tow.tension };
    return tow.lastDelivery;
  }
  return null;
}
