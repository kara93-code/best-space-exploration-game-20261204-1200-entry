// Kitewake Salvage — the player salvage ship: mesh and flight physics.
// One job: a ship that visibly thrusts, drifts and turns, big in frame.

import * as THREE from 'three';
import { SHIP } from './config.js';

export function buildShip(scene) {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.45, metalness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.5, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b3542, roughness: 0.4, metalness: 0.75 });

  // Long nose, wide hull, swept wings: a silhouette you know at a glance.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7, 4), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.y = Math.PI / 4;
  nose.position.z = 8.5;
  ship.add(nose);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.4, 10), whiteMat);
  ship.add(hull);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 9), hullMat);
  spine.position.set(0, 1.6, -1);
  ship.add(spine);
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x9fe8ff, roughness: 0.15, metalness: 0.3, emissive: 0x1a5a7a, emissiveIntensity: 0.6 }),
  );
  canopy.scale.set(1, 0.6, 1.6);
  canopy.position.set(0, 1.9, 3.4);
  ship.add(canopy);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.5, 4.2), hullMat);
    wing.position.set(side * 5.6, -0.4, -2.5);
    wing.rotation.y = side * -0.35;
    ship.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 3.6), darkMat);
    tip.position.set(side * 9.2, 0.2, -3.6);
    ship.add(tip);
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 3.4, 12), darkMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 2.6, 0, -6.2);
    ship.add(engine);
  }
  // Engine glow: two sprites that flare while thrusting.
  const flameMat = new THREE.SpriteMaterial({ color: 0x66c8ff, transparent: true, opacity: 0.9, depthWrite: false });
  const flames = [];
  for (const side of [-1, 1]) {
    const flame = new THREE.Sprite(flameMat.clone());
    flame.position.set(side * 2.6, 0, -8.6);
    flame.scale.set(3.4, 3.4, 1);
    ship.add(flame);
    flames.push(flame);
  }
  const headlamp = new THREE.PointLight(0xffe0b0, 18, 60, 1.5);
  headlamp.position.set(0, 1, 12);
  ship.add(headlamp);
  ship.traverse((part) => { if (part.isMesh) part.castShadow = false; });
  scene.add(ship);

  const state = {
    group: ship,
    flames,
    position: new THREE.Vector3(0, 0, 52),
    velocity: new THREE.Vector3(),
    heading: Math.PI,
    thrusting: false,
    bobPhase: 0,
  };
  return state;
}

// Fixed-step flight: thrust along heading, drag bleeds speed, the ship
// banks into its turn and bobs gently so motion reads on screen.
export function stepShip(state, input, dt, accelFactor) {
  const { position, velocity } = state;
  let turning = 0;
  if (input.left) turning += 1;
  if (input.right) turning -= 1;
  state.heading += turning * SHIP.turnRate * dt;
  state.thrusting = Boolean(input.thrust);
  if (input.thrust) {
    const accel = SHIP.thrustAccel * accelFactor;
    velocity.x += Math.sin(state.heading) * accel * dt;
    velocity.z += Math.cos(state.heading) * accel * dt;
  }
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  velocity.multiplyScalar(drag);
  const speed = velocity.length();
  if (speed > SHIP.maxSpeed) velocity.multiplyScalar(SHIP.maxSpeed / speed);
  position.addScaledVector(velocity, dt);
  state.bobPhase += dt * 1.4;
  position.y = Math.sin(state.bobPhase) * 1.1;
  state.bank = -turning * 0.38;
  state.pitch = state.thrusting ? -0.05 : 0.02;
  syncShipVisual(state);
}

// Sync the mesh to the physics state. Kept separate from the step so a
// frozen (screenshot) frame still shows the ship where the state says.
export function syncShipVisual(state) {
  const g = state.group;
  g.position.copy(state.position);
  g.rotation.y = state.heading;
  g.rotation.z = state.bank || 0;
  g.rotation.x = state.pitch || 0;
  const flare = state.thrusting ? 1 + Math.sin(state.bobPhase * 9) * 0.25 : 0.25;
  for (const flame of state.flames) {
    flame.scale.set(3.4 * flare, 3.4 * flare, 1);
    flame.material.opacity = state.thrusting ? 0.95 : 0.3;
  }
}

export function shipForward(state) {
  return new THREE.Vector3(Math.sin(state.heading), 0, Math.cos(state.heading));
}
