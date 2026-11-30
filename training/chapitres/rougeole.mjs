// Chapitre 1 · Rougeole : appels simulés et règles du protocole.
// Règles reprises de CONNAISSANCES.md (§ 4.1) du projet « Appels CIUSSS ». Les appelants sont fictifs.
//
// Un « cas » décrit un appel (faits connus de l'agent). Le parcours suit les 5 postes du CLSC :
//   1 Année de naissance · 2 Preuves d'immunité · 3 Vaccins hors pays (doses au profil) · 4 Profil Panorama (RAMQ) · 5 Symptômes
// À chaque poste, l'agent choisit une action ; une seule est juste. Certaines réponses terminent l'appel (pas de RDV).

export const RDV = {
  module: '80036 · Vaccination générale',
  service: 'Vaccination contre la rougeole 4 ans et plus',
  acces: 'Gestion #2',
  lieux: 'PSL Côte-Saint-Luc (6900 Décarie) ou PSL Parc-Extension (7101 av. du Parc)',
  horaire: 'Du lundi au samedi, de 10 h à 17 h 45',
  consignes: ["Évaluation par l'infirmière sur place", 'Arriver 5 minutes avant', 'Masque obligatoire', 'Apporter la carte RAMQ, le PFSI ou une pièce d’identité'],
};

const ANNEE = 2026;
export const MOTIFS = {sante: 'stagiaire ou travailleur de la santé', voyage: 'voyage', militaire: 'recrue militaire', garderie: 'garderie ou école', autre: 'autre raison'};

// Doses requises selon l'année de naissance (et, pour 1970-1979, le motif).
export function dosesRequises(c) {
  if (c.ageMois !== undefined && c.ageMois < 12) return 'bebe';
  if (c.naissance < 1970) return 'protege';
  if (c.naissance <= 1979) return ['sante', 'voyage', 'militaire'].includes(c.motif) ? 2 : 1;
  return 2;
}

export const ETAPES = [
  {poste: 1, titre: 'Année de naissance',
    question: c => c.ageMois !== undefined ? `Bébé de ${c.ageMois} mois. Combien de doses faut-il ?` : `Né(e) en ${c.naissance}, motif : ${MOTIFS[c.motif]}. Combien de doses faut-il ?`,
    choix: [{id: 'bebe', label: "Aucun vaccin : moins de 12 mois (811 si le parent reste inquiet)"}, {id: 'protege', label: 'Protégé(e) : né(e) avant 1970'}, {id: '1', label: '1 dose'}, {id: '2', label: '2 doses'}],
    juste: c => String(dosesRequises(c)),
    fin: r => r === 'bebe' ? {verdict: 'STOP', texte: "Pas de vaccin avant 12 mois. La santé publique (DRSP) a contacté la famille ; si le parent reste inquiet, il appelle le 811."} :
      r === 'protege' ? {verdict: 'DONE', texte: 'Né(e) avant 1970 : la personne est considérée protégée. Pas de rendez-vous.'} : null,
    pourquoi: c => {
      const d = dosesRequises(c);
      if (d === 'bebe') return 'Moins de 12 mois : aucun vaccin contre la rougeole.';
      if (d === 'protege') return 'Les personnes nées avant 1970 sont considérées protégées.';
      if (c.naissance >= 1980) return 'Né(e) en 1980 ou après : 2 doses.';
      return d === 2 ? 'Né(e) entre 1970 et 1979 : 2 doses pour un stagiaire ou travailleur de la santé, un voyageur ou une recrue militaire.' : 'Né(e) entre 1970 et 1979 : 1 dose pour la garderie, l’école ou une autre raison.';
    }},
  {poste: 2, titre: "Preuves d'immunité",
    question: c => c.preuve === 'attestation' ? 'Il ou elle a une attestation médicale : rougeole avant le 1er janvier 1996.' : c.preuve === 'serologie' ? 'Il ou elle a une sérologie positive.' : 'Aucune preuve d’immunité.',
    choix: [{id: 'preuve', label: 'Preuve valable : pas de rendez-vous'}, {id: 'continuer', label: 'Pas de preuve : je continue'}],
    juste: c => c.preuve ? 'preuve' : 'continuer',
    fin: r => r === 'preuve' ? {verdict: 'DONE', texte: "Preuve d'immunité valable : pas besoin de rendez-vous."} : null,
    pourquoi: () => "Preuves acceptées, sans RDV : attestation médicale (rougeole avant le 1er janvier 1996) ou sérologie positive."},
  {poste: 3, titre: 'Vaccins hors pays',
    question: c => `Profil Panorama : ${c.dosesProfil} dose${c.dosesProfil > 1 ? 's' : ''}. ${c.dosesProfil === 0 ? (c.carnet ? `Vacciné(e) à l'étranger : ${CARNETS[c.carnet]}.` : 'Jamais vacciné(e) à l’étranger.') : ''}`,
    choix: [{id: 'ajour', label: 'Doses à jour : pas de rendez-vous'}, {id: 'rdv', label: 'Il manque une dose : rendez-vous de vaccination'}, {id: 'validation', label: 'Carnet bleu du Québec : RDV de validation'}, {id: 'surplace', label: 'Carnet étranger en français ou en anglais : RDV, validé sur place'}, {id: 'evaluer', label: 'Carnet dans une autre langue : pas de RDV, le carnet doit être évalué'}],
    juste: c => {
      if (c.dosesProfil >= dosesRequises(c)) return 'ajour';
      if (c.dosesProfil === 0 && c.carnet) return {bleu: 'validation', fren: 'surplace', autre: 'evaluer'}[c.carnet];
      return 'rdv';
    },
    fin: r => r === 'ajour' ? {verdict: 'DONE', texte: 'Le nombre de doses requis est déjà au profil : pas de rendez-vous.'} : r === 'evaluer' ? {verdict: 'STOP', texte: "Pas de rendez-vous : le carnet dans une autre langue doit d'abord être évalué."} : null,
    pourquoi: c => c.dosesProfil >= dosesRequises(c) ? 'Le profil contient déjà les doses requises.' : c.dosesProfil === 0 && c.carnet ? 'Aucune dose au profil mais vacciné(e) à l’étranger : carnet bleu → RDV de validation ; carnet en français ou en anglais → RDV validé sur place ; autre langue → pas de RDV, évaluation du carnet.' : 'Il manque au moins une dose : on prend un rendez-vous de vaccination.'},
  {poste: 4, titre: 'Profil Panorama',
    question: c => c.apparie ? 'Nom, nom de jeune fille de la mère, adresse, date de naissance, téléphone, NAM et courriel concordent avec la RAMQ.' : `Écart avec la RAMQ : ${c.ecart}.`,
    choix: [{id: 'ok', label: 'Profil apparié : je continue'}, {id: 'nonapparie', label: 'Je saisis l’écart dans « Profils NON appariés_Rougeole » et je continue, sans modifier le profil'}, {id: 'modifier', label: 'Je corrige le profil moi-même'}],
    juste: c => c.apparie ? 'ok' : 'nonapparie',
    fin: () => null,
    pourquoi: c => c.apparie ? 'Tout concorde : on continue.' : 'Un écart se saisit dans « Profils NON appariés_Rougeole.xlsx » ; on ne modifie jamais le profil.'},
  {poste: 5, titre: 'Symptômes',
    question: c => c.symptome ? `En questionnant : « ${c.symptome} ».` : 'Aucun symptôme, aucun contact soupçonné.',
    choix: [{id: 'rdv', label: 'Rien à signaler : je prends le RDV dans Clic Santé'}, {id: '811', label: 'Symptôme ou contact : pas de RDV, 811'}],
    juste: c => c.symptome ? '811' : 'rdv',
    fin: r => r === '811' ? {verdict: 'STOP', texte: 'Symptôme ou contact soupçonné : pas de rendez-vous, la personne appelle le 811.'} : {verdict: 'GO', texte: 'Rendez-vous à prendre dans Clic Santé.'},
    pourquoi: () => 'Question obligatoire : fièvre, éruption, toux, nez qui coule, conjonctivite, taches de Koplik ou contact soupçonné → pas de RDV, 811.'},
];

export const CARNETS = {bleu: 'carnet bleu du Québec', fren: 'carnet étranger en français ou en anglais', autre: 'carnet dans une autre langue'};
const SYMPTOMES = ["j'ai de la fièvre depuis hier", "j'ai des plaques rouges sur le visage", 'mon collègue a la rougeole', 'je tousse et j’ai les yeux rouges'];
const ECARTS = ['adresse différente', 'nom de jeune fille de la mère différent', 'date de naissance inversée'];
const PRENOMS = ['Amina', 'Lucas', 'Sofia', 'Jean-Marc', 'Mei', 'Karim', 'Chloé', 'Darius', 'Inès', 'Paolo', 'Fatou', 'Noah'];

// Scénarios variés : chacun vise une règle précise du protocole.
const SCENARIOS = [
  r => ({ageMois: 4 + Math.floor(r() * 7)}),
  r => ({naissance: 1955 + Math.floor(r() * 14)}),
  r => ({naissance: 1970 + Math.floor(r() * 10), motif: 'garderie', dosesProfil: 0}),
  r => ({naissance: 1970 + Math.floor(r() * 10), motif: r() < .5 ? 'sante' : 'voyage', dosesProfil: 1}),
  r => ({naissance: 1985 + Math.floor(r() * 30), motif: 'autre', dosesProfil: 0}),
  r => ({naissance: 1981 + Math.floor(r() * 10), motif: 'voyage', preuve: r() < .5 ? 'attestation' : 'serologie'}),
  r => ({naissance: 1990 + Math.floor(r() * 25), motif: 'autre', dosesProfil: 0, carnet: ['bleu', 'fren', 'autre'][Math.floor(r() * 3)]}),
  r => ({naissance: 1988 + Math.floor(r() * 20), motif: 'sante', dosesProfil: 2}),
  r => ({naissance: 1983 + Math.floor(r() * 30), motif: 'autre', dosesProfil: 1, apparie: false}),
  r => ({naissance: 1983 + Math.floor(r() * 30), motif: 'voyage', dosesProfil: 0, symptome: SYMPTOMES[Math.floor(r() * SYMPTOMES.length)]}),
];

export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296); }

export function creerCas(r, i = Math.floor(r() * SCENARIOS.length)) {
  const c = {prenom: PRENOMS[Math.floor(r() * PRENOMS.length)], dosesProfil: 0, apparie: true, ...SCENARIOS[i % SCENARIOS.length](r)};
  if (c.apparie === false) c.ecart = ECARTS[Math.floor(r() * ECARTS.length)];
  c.age = c.ageMois !== undefined ? `${c.ageMois} mois` : `${ANNEE - c.naissance} ans`;
  return c;
}

// Une série de N appels variés (pas deux fois le même scénario).
export function serie(seed, n = 5) {
  const r = rng(seed), ordre = SCENARIOS.map((_, i) => i).sort(() => r() - .5);
  return ordre.slice(0, n).map(i => creerCas(r, i));
}

// Parcours attendu (pour les tests et le corrigé) : liste des étapes jouées et verdict final.
export function corrige(c) {
  const out = [];
  for (const e of ETAPES) {
    const j = e.juste(c); out.push({poste: e.poste, juste: j});
    const f = e.fin(j); if (f) return {etapes: out, ...f};
  }
  return {etapes: out, verdict: 'GO'};
}

export function presentation(c) {
  if (c.ageMois !== undefined) return `Un parent appelle pour ${c.prenom}, son bébé de ${c.ageMois} mois, à cause de l'éclosion de rougeole.`;
  return `${c.prenom}, ${c.age}, appelle pour un vaccin contre la rougeole (${MOTIFS[c.motif] || 'autre raison'}).`;
}
