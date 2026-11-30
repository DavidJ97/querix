// Catalogue des 15 chapitres du jeu Quérix.
// Source des règles : base de connaissances publique du projet « Appels CIUSSS » (github.com/DavidJ97/appels-ciusss,
// CONNAISSANCES.md), elle-même tirée des aide-mémoires d'appel. Aucun numéro interne, aucune donnée réelle :
// les appelants sont fictifs. En cas de doute, la règle du jeu est la même que celle de l'app : « Vérifiez auprès de votre chef d'équipe ».
//
// Chaque chapitre = un jeu différent, pensé pour faire comprendre le BUT du travail d'agent administratif
// sur ce type d'appel (`but`), avec sa mécanique propre (`jeu`).

export const CHAPITRES = [
  {code: 'rg', num: 1, titre: 'Rougeole', groupe: 'Vaccination', jeu: 'Le CLSC aux cinq postes',
    but: "Savoir si la personne a besoin d'un vaccin contre la rougeole, sans jamais faire venir quelqu'un qui est déjà protégé ou qui a des symptômes.",
    mecanique: "Tu reçois un appel, puis tu passes de poste en poste dans le CLSC : chaque arche est une étape du protocole."},
  {code: 'dc', num: 2, titre: 'dcaT grossesse', groupe: 'Vaccination', jeu: 'La ligne du temps de la grossesse',
    but: "Placer le rendez-vous dans la bonne fenêtre de la grossesse (26 à 32 semaines).",
    mecanique: "Tu fais glisser la grossesse sur une ligne du temps et tu choisis la bonne fenêtre."},
  {code: 've', num: 3, titre: 'Vaccination enfants 2 ans +', groupe: 'Vaccination', jeu: "L'atelier du carnet",
    but: "Lire le registre de l'enfant et décider s'il manque un vaccin.",
    mecanique: "Tu compares le carnet et le registre, pièce par pièce."},
  {code: 'va', num: 4, titre: 'Vaccination adultes', groupe: 'Vaccination', jeu: "L'aiguillage",
    but: "Envoyer chaque adulte vers le bon guide : adultes, enfants, rougeole, dcaT ou vaccination de masse.",
    mecanique: "Les appelants arrivent sur un quai ; tu actionnes l'aiguillage vers la bonne voie."},
  {code: 'tc', num: 5, titre: 'Stagiaires et TCT', groupe: 'Vaccination', jeu: 'Les badges du centre de formation',
    but: "Reconnaître la clientèle admise au TCT et réserver le bon service, le bon jour.",
    mecanique: "Tu remets (ou refuses) un badge d'accès à chaque visiteur."},
  {code: 'cm', num: 6, titre: 'Grippe, COVID, VRS', groupe: 'Vaccination', jeu: 'Le village hivernal',
    but: "Orienter vers la vaccination gratuite ou la pharmacie selon les critères déclarés, sans interpréter la situation clinique.",
    mecanique: "Tu guides chaque villageois vers le bon chemin dans la neige."},
  {code: 'vb', num: 7, titre: 'VRS bébés', groupe: 'Vaccination', jeu: 'La balance de la pouponnière',
    but: "Calculer l'âge au 30 septembre et vérifier poids et conditions avant de proposer le nirsévimab.",
    mecanique: "Tu pèses le bébé, tu calcules son âge et tu décides."},
  {code: 'zo', num: 8, titre: 'Zona', groupe: 'Vaccination', jeu: 'Serpents et échelles',
    but: "Savoir qui a droit au Shingrix gratuit et respecter les intervalles entre les doses.",
    mecanique: "Une bonne décision fait monter l'échelle, une erreur fait glisser le serpent."},
  {code: 'pr', num: 9, titre: 'Prélèvements', groupe: 'Dépistage et prélèvements', jeu: 'Le laboratoire des horaires',
    but: "Vérifier les conditions (RAMQ, âge, requête papier) et placer le RDV au bon site, à la bonne heure.",
    mecanique: "Tu ranges les tubes dans les bonnes plages horaires."},
  {code: 'sa', num: 10, titre: 'Strep A', groupe: 'Dépistage et prélèvements', jeu: 'Le couloir des portes',
    but: "Réunir les informations obligatoires (âge, mal de gorge) avant d'ouvrir la porte du dépistage.",
    mecanique: "Une porte ne s'ouvre que si tu as la bonne clé (information)."},
  {code: 'cv', num: 11, titre: 'Dépistage COVID', groupe: 'Dépistage et prélèvements', jeu: "La station d'aiguillage",
    but: "Trier : SST, rendez-vous prioritaire, chef d'équipe ou pharmacie.",
    mecanique: "Tu diriges chaque train vers le bon quai."},
  {code: 'cr', num: 12, titre: 'Cancer colorectal', groupe: 'Dépistage et prélèvements', jeu: 'La rivière du temps',
    but: "Vérifier l'âge et les délais depuis le dernier test (2 ans) ou la dernière coloscopie (5 ans).",
    mecanique: "Tu fais avancer la barque sur la rivière des années."},
  {code: 'vp', num: 13, titre: 'Dépistage VPH', groupe: 'Dépistage et prélèvements', jeu: 'Les mardis',
    but: "Retenir que c'est le mardi seulement, au CLSC Métro, de 25 à 65 ans, de façon inclusive.",
    mecanique: "Tape seulement les bonnes cases du calendrier."},
  {code: 'ch', num: 14, titre: 'Maladies chroniques', groupe: 'Suivi', jeu: 'Le circuit de contrôle',
    but: "Tous les critères doivent passer : un seul échec et pas de RDV.",
    mecanique: "Tu franchis les points de contrôle un par un."},
  {code: 'tp', num: 15, titre: 'Trajectoire pédiatrique', groupe: 'Suivi', jeu: 'Le petit train',
    but: "Choisir le bon lieu, module et durée selon l'âge de l'enfant et son médecin de famille.",
    mecanique: "Tu choisis la bonne gare pour chaque âge."},
];

export const DISPONIBLES = ['rg', 'dc', 've', 'va', 'tc', 'cm', 'vb', 'zo', 'pr', 'sa', 'cv', 'cr', 'vp', 'ch', 'tp'];
