import test from 'node:test';
import assert from 'node:assert/strict';
import {LAYOUT, ZONES, canStand, findPath, nearestZone, distanceField, fieldDistance, pathLength, moveWithCollisions} from '../apps/web/app/clinicToon.mjs';

const S = LAYOUT.start;

test('CLSC stylisé : départ et cinq postes praticables', () => {
  assert.ok(canStand(S.x, S.z));
  assert.equal(ZONES.length, 5);
  for (const z of ZONES) assert.ok(canStand(z.x, z.z), z.label);
});

test('CLSC stylisé : mobilier et murs bloquent le joueur', () => {
  for (const s of LAYOUT.stations) assert.equal(canStand(s.x, LAYOUT.room.z0 - LAYOUT.desk.dz), false, `bureau ${s.num}`);
  assert.equal(canStand(-6.6, 2.6), false, 'accueil');
  assert.equal(canStand(LAYOUT.benches[0].x, 2), false, 'banquette');
  assert.equal(canStand(-1.5, 2.5), false, 'file');
  assert.equal(canStand(-4.2, LAYOUT.room.z0 - 0.3), false, 'pilier entre deux arches');
  assert.equal(canStand(7.2, -3.2), false, 'plante');
});

test('CLSC stylisé : chaque poste est atteignable sans collision', () => {
  for (const z of ZONES) {
    const path = findPath(S, z);
    assert.ok(path.length, z.label);
    let p = S;
    for (const w of path) { for (let t = 1; t <= 20; t++) assert.ok(canStand(p.x + (w.x - p.x) * t / 20, p.z + (w.z - p.z) * t / 20)); p = w; }
    assert.equal(nearestZone(p), ZONES.indexOf(z), z.label);
    const d = fieldDistance(distanceField(z), {x: Math.round(S.x / 0.2) * 0.2, z: Math.round(S.z / 0.2) * 0.2});
    assert.ok(d !== null && Math.abs(d - pathLength(S, path)) < 2, `${z.label} distance`);
  }
});

test('CLSC stylisé : on glisse le long de la file sans la traverser', () => {
  let p = {x: -1.05, z: 2.5};
  p = moveWithCollisions(p, -0.3, -0.3);
  assert.ok(p.z < 2.5 && p.x > -1.5, 'glisse');
  let q = {x: -0.9, z: 2.5};
  for (let i = 0; i < 40; i++) q = moveWithCollisions(q, -0.5, 0);
  assert.ok(q.x > -1.5);
});
