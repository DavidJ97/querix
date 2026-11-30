// Simulation d'appels en dialogue : moteur du jeu (indépendant de l'interface, testé).
// Réutilise les règles testées des 15 chapitres (rougeole.mjs, autres.mjs).
//
// Boucle d'un appel : l'appelant se présente → à chaque étape du protocole, l'agent choisit LA bonne question
// (dans l'ordre du protocole, sans question clinique hors protocole) → l'appelant (ou le dossier) répond →
// l'agent choisit l'action → … → verdict → l'agent choisit la phrase de conclusion.
// Progression par journées (façon Papers, Please) : chaque journée ajoute un chapitre ; les chapitres ratés reviennent (répétition espacée).

import {ETAPES as RG_ETAPES, RDV as RG_RDV, serie as rgSerie, presentation as rgPresentation, rng} from './rougeole.mjs';
import {CH, serieDe, estJuste} from './autres.mjs';
import {CHAPITRES} from './index.mjs';

export {estJuste};

// Question posée par l'agent à chaque étape ; « dossier » = l'agent consulte Panorama / SI-PMI ; null = décision sans question.
export const DEMANDES = {
  rg: [['appelant', 'Quelle est votre année de naissance, et pour quelle raison voulez-vous le vaccin ?'], ['appelant', "Avez-vous une preuve d'immunité : attestation médicale ou sérologie ?"], ['dossier', 'Je regarde les doses inscrites à votre profil Panorama.'], ['dossier', 'Je valide votre profil avec la RAMQ : nom, nom de jeune fille de votre mère, adresse, date de naissance…'], ['appelant', 'Avez-vous de la fièvre, une éruption, de la toux, ou été en contact avec un cas de rougeole ?']],
  dc: [['appelant', 'Pour quelle raison appelez-vous aujourd’hui ?'], ['appelant', 'À combien de semaines de grossesse êtes-vous ? Avez-vous déjà reçu le dcaT pendant cette grossesse ?'], ['appelant', 'Êtes-vous inscrite au programme « Ma grossesse » ?'], null],
  ve: [['dossier', 'J’ouvre le profil SI-PMI de l’enfant.'], ['dossier', 'Je lis son registre de vaccination.'], null],
  va: [['appelant', 'Quel âge avez-vous, et quel vaccin souhaitez-vous ?'], null, null],
  tc: [['appelant', 'Quel est votre emploi ou votre stage ?'], ['appelant', 'Avez-vous de la toux depuis deux semaines, de la fièvre, des sueurs la nuit, une perte de poids ?'], null, ['appelant', 'Quel point de service vous convient le mieux ?']],
  cm: [['appelant', 'Quel vaccin souhaitez-vous recevoir ?'], ['appelant', 'Lequel de ces critères s’applique à vous : 65 ans et plus, maladie chronique, enceinte, personnel de la santé… ?'], null],
  vb: [['dossier', 'Je vérifie dans SI-PMI les doses reçues cette saison.'], ['appelant', 'Quelle est sa date de naissance et son poids ? Est-il né prématuré ou a-t-il une condition particulière ?']],
  zo: [['appelant', 'Quel âge avez-vous ?'], ['appelant', 'Avez-vous déjà reçu une dose de Shingrix, le Zostavax, ou eu un zona ?']],
  pr: [['appelant', 'Pour quelle raison appelez-vous ?'], ['appelant', 'Quel âge a la personne ? Avez-vous la carte RAMQ et la requête papier signée par le médecin ?'], ['appelant', 'Votre test doit-il se faire à jeun ?']],
  sa: [['dossier', 'Je regarde l’âge de la personne dans Panorama.'], ['appelant', 'A-t-elle mal à la gorge ?'], null, null],
  cv: [['appelant', 'Quel est votre emploi, ou pour quelle raison voulez-vous un test ?'], null],
  cr: [['appelant', 'Quel âge avez-vous ? Y a-t-il un cancer colorectal dans votre famille ?'], ['appelant', 'À quand remonte votre dernier test de selles (RSOSi) ou votre dernière coloscopie ?']],
  vp: [['appelant', 'Quel âge avez-vous ?'], null],
  ch: [['appelant', 'De quel GMF êtes-vous patient(e) ?'], ['appelant', 'Quelques questions de vérification : votre âge, vos diagnostics, vos médicaments, êtes-vous enceinte ?'], ['appelant', 'Quelle est votre adresse ?']],
  tp: [['appelant', 'Quel âge a votre enfant, et a-t-il un médecin de famille ?']],
};

// Questions hors protocole : ce qu'un agent ne doit pas demander, avec la leçon.
const PIEGES_COMMUNS = [
  ['Quels médicaments prenez-vous en ce moment ?', "Ce n'est pas une question du protocole : l'agent ne fait pas d'évaluation clinique."],
  ['Avez-vous une assurance privée ?', "Ce n'est pas une question du protocole."],
  ['Pouvez-vous me décrire vos antécédents médicaux ?', "L'agent ne pose pas de questions cliniques hors protocole ; c'est le rôle de l'infirmière."],
];
const PIEGES = {
  zo: [['Pour quelle maladie êtes-vous immunodéprimé(e), exactement ?', "On ne questionne pas le client sur sa santé ; s'il hésite, on prend le rendez-vous et il sera évalué sur place."]],
  cm: [['Quelle est votre maladie chronique, exactement ?', "L'agent n'interprète pas la situation clinique ; en cas de doute, c'est l'infirmière."]],
  vb: [['Quel est le diagnostic exact de votre bébé ?', "L'agent ne pose pas de diagnostic ; parent incertain → chef d'équipe."]],
  vp: [['Êtes-vous une femme ?', 'Rester inclusif : on vise toute personne qui a un col de l’utérus, peu importe l’identité de genre.']],
};

// Phrases de conclusion : une juste (consignes du chapitre) et deux pièges.
const CONCLUSIONS_FAUSSES = [['C’est réglé : votre vaccin est garanti, pas besoin de rien apporter.', 'On ne garantit jamais le vaccin et on rappelle toujours les consignes.'], ['Rappelez-nous plus tard pour connaître le lieu.', 'Le lieu et les consignes se donnent pendant l’appel.']];

export const CHAP = Object.fromEntries(CHAPITRES.map(m => {
  if (m.code === 'rg') return ['rg', {meta: m, etapes: RG_ETAPES, presentation: rgPresentation, rdv: RG_RDV, serie: (s, n) => rgSerie(s, n)}];
  const k = CH[m.code];
  return [m.code, {meta: m, etapes: k.etapes, presentation: k.presentation, rdv: k.rdv, serie: (s, n) => serieDe(m.code, s, n)}];
}));

const melanger = (r, a) => a.map(x => [r(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);

// Choix de la prochaine question à l'étape i : la bonne + une question trop tôt (étape suivante) + un piège.
export function questionsPour(code, i, r) {
  const d = DEMANDES[code][i];
  if (!d) return null;
  const opts = [{texte: d[1], juste: true}];
  const plusTard = DEMANDES[code].slice(i + 1).find(Boolean);
  if (plusTard) opts.push({texte: plusTard[1], juste: false, lecon: `Pas encore : le protocole vérifie d’abord « ${CHAP[code].etapes[i].titre} ».`});
  const pool = [...(PIEGES[code] || []), ...PIEGES_COMMUNS];
  const p = pool[Math.floor(r() * pool.length)]; opts.push({texte: p[0], juste: false, lecon: p[1]});
  return melanger(r, opts);
}

export function conclusionsPour(code, r) {
  const k = CHAP[code];
  return melanger(r, [{texte: k.rdv.consignes.join(' · '), juste: true}, ...CONCLUSIONS_FAUSSES.map(([t, l]) => ({texte: t, juste: false, lecon: l}))]);
}

// Journée d (1 à 15) : le nouveau chapitre (3 appels) + 2 appels de révision (chapitres ratés en priorité, sinon déjà vus).
export function journee(d, seed, rappels = []) {
  const r = rng(seed), codes = CHAPITRES.map(c => c.code), nouveau = codes[d - 1], vus = codes.slice(0, d - 1);
  const revision = [...new Set([...rappels.filter(c => vus.includes(c)), ...melanger(r, vus)])].slice(0, d === 1 ? 0 : 2);
  const appels = CHAP[nouveau].serie(seed, d === 1 ? 5 : 3).map(c => ({code: nouveau, cas: c}));
  revision.forEach((code, i) => appels.push({code, cas: CHAP[code].serie(seed + 17 * (i + 1), 1)[0], revision: true}));
  return {nouveau, appels};
}

export const MAX_PATIENCE = 3;

// Bibliothèque : déroulé complet d'un cas (la bonne décision à chaque étape, jusqu'au verdict).
export function parcours(code, c) {
  const etapes = CHAP[code].etapes, pas = [];
  for (let i = 0; i < etapes.length; i++) {
    const e = etapes[i], ch = e.choix.find(x => estJuste(e, c, x.id));
    pas.push({titre: e.titre, question: e.question(c), choix: ch.label, pourquoi: e.pourquoi(c)});
    const f = e.fin(ch.id); if (f) return {pas, fin: f};
  }
  return {pas, fin: null};
}
// Cas de démonstration : celui qui traverse le plus d'étapes (de préférence jusqu'au rendez-vous).
export function casDemo(code, seed = 11) {
  let best = null;
  for (const c of CHAP[code].serie(seed, 60)) { const p = parcours(code, c), s = p.pas.length + (p.fin?.verdict === 'GO' ? 0.5 : 0); if (!best || s > best.s) best = {s, cas: c, ...p}; }
  return best;
}
