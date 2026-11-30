import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluate} from '../packages/decision-engine/engine.mjs';
const g = JSON.parse(readFileSync(new URL('../training/rougeole-fictive.json', import.meta.url)));

test('mission fictive : cinq étapes, une par poste, dans l’ordre', () => {
  assert.equal(g.fictional, true);
  const order = ['naissance', 'immunite', 'hors-pays', 'panorama', 'symptomes'], a = {};
  order.forEach((id, i) => { const r = evaluate(g, a); assert.equal(r.questionId, id); assert.equal(g.nodes[id].station, i + 1); a[id] = id === 'symptomes' ? 'non' : 'oui'; });
  assert.equal(evaluate(g, a).verdict, 'DONE');
});
test('mission fictive : information manquante = arrêt', () => {
  assert.equal(evaluate(g, {naissance: 'non'}).verdict, 'STOP');
});
