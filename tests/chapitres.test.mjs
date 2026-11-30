import test from 'node:test';
import assert from 'node:assert/strict';
import {CH, serieDe, corrigeDe} from '../training/chapitres/autres.mjs';

test('chapitres 2-15 : chaque cas a une réponse juste parmi les choix, et un verdict', () => {
  for (const [code, k] of Object.entries(CH)) {
    for (let s = 1; s < 60; s++) for (const c of serieDe(code, s, 5)) {
      const r = corrigeDe(code, c);
      assert.ok(['GO', 'STOP', 'DONE', 'HOLD'].includes(r.verdict), `${code} verdict`);
      r.etapes.forEach((id, i) => { const e = k.etapes[i]; assert.ok(e.choix.some(x => x.id === id), `${code} étape ${i} : ${id}`); assert.ok(e.question(c).length > 3 && e.pourquoi(c).length > 10); });
      assert.ok(k.presentation(c).length > 10);
    }
  }
});

test('chapitres : règles clés', () => {
  assert.equal(corrigeDe('dc', {sujet: 'dcat', semaines: 29, inscrite: true}).verdict, 'GO');
  assert.equal(corrigeDe('dc', {sujet: 'dcat', semaines: 34, inscrite: true}).verdict, 'HOLD');
  assert.equal(corrigeDe('va', {age: 15, demande: 'calendrier'}).verdict, 'STOP');
  assert.equal(corrigeDe('tc', {profil: 'stagiaire', site: 'px', ferie: true}).etapes[3], 'mardi');
  assert.equal(corrigeDe('cm', {vaccin: 'covid', critere: 'vit avec une personne à risque', admis: false}).verdict, 'STOP');
  assert.equal(corrigeDe('vb', {mois: 12, poids: 9, premature: true}).verdict, 'STOP');
  assert.equal(corrigeDe('vb', {mois: 12, poids: 9, condition: 'trisomie 21'}).verdict, 'GO');
  assert.equal(corrigeDe('zo', {age: 60}).verdict, 'STOP');
  assert.equal(corrigeDe('zo', {age: 75, dose1: 6}).verdict, 'HOLD');
  assert.equal(corrigeDe('zo', {age: 50, immuno: true, dose1: 3}).verdict, 'GO');
  assert.equal(corrigeDe('pr', {raison: 'rdv', age: 10}).verdict, 'STOP');
  assert.equal(corrigeDe('sa', {age: 2, gorge: true}).verdict, 'STOP');
  assert.equal(corrigeDe('cv', {profil: 'employe'}).etapes[0], 'sst');
  assert.equal(corrigeDe('cr', {age: 60, colo: 3}).verdict, 'STOP');
  assert.equal(corrigeDe('vp', {age: 40, col: true, incendie: true}).etapes[1], 'csl');
  assert.equal(corrigeDe('ch', {gmf: 'Novomed', age: 60, quartier: 'ndg'}).etapes[2], 'csl');
  assert.equal(corrigeDe('tp', {sit: 'x', gare: 'chef'}).verdict, 'HOLD');
});
