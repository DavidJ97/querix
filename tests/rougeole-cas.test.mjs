import test from 'node:test';
import assert from 'node:assert/strict';
import {ETAPES, creerCas, serie, corrige, dosesRequises, rng} from '../training/chapitres/rougeole.mjs';
import {CHAPITRES} from '../training/chapitres/index.mjs';

test('catalogue : 15 chapitres numérotés, un jeu et un but chacun', () => {
  assert.equal(CHAPITRES.length, 15);
  CHAPITRES.forEach((c, i) => { assert.equal(c.num, i + 1); assert.ok(c.jeu && c.but && c.mecanique); });
  assert.equal(new Set(CHAPITRES.map(c => c.jeu)).size, 15, 'un jeu différent par chapitre');
});

test('rougeole : doses requises selon l’année de naissance et le motif', () => {
  assert.equal(dosesRequises({ageMois: 8}), 'bebe');
  assert.equal(dosesRequises({naissance: 1965}), 'protege');
  assert.equal(dosesRequises({naissance: 1975, motif: 'garderie'}), 1);
  assert.equal(dosesRequises({naissance: 1975, motif: 'sante'}), 2);
  assert.equal(dosesRequises({naissance: 1975, motif: 'voyage'}), 2);
  assert.equal(dosesRequises({naissance: 1992, motif: 'autre'}), 2);
});

test('rougeole : verdicts attendus des scénarios clés', () => {
  assert.equal(corrige({ageMois: 6, dosesProfil: 0, apparie: true}).verdict, 'STOP');
  assert.equal(corrige({naissance: 1960, dosesProfil: 0, apparie: true}).verdict, 'DONE');
  assert.equal(corrige({naissance: 1990, motif: 'autre', preuve: 'serologie', dosesProfil: 0, apparie: true}).verdict, 'DONE');
  assert.equal(corrige({naissance: 1990, motif: 'autre', dosesProfil: 0, carnet: 'autre', apparie: true}).verdict, 'STOP');
  assert.equal(corrige({naissance: 1990, motif: 'sante', dosesProfil: 2, apparie: true}).verdict, 'DONE');
  assert.equal(corrige({naissance: 1990, motif: 'autre', dosesProfil: 0, apparie: true, symptome: 'fièvre'}).verdict, 'STOP');
  const ok = corrige({naissance: 1990, motif: 'autre', dosesProfil: 1, apparie: false, ecart: 'adresse'});
  assert.equal(ok.verdict, 'GO'); assert.equal(ok.etapes.find(e => e.poste === 4).juste, 'nonapparie');
});

test('rougeole : chaque cas généré a une réponse juste parmi les choix, à chaque poste joué', () => {
  for (let s = 1; s < 200; s++) {
    const c = creerCas(rng(s));
    for (const e of corrige(c).etapes) {
      const etape = ETAPES.find(x => x.poste === e.poste);
      assert.ok(etape.choix.some(ch => ch.id === e.juste), `seed ${s} poste ${e.poste} : ${e.juste}`);
      assert.ok(etape.question(c).length > 5 && etape.pourquoi(c).length > 5);
    }
  }
  assert.equal(new Set(serie(7, 5).map(c => JSON.stringify(corrige(c).verdict + corrige(c).etapes.length))).size >= 3, true, 'série variée');
});
