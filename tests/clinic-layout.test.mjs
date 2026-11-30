import test from 'node:test';
import assert from 'node:assert/strict';
import {LAYOUT, ZONES, canStand, findPath, nearestZone, distanceField, fieldDistance, pathLength, moveWithCollisions} from '../apps/web/app/clinicLayout.mjs';

const S = LAYOUT.start;

test('départ et zones de réponse praticables', () => {
  assert.ok(canStand(S.x, S.z));
  for (const z of ZONES) assert.ok(canStand(z.x, z.z), z.label);
});

test('le mobilier bloque le joueur', () => {
  for (const b of LAYOUT.booths) assert.equal(canStand(b.x, LAYOUT.room.z0 + LAYOUT.desk.dz), false, `bureau ${b.num}`);
  assert.equal(canStand(-5.8, 3.0), false, 'accueil');
  assert.equal(canStand(3.4, 1.5), false, 'chaises');
  assert.equal(canStand(-4.2, -0.7), false, 'guide-file');
  assert.equal(canStand(0, 4.98), false, 'mur');
});

test('chaque zone est atteignable par un chemin sans collision', () => {
  for (const z of ZONES) {
    const path = findPath(S, z);
    assert.ok(path.length, z.label);
    let p = S;
    for (const w of path) { for (let t = 1; t <= 20; t++) assert.ok(canStand(p.x + (w.x - p.x) * t / 20, p.z + (w.z - p.z) * t / 20)); p = w; }
    assert.equal(nearestZone(p, ZONES.length), ZONES.indexOf(z), z.label);
    const d = fieldDistance(distanceField(z), {x: Math.round(S.x / 0.2) * 0.2, z: Math.round(S.z / 0.2) * 0.2});
    assert.ok(d !== null && Math.abs(d - pathLength(S, path)) < 2, `${z.label} distance`);
  }
});

test('glissement le long d’un obstacle', () => {
  const p = moveWithCollisions({x: -3, z: 0}, 0.1, -0.3);
  assert.ok(p.x > -3);
});

test('le plan est sérialisable pour Blender', () => {
  const j = JSON.parse(JSON.stringify(LAYOUT));
  assert.equal(j.booths.length, 4);
});

test('le déplacement glisse le long d’un bureau au lieu de s’arrêter, sans le traverser', async () => {
  const {moveWithCollisions, canStand, LAYOUT, PLAYER_RADIUS} = await import('../apps/web/app/clinicLayout.mjs');
  const b = LAYOUT.booths[1], front = LAYOUT.room.z0 + LAYOUT.desk.dz + LAYOUT.desk.d / 2 + 0.02 + PLAYER_RADIUS + 0.01;
  let p = {x: b.x, z: front};
  p = moveWithCollisions(p, 0.3, -0.3);           // en diagonale contre la façade du bureau
  assert.ok(p.x > b.x + 0.25, 'glisse sur le côté');
  assert.ok(canStand(p.x, p.z));
  let q = {x: b.x, z: front + 1};
  for (let i = 0; i < 40; i++) q = moveWithCollisions(q, 0, -0.5);   // grands pas (image lente) : jamais à travers
  assert.ok(q.z >= front - 0.02);
});
