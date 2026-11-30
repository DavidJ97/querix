// Chapitres 2 à 15 : règles et appels simulés (même format que rougeole.mjs).
// Règles reprises de CONNAISSANCES.md (§ 4.2 à 4.15) du projet public « Appels CIUSSS ». Appelants fictifs.
// Format d'une étape : {titre, question(c), choix:[{id,label}], juste(c) → id, fin(id) → {verdict,texte}|null, pourquoi(c)}.

import {rng} from './rougeole.mjs';
const pick = (r, a) => a[Math.floor(r() * a.length)];
const between = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const PRENOMS = ['Amina', 'Lucas', 'Sofia', 'Jean-Marc', 'Mei', 'Karim', 'Chloé', 'Darius', 'Inès', 'Paolo', 'Fatou', 'Noah', 'Léa', 'Omar', 'Rosa', 'Tariq'];
const STOP = t => ({verdict: 'STOP', texte: t}), DONE = t => ({verdict: 'DONE', texte: t}), HOLD = t => ({verdict: 'HOLD', texte: t}), GO = t => ({verdict: 'GO', texte: t});

// ------------------------------------------------------------------ 2 · dcaT grossesse
const dc = {
  rdv: {module: 'Clic Santé · Gestion #2', service: 'Vaccination femmes enceintes', lieux: 'Site de vaccination de masse ou CLSC', consignes: ['Arriver 15 minutes avant', 'Apporter la carte RAMQ ou le PFSI']},
  scenarios: [
    r => ({sujet: 'dcat', semaines: between(r, 26, 32), inscrite: r() < .5}),
    r => ({sujet: 'dcat', semaines: between(r, 14, 25), inscrite: true}),
    r => ({sujet: 'dcat', semaines: between(r, 33, 38), inscrite: true}),
    r => ({sujet: 'dcat', semaines: between(r, 27, 31), deja: true, inscrite: true}),
    r => ({sujet: 'horssujet', semaines: 20}),
    r => ({sujet: 'dcat', semaines: between(r, 26, 32), inscrite: false}),
  ],
  presentation: c => c.sujet === 'horssujet' ? `${c.prenom} appelle pour un renouvellement d'ordonnance de vitamines prénatales.` : `${c.prenom}, enceinte de ${c.semaines} semaines, appelle pour le vaccin dcaT.`,
  etapes: [
    {titre: "Raison de l'appel", question: c => c.sujet === 'horssujet' ? 'Elle demande un renouvellement d’ordonnance.' : 'Elle demande le dcaT pendant sa grossesse.',
      choix: [{id: 'dcat', label: 'dcaT pour une femme enceinte : je continue'}, {id: 'hors', label: 'Hors sujet : CLSC du quartier (code postal) et « Appels Hors-Sujet v2 »'}],
      juste: c => c.sujet === 'dcat' ? 'dcat' : 'hors', fin: id => id === 'hors' ? STOP("Appel hors sujet : orienter vers le CLSC du quartier (recherche par code postal) et l'inscrire dans « Appels Hors-Sujet v2 ».") : null,
      pourquoi: () => 'Ce guide sert seulement au dcaT pendant la grossesse ; le reste va au CLSC du quartier et dans « Appels Hors-Sujet v2 ».'},
    {titre: 'Semaines de grossesse', question: c => c.deja ? `${c.semaines} semaines, et elle a déjà reçu le dcaT pendant cette grossesse.` : `Elle est à ${c.semaines} semaines.`, ligneTemps: true,
      choix: [{id: 'deja', label: 'Déjà vaccinée pendant cette grossesse : aucune autre dose'}, {id: 'avant', label: 'Moins de 26 semaines : RDV à partir de la date des 26 semaines'}, {id: 'fenetre', label: '26 à 32 semaines : rendez-vous'}, {id: 'chef', label: "33 semaines et plus : chef d'équipe"}],
      juste: c => c.deja ? 'deja' : c.semaines < 26 ? 'avant' : c.semaines <= 32 ? 'fenetre' : 'chef',
      fin: id => id === 'deja' ? DONE('Déjà vaccinée pendant cette grossesse : aucune autre dose.') : id === 'chef' ? HOLD("33 semaines et plus : on transfère au chef d'équipe.") : null,
      pourquoi: () => 'Fenêtre du dcaT : 26 à 32 semaines. Avant 26 : RDV daté des 26 semaines. 33 et plus : chef d’équipe. Déjà reçu pendant cette grossesse : aucune autre dose.'},
    {titre: 'Programme « Ma grossesse »', question: c => c.inscrite ? 'Elle est déjà inscrite à « Ma grossesse ».' : 'Elle n’est pas inscrite à « Ma grossesse ».',
      choix: [{id: 'ok', label: 'Inscrite : je continue'}, {id: 'inscrire', label: 'Je recommande l’inscription en ligne (11 langues)'}],
      juste: c => c.inscrite ? 'ok' : 'inscrire', fin: () => null, pourquoi: () => 'On vérifie l’inscription à « Ma grossesse » et on recommande l’inscription en ligne (11 langues) si elle manque.'},
    {titre: 'Rendez-vous', question: () => 'Quel service réserver dans Clic Santé ?',
      choix: [{id: 'enceintes', label: '« Vaccination femmes enceintes », Gestion #2'}, {id: 'rougeole', label: '« Vaccination contre la rougeole 4 ans et plus »'}, {id: 'pharma', label: 'Aucun : l’envoyer en pharmacie'}],
      juste: () => 'enceintes', fin: () => GO('Rendez-vous « Vaccination femmes enceintes » (Gestion #2), au site de masse ou au CLSC.'), pourquoi: () => 'Service « Vaccination femmes enceintes », Gestion #2, site de masse ou CLSC.'},
  ],
};

// ------------------------------------------------------------------ 3 · Vaccination enfants 2 ans et plus
const REG = {complet: 'Tous les vaccins du calendrier sont au registre.', manque: 'Il manque un vaccin au registre.', hors: 'Aucun vaccin au registre ; l’enfant a été vacciné hors Québec.', jamais: 'Aucun vaccin au registre ; jamais vacciné.'};
const ve = {
  rdv: {module: '80036 · Vaccination générale', service: 'Vaccination enfant', lieux: 'PSL Côte-Saint-Luc ou PSL Parc-Extension', consignes: ['Apporter le carnet de vaccination', 'Carte RAMQ de l’enfant']},
  scenarios: [r => ({age: between(r, 2, 12), registre: 'complet'}), r => ({age: between(r, 2, 12), registre: 'manque'}), r => ({age: between(r, 3, 15), registre: 'hors'}), r => ({age: between(r, 2, 10), registre: 'jamais'}), r => ({ageMois: between(r, 8, 20), registre: 'manque'})],
  presentation: c => `Un parent appelle pour ${c.prenom}, ${c.ageMois ? c.ageMois + ' mois' : c.age + ' ans'}, pour mettre ses vaccins à jour.`,
  etapes: [
    {titre: "Âge de l'enfant", question: c => `Profil SI-PMI ouvert : ${c.ageMois ? c.ageMois + ' mois' : c.age + ' ans'}.`,
      choix: [{id: 'ok', label: '2 ans ou plus : je lis le registre'}, {id: 'chef', label: "Moins de 2 ans : chef d'équipe"}],
      juste: c => c.ageMois ? 'chef' : 'ok', fin: id => id === 'chef' ? HOLD("Moins de 2 ans : ce guide ne s'applique pas, on passe au chef d'équipe.") : null, pourquoi: () => 'Ce guide est pour les enfants de 2 ans et plus ; moins de 2 ans → chef d’équipe.'},
    {titre: 'Le carnet et le registre', carnet: true, question: c => REG[c.registre],
      choix: [{id: 'complet', label: 'Registre complet : pas de rendez-vous'}, {id: 'rdv', label: 'Un vaccin manque ou jamais vacciné : rendez-vous'}, {id: 'preuves', label: 'Vacciné hors Québec : les parents apportent les preuves (français ou anglais), sans RDV'}],
      juste: c => c.registre === 'complet' ? 'complet' : c.registre === 'hors' ? 'preuves' : 'rdv',
      fin: id => id === 'complet' ? DONE('Registre complet : pas de rendez-vous.') : id === 'preuves' ? DONE('Les parents apportent les preuves (en français ou en anglais), sans rendez-vous.') : null,
      pourquoi: () => 'Registre complet → pas de RDV. Un vaccin manque ou jamais vacciné → RDV. Vacciné hors Québec sans rien au registre → preuves apportées, sans RDV.'},
    {titre: 'Rendez-vous', question: () => 'Où réserver ?', choix: [{id: 'psl', label: 'Module 80036, PSL Côte-Saint-Luc ou Parc-Extension'}, {id: 'clsc', label: 'ABCDaire au CLSC'}, {id: 'pharma', label: 'Pharmacie'}],
      juste: () => 'psl', fin: () => GO('Rendez-vous module 80036, au PSL Côte-Saint-Luc ou Parc-Extension.'), pourquoi: () => 'Enfants 2 ans et plus : module 80036, PSL Côte-Saint-Luc ou Parc-Extension.'},
  ],
};

// ------------------------------------------------------------------ 4 · Vaccination adultes
const DEM = {calendrier: 'un vaccin du calendrier régulier qu’il a manqué', covid: 'le vaccin contre la COVID-19', enceinte: 'le dcaT, elle est enceinte', rougeole: 'le vaccin contre la rougeole'};
const va = {
  rdv: {module: '80036 · Vaccination générale', service: 'Vaccination générale adulte', lieux: 'PSL Parc-Extension ou PSL Côte-Saint-Luc', consignes: ["Le rendez-vous ne garantit pas une injection : l'infirmière évalue", 'Envoyer la confirmation par courriel et vérifier qu’elle est reçue']},
  scenarios: [r => ({age: between(r, 19, 70), demande: 'calendrier'}), r => ({age: between(r, 12, 17), demande: 'calendrier'}), r => ({age: between(r, 25, 80), demande: 'covid'}), r => ({age: between(r, 22, 40), demande: 'enceinte'}), r => ({age: between(r, 20, 50), demande: 'rougeole'})],
  presentation: c => `${c.prenom}, ${c.age} ans, demande ${DEM[c.demande]}.`,
  etapes: [
    {titre: "L'aiguillage", ville: true, question: c => `${c.age} ans · demande : ${DEM[c.demande]}.`,
      choix: [{id: 'adultes', label: 'Guide Adultes'}, {id: 'enfants', label: 'Guide Enfants (moins de 18 ans)'}, {id: 'masse', label: 'Vaccination de masse (COVID)'}, {id: 'dcat', label: 'Guide dcaT (femme enceinte)'}, {id: 'rougeole', label: 'Guide Rougeole'}],
      juste: c => c.age < 18 ? 'enfants' : {calendrier: 'adultes', covid: 'masse', enceinte: 'dcat', rougeole: 'rougeole'}[c.demande],
      fin: id => id === 'adultes' ? null : STOP({enfants: 'Moins de 18 ans : guide Enfants.', masse: 'COVID : vaccination de masse.', dcat: 'Femme enceinte : guide dcaT.', rougeole: 'Rougeole : guide Rougeole.'}[id]),
      pourquoi: () => 'Le guide Adultes est pour les 18 ans et plus qui ont manqué un vaccin du calendrier régulier (PIQ). Moins de 18 ans → Enfants ; COVID → masse ; enceinte → dcaT ; rougeole → Rougeole.'},
    {titre: 'Rendez-vous', question: () => 'Quel service réserver ? (NAM demandé, SI-PMI ouvert)', choix: [{id: 'gen', label: 'Module 80036, « Vaccination générale adulte »'}, {id: 'masse', label: 'Module 12022, vaccination de masse'}, {id: 'etud', label: '« Étudiants et stagiaires du secteur de la santé »'}],
      juste: () => 'gen', fin: () => null, pourquoi: () => 'Adultes : module 80036, « Vaccination générale adulte », à Parc-Extension ou Côte-Saint-Luc.'},
    {titre: 'Ce qu’on dit', question: () => 'Avant de raccrocher, tu dis :', choix: [{id: 'garantie', label: '« Vous serez vacciné à coup sûr. »'}, {id: 'eval', label: '« Le rendez-vous ne garantit pas une injection, l’infirmière va évaluer. » + confirmation par courriel'}],
      juste: () => 'eval', fin: () => GO('Rendez-vous « Vaccination générale adulte » ; confirmation envoyée par courriel.'), pourquoi: () => 'Le RDV ne garantit pas une injection (évaluation de l’infirmière) ; on envoie la confirmation par courriel et on vérifie qu’elle est reçue.'},
  ],
};

// ------------------------------------------------------------------ 5 · Stagiaires et TCT
const PROF = {stagiaire: 'stagiaire en soins infirmiers', travailleur: 'préposé aux bénéficiaires', benevole: 'bénévole en contact avec les patients', refuge: 'intervenant dans un refuge pour personnes itinérantes', labo: 'technicien de laboratoire de mycobactériologie', contact: 'contact d’un cas de tuberculose, référé par la santé publique', autre: 'employé de bureau qui part en voyage'};
const tc = {
  rdv: {module: '80036 · Vaccination générale', service: 'Vaccination – Étudiants et stagiaires du secteur de la santé', lieux: 'Côte-Saint-Luc le mardi · Parc-Extension le lundi (le mardi si le lundi est férié)', consignes: ['Lecture du TCT 48 h plus tard, RDV pris sur place', 'Apporter ses preuves vaccinales et le formulaire de l’école ou de l’employeur']},
  scenarios: [r => ({profil: pick(r, ['stagiaire', 'travailleur', 'benevole']), site: pick(r, ['csl', 'px']), ferie: false}), r => ({profil: pick(r, ['refuge', 'labo', 'contact']), site: 'px', ferie: r() < .5}), r => ({profil: 'autre', site: 'csl'}), r => ({profil: 'stagiaire', site: 'csl', symptome: 'je tousse depuis 3 semaines et j’ai des sueurs la nuit'})],
  presentation: c => `${c.prenom}, ${PROF[c.profil]}, appelle pour un TCT.`,
  etapes: [
    {titre: 'Badge d’accès', badge: true, question: c => `Profil : ${PROF[c.profil]}.`, choix: [{id: 'admis', label: 'Clientèle admise : badge remis'}, {id: 'adultes', label: 'Non admise : guide Adultes'}],
      juste: c => c.profil === 'autre' ? 'adultes' : 'admis', fin: id => id === 'adultes' ? STOP('Clientèle non admise au TCT : guide Adultes.') : null,
      pourquoi: () => 'Admis : travailleurs de la santé, stagiaires et bénévoles en contact avec les patients, refuges, labos de mycobactériologie, contacts d’un cas ou personnes référées par la santé publique.'},
    {titre: 'Symptômes de tuberculose', question: c => c.symptome ? `« ${c.symptome} »` : 'Aucun symptôme.', choix: [{id: 'ok', label: 'Aucun symptôme : je continue'}, {id: '811', label: 'Symptômes : pas de RDV, 811 option 3'}],
      juste: c => c.symptome ? '811' : 'ok', fin: id => id === '811' ? STOP('Symptômes de tuberculose : pas de rendez-vous, 811 option 3.') : null,
      pourquoi: () => 'Toux de 2 semaines, fièvre, crachats sanglants, sueurs nocturnes, perte d’appétit ou de poids, fatigue → pas de RDV, 811 option 3.'},
    {titre: 'Le bon service', question: () => 'Quel service réserver ?', choix: [{id: 'etud', label: '« Vaccination – Étudiants et stagiaires du secteur de la santé »'}, {id: 'lecture', label: '« Lecture du TCT »'}, {id: 'gen', label: '« Vaccination générale adulte »'}],
      juste: () => 'etud', fin: () => null, pourquoi: () => 'Toujours « Vaccination – Étudiants et stagiaires du secteur de la santé ». Jamais « Lecture du TCT » : la lecture se prend sur place.'},
    {titre: 'Le bon jour', question: c => c.site === 'csl' ? 'Au PSL Côte-Saint-Luc, quel jour ?' : `Au PSL Parc-Extension, quel jour ?${c.ferie ? ' (Le lundi de cette semaine est férié.)' : ''}`,
      choix: [{id: 'lundi', label: 'Lundi'}, {id: 'mardi', label: 'Mardi'}, {id: 'mercredi', label: 'Mercredi'}],
      juste: c => c.site === 'csl' ? 'mardi' : c.ferie ? 'mardi' : 'lundi', fin: () => GO('Rendez-vous réservé ; lecture du TCT 48 h plus tard, prise sur place.'),
      pourquoi: () => 'Côte-Saint-Luc : le mardi. Parc-Extension : le lundi (le mardi si le lundi est férié).'},
  ],
};

// ------------------------------------------------------------------ 6 · Grippe, COVID, VRS
const cm = {
  rdv: {module: '12022 · Vaccination de masse', service: 'Vaccination grippe / COVID-19', lieux: 'PSL', consignes: ['« Un rendez-vous ne garantit pas la vaccination ; l’infirmière validera les critères de gratuité. »']},
  scenarios: [
    r => ({vaccin: 'grippe', critere: '65 ans et plus', admis: true}), r => ({vaccin: 'covid', critere: 'immunodéprimé', admis: true}),
    r => ({vaccin: 'grippe', critere: 'vit avec une personne à risque', admis: true}), r => ({vaccin: 'covid', critere: 'vit avec une personne à risque', admis: false}),
    r => ({vaccin: 'grippe', critere: 'aucun critère, 40 ans en bonne santé', admis: false}), r => ({vaccin: 'grippe', critere: '« je pense avoir une maladie chronique, je ne sais pas »', doute: true}),
    r => ({vaccin: 'vrsbebe'}), r => ({vaccin: pick(r, ['pneumocoque', 'zona'])}),
  ],
  presentation: c => `${c.prenom} appelle pour ${{grippe: 'le vaccin contre la grippe', covid: 'le vaccin contre la COVID', vrsbebe: 'le VRS de son bébé', pneumocoque: 'le vaccin contre le pneumocoque', zona: 'le vaccin contre le zona'}[c.vaccin]}.`,
  etapes: [
    {titre: 'Le bon chemin', village: true, question: c => `Vaccin demandé : ${c.vaccin === 'vrsbebe' ? 'VRS pour son bébé' : c.vaccin}.`,
      choix: [{id: 'campagne', label: 'Grippe ou COVID : je vérifie les critères'}, {id: 'vrsbebe', label: 'VRS bébé : guide VRS bébés'}, {id: 'infirmiere', label: 'Pneumocoque ou zona : à demander à l’infirmière sur place'}],
      juste: c => c.vaccin === 'vrsbebe' ? 'vrsbebe' : ['pneumocoque', 'zona'].includes(c.vaccin) ? 'infirmiere' : 'campagne',
      fin: id => id === 'vrsbebe' ? STOP('VRS bébé : on ouvre le guide VRS bébés.') : id === 'infirmiere' ? DONE('Pneumocoque ou zona : la personne le demande à l’infirmière au PSL.') : null,
      pourquoi: () => 'Grippe et COVID se traitent ici ; VRS bébé → guide dédié ; pneumocoque et zona → à demander à l’infirmière sur place.'},
    {titre: 'Critères déclarés', question: c => `Critère déclaré : ${c.critere}.`,
      choix: [{id: 'rdv', label: 'Admissible : rendez-vous en PSL'}, {id: 'pharmacie', label: 'Hors critères : pharmacie (payant)'}, {id: 'infirmiere', label: 'Doute : infirmière'}],
      juste: c => c.doute ? 'infirmiere' : c.admis ? 'rdv' : 'pharmacie',
      fin: id => id === 'pharmacie' ? STOP('Hors critères : orienter vers une pharmacie (payant).') : id === 'infirmiere' ? HOLD("L'agent n'interprète pas la situation clinique : on transfère à l'infirmière.") : null,
      pourquoi: c => c.critere.includes('vit avec') ? 'Vivre avec une personne à risque (ou être proche aidant) donne droit à la grippe gratuite, mais pas à la COVID.' : 'Critères : 65 ans et plus, CHSLD/RI-SAPA, RPA, maladie chronique du PIQ, immunodéprimé ou dialysé, enceinte, personnel de la santé, région éloignée. Doute → infirmière.'},
    {titre: 'Ce qu’on dit', question: () => 'Tu termines en disant :', choix: [{id: 'garantie', label: '« C’est confirmé, vous aurez votre vaccin gratuit. »'}, {id: 'phrase', label: '« Un rendez-vous ne garantit pas la vaccination ; l’infirmière validera les critères de gratuité. »'}],
      juste: () => 'phrase', fin: () => GO('Rendez-vous en PSL, module 12022 (vaccination de masse).'), pourquoi: () => 'Phrase obligatoire : un rendez-vous ne garantit pas la vaccination.'},
  ],
};

// ------------------------------------------------------------------ 7 · VRS bébés (âge au 30 septembre 2026)
const COND = ['dysplasie bronchopulmonaire', 'cardiopathie', 'trisomie 21', 'fibrose kystique'];
const vb = {
  rdv: {module: 'Clic Santé · Gestion #2', service: 'VRS bébés (nirsévimab)', lieux: 'PSL (aucune restriction de territoire) ou CLSC (territoire du Centre-Ouest)', consignes: ['Commentaires obligatoires dans le rendez-vous']},
  scenarios: [r => ({mois: between(r, 1, 5), poids: 5 + r() * 3}), r => ({mois: between(r, 6, 7), premature: true, poids: 6.5}), r => ({mois: between(r, 6, 7), poids: 7.2}),
    r => ({mois: between(r, 9, 18), poids: 9, condition: pick(r, COND)}), r => ({mois: between(r, 9, 18), poids: 9.5, premature: true}), r => ({mois: between(r, 2, 10), poids: 6, deja: true})],
  presentation: c => `Un parent appelle pour ${c.prenom}, qui aura ${c.mois} mois au 30 septembre 2026 et pèse ${c.poids.toFixed(1).replace('.', ',')} kg.`,
  etapes: [
    {titre: 'Dose déjà reçue ?', question: c => c.deja ? 'SI-PMI : une dose de nirsévimab est inscrite pour la saison.' : 'SI-PMI : aucune dose pour la saison.', choix: [{id: 'deja', label: 'Dose reçue : aucune autre'}, {id: 'ok', label: 'Aucune dose : je continue'}],
      juste: c => c.deja ? 'deja' : 'ok', fin: id => id === 'deja' ? DONE('Dose déjà reçue : aucune autre dose.') : null, pourquoi: () => 'On vérifie dans SI-PMI qu’aucune dose n’a été reçue (pour la saison, ni entre le 1er avril et le 18 mai 2026).'},
    {titre: 'Âge au 30 septembre', balance: true, question: c => `${c.mois} mois au 30 septembre 2026${c.premature ? ', né prématuré' : ''}${c.condition ? `, ${c.condition}` : ''}.`,
      choix: [{id: 'rdv', label: 'Admissible : rendez-vous'}, {id: 'non', label: 'Pas admissible'}],
      juste: c => c.mois < 6 ? 'rdv' : c.mois <= 8 ? (c.premature ? 'rdv' : 'non') : (c.poids >= 5 && c.condition ? 'rdv' : 'non'),
      fin: id => id === 'non' ? STOP('Pas admissible au nirsévimab selon le logigramme.') : GO('Rendez-vous VRS bébés, commentaires obligatoires.'),
      pourquoi: c => c.mois < 6 ? 'Moins de 6 mois au 30 septembre : RDV.' : c.mois <= 8 ? '6 à 8 mois : RDV seulement si prématuré, communauté éloignée ou condition de vulnérabilité.' : '8 à 19 mois : RDV seulement si 5 kg ou plus avec une condition (dysplasie, cardiopathie, trisomie 21…) ; la prématurité seule ne suffit pas.'},
  ],
};

// ------------------------------------------------------------------ 8 · Zona (Shingrix)
const zo = {
  rdv: {module: '12022', service: 'Vaccin contre Zona', lieux: 'Carré Décarie ou Parc-Extension', consignes: ['Gestion 2, sans NAM', 'Jamais sans rendez-vous', 'Ne pas prendre les plages à cadenas rouge']},
  scenarios: [r => ({age: between(r, 71, 88)}), r => ({age: between(r, 30, 65), immuno: true}), r => ({age: between(r, 50, 70)}), r => ({age: between(r, 72, 85), dose1: 6}), r => ({age: between(r, 72, 85), dose1: 11}), r => ({age: between(r, 40, 60), immuno: true, dose1: 3}), r => ({age: between(r, 72, 85), zona: 8})],
  presentation: c => `${c.prenom}, ${c.age} ans${c.immuno ? ', immunodéprimé(e)' : ''}, appelle pour le vaccin contre le zona.`,
  etapes: [
    {titre: 'Gratuit ou payant ?', echelle: true, question: c => `${c.age} ans${c.immuno ? ', se dit immunodéprimé(e)' : ''}.`,
      choix: [{id: 'gratuit', label: 'Gratuit : 71 ans et plus, ou 18 ans et plus immunodéprimé'}, {id: 'payant', label: '50 à 70 ans non immunodéprimé : recommandé mais payant, en pharmacie'}],
      juste: c => c.age >= 71 || (c.immuno && c.age >= 18) ? 'gratuit' : 'payant', fin: id => id === 'payant' ? STOP('Recommandé mais payant : en pharmacie.') : null,
      pourquoi: () => 'Gratuit : 71 ans et plus, ou 18 ans et plus immunodéprimé. 50 à 70 ans non immunodéprimé : payant, en pharmacie. On ne questionne pas sur la santé.'},
    {titre: 'Intervalle', echelle: true, question: c => c.dose1 ? `1re dose de Shingrix reçue il y a ${c.dose1} mois.` : c.zona ? `Zona il y a ${c.zona} mois.` : 'Aucune dose antérieure.',
      choix: [{id: 'ok', label: 'Intervalle respecté (ou 1re dose) : rendez-vous'}, {id: 'tot', label: 'Trop tôt : je donne la date de rappel'}],
      juste: c => c.dose1 ? (c.dose1 >= (c.immuno ? 2 : 10) ? 'ok' : 'tot') : c.zona ? (c.zona >= 12 ? 'ok' : 'tot') : 'ok',
      fin: id => id === 'tot' ? HOLD('Trop tôt : on donne la date à laquelle rappeler.') : GO('Rendez-vous « Vaccin contre Zona », module 12022.'),
      pourquoi: () => '2e dose : 10 mois après la 1re (2 mois si immunodéprimé). Après le Zostavax ou un zona : 12 mois.'},
  ],
};

// ------------------------------------------------------------------ 9 · Prélèvements
const RAISON = {rdv: 'un rendez-vous de prise de sang', resultats: 'ses résultats', clinique: 'une question sur son traitement', stat: 'une prise de sang STAT demandée par son médecin', genetique: 'un test génétique'};
const pr = {
  rdv: {module: '8088 (ou 8137)', service: 'Prélèvements (un seul RDV pour tous les tests)', lieux: 'Aucune restriction de territoire', consignes: ['À jeun, cortisol ou glycémie de grossesse : avant 9 h', 'Plus de 15 minutes de retard = nouveau rendez-vous', 'Requête papier obligatoire']},
  scenarios: [r => ({raison: pick(r, ['resultats', 'clinique', 'stat', 'genetique'])}), r => ({raison: 'rdv', age: between(r, 20, 70), aJeun: true}), r => ({raison: 'rdv', age: between(r, 20, 70), aJeun: false}), r => ({raison: 'rdv', age: between(r, 5, 13)}), r => ({raison: 'rdv', age: 45, sansRamq: true}), r => ({raison: 'rdv', age: 50, sansRequete: true})],
  presentation: c => `${c.prenom}${c.age ? `, ${c.age} ans,` : ''} appelle pour ${RAISON[c.raison]}.`,
  etapes: [
    {titre: "Raison de l'appel", question: c => `Demande : ${RAISON[c.raison]}.`,
      choix: [{id: 'rdv', label: 'Rendez-vous : je vérifie les conditions'}, {id: 'resultats', label: 'Résultats : voir le médecin ou le prescripteur'}, {id: 'clinique', label: 'Question clinique : infirmière ou médecin'}, {id: 'stat', label: "STAT ou urgent : chef d'équipe"}, {id: 'genetique', label: 'Test génétique : non offert'}],
      juste: c => c.raison, fin: id => id === 'rdv' ? null : id === 'stat' ? HOLD("STAT : transférer au chef d'équipe (RDV dans les 24 à 72 h).") : STOP({resultats: "Nous n'avons pas accès aux résultats : voir le médecin ou le prescripteur.", clinique: 'Question clinique : infirmière ou médecin.', genetique: 'Test génétique : non offert.'}[id]),
      pourquoi: () => 'Résultats → médecin ; question clinique → infirmière ou médecin ; STAT → chef d’équipe ; test génétique → non offert.'},
    {titre: 'Conditions', question: c => c.age <= 13 ? `${c.age} ans.` : c.sansRamq ? 'Pas de carte RAMQ ni de PFSI.' : c.sansRequete ? 'Il a seulement une requête envoyée par courriel.' : 'Carte RAMQ, requête papier du Québec signée, se déplace sans problème.',
      choix: [{id: 'ok', label: 'Toutes les conditions sont respectées'}, {id: 'enfant', label: '13 ans et moins : centres pédiatriques (Sainte-Justine, Hôpital de Montréal pour enfants…)'}, {id: 'ramq', label: 'Sans RAMQ ni PFSI : hôpital ou clinique privée'}, {id: 'requete', label: 'Pas de requête papier : pas de RDV'}],
      juste: c => c.age <= 13 ? 'enfant' : c.sansRamq ? 'ramq' : c.sansRequete ? 'requete' : 'ok', fin: id => id === 'ok' ? null : STOP({enfant: '13 ans et moins : centres de prélèvement pédiatriques.', ramq: 'Sans RAMQ ni PFSI : hôpital ou clinique privée.', requete: 'Requête papier émise au Québec obligatoire.'}[id]),
      pourquoi: () => 'Conditions : RAMQ ou PFSI, 14 ans et plus, ambulatoire, requête papier du Québec signée par le prescripteur.'},
    {titre: 'La bonne heure', horaire: true, question: c => c.aJeun ? 'Le test est à jeun.' : 'Aucun test à jeun.', choix: [{id: '8h', label: '8 h 00'}, {id: '10h', label: '10 h 30'}, {id: '14h', label: '14 h 00'}],
      juste: c => c.aJeun ? '8h' : 'any', fin: () => GO('Rendez-vous de prélèvement, un seul pour tous les tests.'), pourquoi: () => 'À jeun, cortisol ou glycémie de grossesse : avant 9 h.'},
  ],
};

// ------------------------------------------------------------------ 10 · Strep A
const sa = {
  rdv: {module: '10174 DLM', service: 'Dépistage streptocoque A', lieux: 'Centre de dépistage de Parc-Extension, 7085 Hutchison (entrée par l’avenue du Parc)', consignes: ['Du lundi au samedi, 8 h 30 à 16 h 30', 'Moins de 14 ans : accompagné d’un parent ou tuteur']},
  scenarios: [r => ({age: between(r, 4, 13), gorge: true}), r => ({age: between(r, 18, 60), gorge: true}), r => ({age: between(r, 1, 2), gorge: true}), r => ({age: between(r, 5, 40), gorge: false})],
  presentation: c => `${c.age < 14 ? `Un parent appelle pour ${c.prenom}, ${c.age} ans,` : `${c.prenom}, ${c.age} ans, appelle`} pour un test de streptocoque.`,
  etapes: [
    {titre: 'Clé 1 : l’âge', portes: true, question: c => `Panorama : ${c.age} ans.`, choix: [{id: 'ok', label: '3 ans ou plus : la porte s’ouvre'}, {id: 'non', label: 'Moins de 3 ans : pas admissible'}],
      juste: c => c.age >= 3 ? 'ok' : 'non', fin: id => id === 'non' ? STOP('Moins de 3 ans : pas admissible au dépistage.') : null, pourquoi: () => 'Moins de 3 ans : pas admissible.'},
    {titre: 'Clé 2 : le mal de gorge', portes: true, question: c => c.gorge ? 'Mal de gorge, douleur en avalant.' : 'Fièvre et nausées, mais pas de mal de gorge.', choix: [{id: 'ok', label: 'Mal de gorge présent : la porte s’ouvre'}, {id: 'non', label: 'Pas de mal de gorge : pas de RDV'}],
      juste: c => c.gorge ? 'ok' : 'non', fin: id => id === 'non' ? STOP('Le mal de gorge est obligatoire : pas de rendez-vous.') : null, pourquoi: () => 'Le mal de gorge est obligatoire ; les autres symptômes seuls ne suffisent pas.'},
    {titre: 'Le bon centre', portes: true, question: () => 'Où réserver ?', choix: [{id: 'px', label: 'Centre de dépistage de Parc-Extension, 7085 Hutchison'}, {id: 'clsc', label: 'Le CLSC du quartier'}, {id: 'csl', label: 'PSL Côte-Saint-Luc'}],
      juste: () => 'px', fin: () => null, pourquoi: () => 'Un seul centre : Parc-Extension, 7085 Hutchison (entrée par l’avenue du Parc, derrière le CLSC).'},
    {titre: 'Consigne', portes: true, question: c => c.age < 14 ? `${c.prenom} a ${c.age} ans.` : `${c.prenom} a ${c.age} ans.`, choix: [{id: 'parent', label: 'Accompagné d’un parent ou tuteur'}, {id: 'seul', label: 'Peut venir seul'}],
      juste: c => c.age < 14 ? 'parent' : 'seul', fin: () => GO('Rendez-vous « Dépistage streptocoque A », module 10174 DLM.'), pourquoi: () => 'Moins de 14 ans : accompagné d’un parent ou tuteur.'},
  ],
};

// ------------------------------------------------------------------ 11 · Dépistage COVID
const PRO = {employe: 'employé du CIUSSS Centre-Ouest', autre: 'infirmière d’un autre établissement', hgj: 'patient qui a une procédure à l’HGJ', prioritaire: 'personne d’une clientèle prioritaire du MSSS', non: 'personne qui veut un test avant un voyage'};
const cv = {
  rdv: {module: '10174', service: 'Dépistage COVID – Clientèles prioritaires', lieux: 'Centre de Parc-Extension, tous les jours 8 h 30 – 16 h 30', consignes: ['Jamais à Légaré ni à l’HGJ', 'Résultat par courriel ou par téléphone', 'Métro Parc, autobus 80 et 93']},
  scenarios: [r => ({profil: 'employe'}), r => ({profil: 'autre'}), r => ({profil: 'hgj'}), r => ({profil: 'prioritaire'}), r => ({profil: 'non'})],
  presentation: c => `${c.prenom}, ${PRO[c.profil]}, appelle pour un test COVID.`,
  etapes: [
    {titre: "La station d'aiguillage", train: true, question: c => `Profil : ${PRO[c.profil]}.`,
      choix: [{id: 'sst', label: 'Santé et Sécurité du Travail (SST)'}, {id: 'rdv', label: 'Rendez-vous de dépistage'}, {id: 'chef', label: "Chef d'équipe"}, {id: 'pharmacie', label: 'Test rapide en pharmacie'}],
      juste: c => ({employe: 'sst', autre: 'rdv', hgj: 'chef', prioritaire: 'rdv', non: 'pharmacie'})[c.profil],
      fin: id => id === 'rdv' ? null : id === 'chef' ? HOLD("Procédure à l'HGJ : pas de RDV, transférer au chef d'équipe.") : STOP({sst: 'Employé du CIUSSS : Santé et Sécurité du Travail.', pharmacie: 'Pas une clientèle prioritaire : test rapide en pharmacie.'}[id]),
      pourquoi: () => 'Employé du CIUSSS → SST ; travailleur de la santé d’un autre établissement → RDV ; procédure à l’HGJ → chef d’équipe ; clientèles prioritaires → RDV ; sinon → pharmacie.'},
    {titre: 'Le bon quai', train: true, question: () => 'Où réserver ?', choix: [{id: 'px', label: 'Centre de Parc-Extension'}, {id: 'legare', label: 'Légaré'}, {id: 'hgj', label: 'HGJ'}],
      juste: () => 'px', fin: () => GO('Rendez-vous « Dépistage COVID – Clientèles prioritaires », module 10174.'), pourquoi: () => 'Seulement au centre de Parc-Extension. Jamais à Légaré ni à l’HGJ.'},
  ],
};

// ------------------------------------------------------------------ 12 · Cancer colorectal
const cr = {
  rdv: {module: '10174', service: 'Dépistage du cancer colorectal', lieux: 'Côte-Saint-Luc ou Parc-Extension', consignes: ['Du lundi au samedi, 10 h à 17 h']},
  scenarios: [r => ({age: between(r, 50, 74)}), r => ({age: between(r, 40, 49), famille: true}), r => ({age: between(r, 30, 49)}), r => ({age: between(r, 76, 85)}), r => ({age: between(r, 52, 70), fit: 1}), r => ({age: between(r, 52, 70), colo: 3}), r => ({age: between(r, 52, 70), fit: 3})],
  presentation: c => `${c.prenom}, ${c.age} ans, appelle pour le dépistage du cancer colorectal.`,
  etapes: [
    {titre: "L'âge", riviere: true, question: c => `${c.age} ans${c.famille ? ', cancer colorectal dans la famille' : ''}.`, choix: [{id: 'ok', label: 'Admissible : je continue'}, {id: 'non', label: 'Pas admissible'}],
      juste: c => (c.age >= 50 && c.age <= 74) || (c.age <= 49 && c.famille) ? 'ok' : 'non', fin: id => id === 'non' ? STOP('Pas admissible : 50 à 74 ans, ou 49 ans et moins avec un cancer colorectal dans la famille.') : null,
      pourquoi: () => 'Admissible : 50 à 74 ans, ou 49 ans et moins avec un cancer colorectal dans la famille.'},
    {titre: 'Les délais', riviere: true, question: c => c.fit ? `Dernier RSOSi (FIT) il y a ${c.fit} an${c.fit > 1 ? 's' : ''}.` : c.colo ? `Dernière coloscopie il y a ${c.colo} ans.` : 'Aucun test antérieur.', choix: [{id: 'ok', label: 'Délai respecté : rendez-vous'}, {id: 'non', label: 'Trop récent : pas admissible'}],
      juste: c => (c.fit && c.fit < 2) || (c.colo && c.colo < 5) ? 'non' : 'ok', fin: id => id === 'non' ? STOP('Test trop récent : pas admissible pour le moment.') : GO('Rendez-vous « Dépistage du cancer colorectal », module 10174.'),
      pourquoi: () => 'Pas admissible si le dernier RSOSi date de moins de 2 ans, ou la dernière coloscopie de moins de 5 ans.'},
  ],
};

// ------------------------------------------------------------------ 13 · Dépistage VPH
const vp = {
  rdv: {module: '10174', service: 'Dépistage VPH', lieux: 'CLSC Métro, 3e étage, le mardi seulement', consignes: ['Sans RDV possible, mais on insiste sur le RDV', 'Rester inclusif : toute personne qui a un col de l’utérus']},
  scenarios: [r => ({age: between(r, 25, 65), col: true}), r => ({age: between(r, 18, 24), col: true}), r => ({age: between(r, 66, 75), col: true}), r => ({age: between(r, 25, 65), col: true, homme: true}), r => ({age: between(r, 30, 60), col: true, incendie: true})],
  presentation: c => `${c.prenom}, ${c.age} ans${c.homme ? ', homme trans qui a un col de l’utérus' : ''}, appelle pour un dépistage VPH.`,
  etapes: [
    {titre: 'Admissible ?', question: c => `${c.age} ans${c.homme ? ', homme trans, a un col de l’utérus' : ''}.`, choix: [{id: 'ok', label: 'Admissible'}, {id: 'non', label: 'Pas admissible'}],
      juste: c => c.age >= 25 && c.age <= 65 && c.col ? 'ok' : 'non', fin: id => id === 'non' ? STOP('Dépistage VPH : de 25 à 65 ans seulement.') : null, pourquoi: () => '25 à 65 ans, et toute personne qui a un col de l’utérus, peu importe l’identité de genre.'},
    {titre: 'Le mardi', calendrier: true, question: c => c.incendie ? 'Note du jour : CLSC Métro fermé (incendie).' : 'Quand et où ?', choix: [{id: 'mardi', label: 'Mardi, CLSC Métro (3e étage)'}, {id: 'lundi', label: 'Lundi, CLSC Métro'}, {id: 'csl', label: 'PSL Côte-Saint-Luc, rez-de-chaussée'}],
      juste: c => c.incendie ? 'csl' : 'mardi', fin: () => GO('Rendez-vous « Dépistage VPH », module 10174.'), pourquoi: c => c.incendie ? 'CLSC Métro fermé (incendie) : service relocalisé au PSL Côte-Saint-Luc, rez-de-chaussée.' : 'Le mardi seulement, au CLSC Métro, 3e étage.'},
  ],
};

// ------------------------------------------------------------------ 14 · Maladies chroniques
const QUART = {csl: 'Côte-Saint-Luc', ndg: 'NDG', mo: 'Montréal-Ouest', cdn: 'Côte-des-Neiges', metro: 'Métro', px: 'Parc-Extension'};
const ch = {
  rdv: {module: '10174 DLM', service: 'Dépistage diabète type 2 et évaluation cardiovasculaire', lieux: 'Selon l’adresse : PSL Côte-Saint-Luc ou PSL Parc-Extension', consignes: ['RDV d’une heure avec une infirmière', 'Pas besoin d’être à jeun', 'Le GMF va dans les commentaires']},
  scenarios: [r => ({gmf: pick(r, ['Novomed', 'Cité Médicale', 'Queen Elizabeth']), age: between(r, 25, 70), quartier: pick(r, Object.keys(QUART))}), r => ({gmf: 'un autre GMF', age: 50, quartier: 'csl'}),
    r => ({gmf: 'Novomed', age: between(r, 76, 85), quartier: 'ndg'}), r => ({gmf: 'Cité Médicale', age: 55, quartier: 'cdn', diagnostic: 'hypertension'}), r => ({gmf: 'Queen Elizabeth', age: 34, quartier: 'px', enceinte: true}), r => ({gmf: 'Novomed', age: 60, quartier: 'metro', medicament: true})],
  presentation: c => `${c.prenom}, ${c.age} ans, patient(e) du GMF ${c.gmf}, habite ${QUART[c.quartier]}.`,
  etapes: [
    {titre: 'Contrôle 1 : le GMF', controle: true, question: c => `GMF : ${c.gmf}.`, choix: [{id: 'ok', label: 'Novomed, Cité Médicale ou Queen Elizabeth : je continue'}, {id: 'coord', label: 'Autre GMF : vérifier avec la coordination'}],
      juste: c => c.gmf === 'un autre GMF' ? 'coord' : 'ok', fin: id => id === 'coord' ? HOLD('Autre GMF : vérifier avec la coordination.') : null, pourquoi: () => 'Offert aux patients des GMF Novomed, Cité Médicale et Queen Elizabeth.'},
    {titre: 'Contrôle 2 : tous les critères', controle: true, question: c => `${c.age} ans · ${c.diagnostic ? `diagnostic d’${c.diagnostic}` : 'aucun diagnostic'} · ${c.medicament ? 'prend un médicament contre le cholestérol' : 'aucun médicament'} · ${c.enceinte ? 'enceinte' : 'pas enceinte'}.`,
      choix: [{id: 'ok', label: 'Tous les critères passent'}, {id: 'non', label: 'Un critère échoue : pas de RDV'}],
      juste: c => c.age >= 18 && c.age <= 75 && !c.diagnostic && !c.medicament && !c.enceinte ? 'ok' : 'non', fin: id => id === 'non' ? STOP('Un critère n’est pas respecté : pas de rendez-vous.') : null,
      pourquoi: () => 'Tous les critères : 18 à 75 ans ; aucun diagnostic (prédiabète, diabète, cholestérol, cardiovasculaire, hypertension, insuffisance rénale sévère) ; aucun médicament ; pas enceinte ni accouchée depuis moins de 6 semaines.'},
    {titre: 'Contrôle 3 : le lieu', controle: true, question: c => `Adresse : ${QUART[c.quartier]}.`, choix: [{id: 'csl', label: 'PSL Côte-Saint-Luc'}, {id: 'px', label: 'PSL Parc-Extension'}],
      juste: c => ['csl', 'ndg', 'mo'].includes(c.quartier) ? 'csl' : 'px', fin: () => GO('Rendez-vous « Dépistage diabète type 2 et évaluation cardiovasculaire », priorité au jour même ou au lendemain.'),
      pourquoi: () => 'CSL, NDG, Montréal-Ouest → PSL Côte-Saint-Luc ; CDN, Métro, Parc-Extension → PSL Parc-Extension.'},
  ],
};

// ------------------------------------------------------------------ 15 · Trajectoire pédiatrique
const TP = [
  {sit: 'a 2 mois', gare: 'clsc2'}, {sit: 'a 4 mois, a déjà eu l’ABCDaire 2 mois et a un médecin de famille', gare: 'psl'}, {sit: 'a 4 mois et n’a pas de médecin de famille', gare: 'clsc'},
  {sit: 'a 12 mois et a un médecin de famille', gare: 'psl'}, {sit: 'a 6 mois et n’a pas de médecin de famille', gare: 'clsc'}, {sit: 'a 6 mois et a un médecin de famille', gare: 'chef'},
  {sit: 'a 20 mois', gare: 'clsc18'}, {sit: 'a 9 mois et part en voyage (rougeole)', gare: 'psl'}, {sit: 'a 3 mois et ses parents ont acheté le Bexsero en pharmacie', gare: 'psl'},
];
const tp = {
  rdv: {module: 'Selon la gare', service: 'Pour changer un RDV existant : garder le même module et le même service', lieux: 'CLSC (ABCDaire) ou PSL', consignes: ['Validation du médecin de famille obligatoire']},
  scenarios: TP.map(t => () => ({...t})),
  presentation: c => `Un parent appelle : son enfant, ${c.prenom}, ${c.sit}.`,
  etapes: [
    {titre: 'La bonne gare', train: true, question: c => `${c.prenom} ${c.sit}.`,
      choix: [{id: 'clsc2', label: 'CLSC · 5031 ABCDaire 2 mois · 1 h'}, {id: 'clsc', label: 'CLSC · 5031 ABCDaire · 1 h'}, {id: 'psl', label: 'PSL · 80036 · 20 min'}, {id: 'clsc18', label: 'CLSC · 5031 ABCDaire 18 mois + · 1 h'}, {id: 'chef', label: "Non précisé : chef d'équipe"}],
      juste: c => c.gare, fin: id => id === 'chef' ? HOLD("Situation non précisée sur la feuille : chef d'équipe.") : GO('Rendez-vous réservé au bon endroit, pour la bonne durée.'),
      pourquoi: () => '2 mois : CLSC ABCDaire (1 h). 4/12 mois avec médecin : PSL 80036 (20 min) ; sans médecin : CLSC ABCDaire. 6 mois sans médecin : CLSC ; avec médecin : chef d’équipe. 18 mois et plus : CLSC ABCDaire 18 mois +. Vaccin acheté en pharmacie, rougeole 6-11 mois, rattrapage : PSL 80036.'},
  ],
};

export const CH = {dc, ve, va, tc, cm, vb, zo, pr, sa, cv, cr, vp, ch, tp};

export function serieDe(code, seed, n = 5) {
  const k = CH[code], r = rng(seed), ordre = k.scenarios.map((_, i) => i).sort(() => r() - .5);
  const out = [];
  for (let i = 0; out.length < n; i++) out.push({prenom: pick(r, PRENOMS), ...k.scenarios[ordre[i % ordre.length]](r)});
  return out;
}

// Accepte « any » : n'importe quel choix est juste (ex. heure sans test à jeun).
export const estJuste = (etape, c, id) => { const j = etape.juste(c); return j === 'any' || j === id; };

export function corrigeDe(code, c) {
  const out = [];
  for (const e of CH[code].etapes) {
    const j = e.juste(c), id = j === 'any' ? e.choix[0].id : j; out.push(id);
    const f = e.fin(id); if (f) return {etapes: out, ...f};
  }
  return {etapes: out, verdict: 'GO'};
}
