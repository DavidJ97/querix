import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAP, DEMANDES, questionsPour, conclusionsPour, journee, estJuste} from '../training/chapitres/appels.mjs';
import {rng} from '../training/chapitres/rougeole.mjs';

test('appels : une question (ou une décision directe) pour chaque étape de chaque chapitre', () => {
  for (const [code, k] of Object.entries(CHAP)) {
    assert.equal(DEMANDES[code].length, k.etapes.length, code);
    assert.ok(DEMANDES[code].some(Boolean), `${code} a au moins une question`);
  }
});

test('appels : chaque choix de question a exactement une bonne réponse, les autres ont une leçon', () => {
  const r = rng(3);
  for (const code of Object.keys(CHAP)) DEMANDES[code].forEach((d, i) => {
    const q = questionsPour(code, i, r);
    if (!d) { assert.equal(q, null); return; }
    assert.equal(q.filter(x => x.juste).length, 1);
    q.filter(x => !x.juste).forEach(x => assert.ok(x.lecon.length > 10));
    const c = conclusionsPour(code, r); assert.equal(c.filter(x => x.juste).length, 1);
  });
});

test('journées : le nouveau chapitre + révision, les chapitres ratés reviennent en priorité', () => {
  const j1 = journee(1, 5); assert.equal(j1.nouveau, 'rg'); assert.equal(j1.appels.length, 5);
  const j5 = journee(5, 5, ['dc']); assert.equal(j5.nouveau, 'tc');
  assert.equal(j5.appels.filter(a => a.code === 'tc').length, 3);
  assert.ok(j5.appels.some(a => a.revision && a.code === 'dc'), 'révision du chapitre raté');
  for (let d = 1; d <= 15; d++) for (const a of journee(d, d * 7).appels) {
    const e = CHAP[a.code].etapes[0]; assert.ok(e.choix.some(ch => estJuste(e, a.cas, ch.id)), `${a.code} jour ${d}`);
    assert.ok(CHAP[a.code].presentation(a.cas).length > 10);
  }
});

import {parcours, casDemo} from '../training/chapitres/appels.mjs';
test('bibliothèque : chaque chapitre a un cas de démonstration qui aboutit à un verdict', () => {
  for (const code of Object.keys(CHAP)) {
    const d = casDemo(code); assert.ok(d.fin, code); assert.ok(d.pas.length >= 1 && d.pas.length <= 5, code);
    d.pas.forEach(p => assert.ok(p.question && p.choix && p.pourquoi, code));
    assert.deepEqual(parcours(code, d.cas).pas.length, d.pas.length);
  }
});
