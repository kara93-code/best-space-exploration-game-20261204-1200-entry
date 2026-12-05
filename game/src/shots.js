// Kitewake Salvage — screenshot staging.
// One job: given ?shot=<name>, place the ship, the towed module, the
// carrier and the HUD into one fixed, readable moment, then freeze the
// simulation so the frame a browser captures is always the same render.
// Screenshots are real renders of the game code; staging only picks the
// moment, exactly like pausing mid-flight.

import * as THREE from 'three';
import { SITES } from './config.js';
import { towAnchorPoint } from './tow.js';
import { logOrigin, feedEvent, showBanner } from './hud.js';

function attachModule(game, siteIndex, swing) {
  const mod = game.world.modules[siteIndex];
  const anchor = new THREE.Vector3(
    game.ship.position.x - Math.sin(game.ship.heading) * 10,
    0,
    game.ship.position.z - Math.cos(game.ship.heading) * 10,
  );
  const behind = new THREE.Vector3(-Math.sin(game.ship.heading), 0, -Math.cos(game.ship.heading));
  const side = new THREE.Vector3(-behind.z, 0, behind.x);
  mod.group.position.copy(anchor).addScaledVector(behind, 6).addScaledVector(side, swing);
  mod.group.position.y = 8;
  mod.label.visible = false; // staged tow: the HUD names the load, not a giant tag
  mod.pillar.visible = false; // staged tow: no beacon pillar in the lens
  game.tow.attached = { module: mod, velocity: new THREE.Vector3(), slingshot: false, slingTimer: 0 };
  game.tow.beam.visible = true;
  game.tow.tether.visible = true;
  game.tow.tension = 0.87;
  // Frozen frames never run stepTow, so draw the beam and tether here.
  const tetherAnchor = towAnchorPoint(game.ship.position, game.ship.heading);
  const tetherPos = game.tow.tether.geometry.attributes.position;
  tetherPos.setXYZ(0, tetherAnchor.x, tetherAnchor.y, tetherAnchor.z);
  tetherPos.setXYZ(1, mod.group.position.x, mod.group.position.y, mod.group.position.z);
  tetherPos.needsUpdate = true;
  const beamPos = game.tow.beam.geometry.attributes.position;
  beamPos.setXYZ(0, game.ship.position.x, game.ship.position.y, game.ship.position.z);
  beamPos.setXYZ(1, mod.group.position.x, mod.group.position.y, mod.group.position.z);
  beamPos.needsUpdate = true;
  return mod;
}

function markLogged(game, hud, count) {
  for (let i = 0; i < count; i++) {
    game.loggedOrigins.add(SITES[i].origin);
    game.deliveredSites.add(i);
    logOrigin(hud, SITES[i].origin);
  }
  game.nextSiteIndex = count;
}

// Stage one shot, then freeze: no input, no timer, no drift.
export function stageShot(game, hud, name) {
  game.phase = 'shot';
  game.frozen = true;
  const carrierPos = new THREE.Vector3(0, 0, 0);
  const netPos = new THREE.Vector3(0, 0, 19);

  if (name === 'tow') {
    // Cover: mid-tow, module swinging, carrier ahead, moon behind.
    game.alloy = 240;
    game.fuel = 68;
    game.timeLeft = 212;
    markLogged(game, hud, 2);
    game.ship.position.set(96, 0, 108);
    game.ship.heading = Math.atan2(-96, -108);
    attachModule(game, 2, 20);
    showBanner(hud, 'TOW 87% TENSION — DELIVERY +121 ALLOY', '48 ALLOY × 1.8 TENSION × 1.4 ORIGIN = 121');
    feedEvent(hud, 'HELIX FOUNDRY logged — ORPHEUS ARRAY logged');
    feedEvent(hud, 'TRACTOR LOCK: VESTA DOCK module secured');
  } else if (name === 'deliver') {
    // The payoff frame: module inside the net, delivery banner up.
    game.alloy = 361;
    game.fuel = 74;
    game.timeLeft = 168;
    markLogged(game, hud, 3);
    game.ship.position.set(52, 0, 96);
    game.ship.heading = Math.atan2(-52, -77);
    const mod = game.world.modules[2];
    mod.group.position.copy(netPos);
    mod.pillar.visible = false;
    game.tow.attached = null;
    game.tow.beam.visible = false;
    game.tow.tether.visible = false;
    showBanner(hud, 'DELIVERED! +121 ALLOY — VESTA DOCK ORIGIN LOGGED', '48 ALLOY × 1.8 TENSION × 1.4 ORIGIN = 121');
    feedEvent(hud, 'DELIVERY +121 ALLOY — VESTA DOCK origin logged');
    feedEvent(hud, 'NEW SITE UNLOCKED: KITEWAKE RELIC — 390 m');
  } else if (name === 'scan') {
    // Wide field: scan pulse out while the ship is ALREADY towing — the
    // scan reveals the next module mid-tow, so the payoff banner and the
    // scan result share one frame (G12 in every shot, G11 chain visible).
    game.alloy = 121;
    game.fuel = 82;
    game.timeLeft = 246;
    markLogged(game, hud, 1);
    game.ship.position.set(-120, 0, 40);
    game.ship.heading = -2.53;
    attachModule(game, 1, 20);
    game.scanPulse = 0.55;
    game.scanReveal = 5;
    showBanner(hud, 'TOW 87% TENSION — DELIVERY +121 ALLOY', '48 ALLOY × 1.8 TENSION × 1.4 ORIGIN = 121');
    // Two-line factors: the payoff math first, the scan result second.
    hud.bannerFactors.innerHTML = '48 ALLOY × 1.8 TENSION × 1.4 ORIGIN = 121<br>SCAN SWEEP — 3 MODULES FOUND · NEXT: ORPHEUS ARRAY';
    feedEvent(hud, 'SCAN: ORPHEUS ARRAY module tagged — 52 ALLOY');
    feedEvent(hud, 'HELIX FOUNDRY logged — 48 ALLOY banked');
    feedEvent(hud, 'TRACTOR LOCK: ORPHEUS ARRAY module secured');
  } else {
    // 'start': launch moment at the carrier — the shift opens with the
    // first tow already locked on, tether taut, tension climbing, so the
    // payoff is visible from the very first frame (G12 in every shot).
    game.alloy = 0;
    game.fuel = 100;
    game.timeLeft = 300;
    markLogged(game, hud, 0);
    game.ship.position.set(0, 0, 74);
    game.ship.heading = Math.PI;
    attachModule(game, 0, 20);
    game.tow.tension = 0.34;
    showBanner(hud, 'TOW 34% TENSION — DELIVERY +121 ALLOY', '48 ALLOY × 1.8 TENSION × 1.4 ORIGIN = 121 · FIRST TOW: HELIX FOUNDRY');
    feedEvent(hud, 'SHIFT START — tow marked modules to the carrier net');
    feedEvent(hud, 'TRACTOR LOCK: HELIX FOUNDRY module secured');
  }
  game.cameraDirty = true;
  // A staged frame must keep its banner: cancel the auto-hide timer so
  // the payoff line is still on screen when the screenshot is taken.
  clearTimeout(hud.banner._timer);
}
