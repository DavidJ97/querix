// Plan unique du CLSC stylisé de Quérix (mètres, repère Three.js : x à droite, z vers l'entrée, y vers le haut).
// La scène Blender (tools/blender/clinic_toon.py) est construite à partir de ce plan exporté en JSON,
// et le jeu s'en sert pour les collisions, les postes et la recherche de chemin.

export const LAYOUT = {
  room: {x0: -8, x1: 8, z0: -4, z1: 7, height: 4.8},
  start: {x: 0, z: 3.9, yaw: Math.PI},
  // Cinq arches le long du mur du fond (z = z0) ; chacune ouvre sur une alcôve avec un bureau.
  arch: {w: 2.2, rect: 2.1, depth: 2.6, frame: 0.32},
  stations: [
    {num: 1, x: -5.6, title: 'Année de naissance', icon: 'cal'},
    {num: 2, x: -2.8, title: "Preuves d'immunité", icon: 'shield'},
    {num: 3, x: 0, title: 'Vaccins hors pays', icon: 'globe'},
    {num: 4, x: 2.8, title: 'Profil Panorama', icon: 'card'},
    {num: 5, x: 5.6, title: 'Symptômes', icon: 'steth'},
  ],
  desk: {w: 1.7, d: 0.75, dz: 1.55},                           // centre du bureau à z0 - dz (dans l'alcôve)
  staffDz: 2.15,
  zoneDz: 1.0,                                                 // zone d'échange devant l'arche (z0 + zoneDz)
  reception: {cx: -7.0, cz: 2.6, r: 1.55, a0: -62, a1: 62},    // comptoir courbe, façade tournée vers +x
  benches: [{x: 5.2, z0: 1.0, n: 5}, {x: 6.9, z0: 1.0, n: 5}], // banquettes tournées vers l'allée (vers -x)
  seatStep: 0.68,
  queue: {xs: [-1.5, 1.5], z0: 0.6, z1: 4.6, step: 1.0},       // poteaux et sangles de la file d'attente
  plants: [[-7.2, -3.2, 0.3], [7.2, -3.2, 1.9], [7.25, 5.9, 4.2], [-7.2, 5.9, 2.4], [3.7, -3.35, 0.9], [-3.7, -3.35, 2.7]],
  downlights: {xs: [-6, -3, 0, 3, 6], zs: [-2.4, 0.6, 3.6, 6.2]},
};

// Postes : un par étape du parcours ; l'échange se fait devant l'arche.
export const ZONES = LAYOUT.stations.map(s => ({num: s.num, label: `Poste ${s.num}`, title: s.title, x: s.x, z: LAYOUT.room.z0 + LAYOUT.zoneDz}));
export const ZONE_RADIUS = 1.0;
export const PLAYER_RADIUS = 0.28;

function buildObstacles(L) {
  const box = [], circ = [];
  const b = (x0, x1, z0, z1, tag) => box.push({x0, x1, z0, z1, tag});
  const z0 = L.room.z0, A = L.arch;
  // mur du fond entre les arches (piliers) ; l'alcôve est fermée par le bureau
  const xs = L.stations.map(s => s.x);
  let left = L.room.x0;
  for (const x of xs) { b(left, x - A.w / 2, z0 - 0.4, z0 + 0.12, 'pilier'); left = x + A.w / 2; }
  b(left, L.room.x1, z0 - 0.4, z0 + 0.12, 'pilier');
  for (const s of L.stations) b(s.x - A.w / 2, s.x + A.w / 2, z0 - A.depth, z0 - L.desk.dz + L.desk.d / 2 + 0.05, `bureau ${s.num}`);
  const r = L.reception; circ.push({x: r.cx, z: r.cz, r: r.r + 0.12, tag: 'accueil'}); b(L.room.x0, r.cx, r.cz - r.r, r.cz + r.r, 'accueil');
  for (const bn of L.benches) b(bn.x - 0.42, bn.x + 0.42, bn.z0 - 0.4, bn.z0 + (bn.n - 1) * L.seatStep + 0.4, 'banquette');
  for (const x of L.queue.xs) b(x - 0.12, x + 0.12, L.queue.z0 - 0.15, L.queue.z1 + 0.15, 'file');
  for (const [x, z] of L.plants) circ.push({x, z, r: 0.45, tag: 'plante'});
  return {box, circ};
}
export const OBSTACLES = buildObstacles(LAYOUT);

export function canStand(x, z, r = PLAYER_RADIUS) {
  const R = LAYOUT.room;
  if (x - r < R.x0 + 0.1 || x + r > R.x1 - 0.1 || z - r < R.z0 - LAYOUT.arch.depth || z + r > R.z1 - 0.1) return false;
  if (z - r < R.z0 + 0.12 && !LAYOUT.stations.some(s => Math.abs(x - s.x) + r < LAYOUT.arch.w / 2)) return false;   // hors des arches : mur
  if (OBSTACLES.box.some(o => x + r > o.x0 && x - r < o.x1 && z + r > o.z0 && z - r < o.z1)) return false;
  return !OBSTACLES.circ.some(c => Math.hypot(x - c.x, z - c.z) < c.r + r);
}

// Pas de 3 cm, axe par axe : on glisse le long des meubles et on ne traverse jamais un obstacle mince.
export function moveWithCollisions(p, dx, dz) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.03));
  let x = p.x, z = p.z;
  for (let i = 0; i < n; i++) {
    if (canStand(x + dx / n, z)) x += dx / n;
    if (canStand(x, z + dz / n)) z += dz / n;
  }
  return {x, z};
}

export function nearestZone(p, count = ZONES.length) {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < Math.min(count, ZONES.length); i++) {
    const d = Math.hypot(p.x - ZONES[i].x, p.z - ZONES[i].z);
    if (d < ZONE_RADIUS && d < bestD) { best = i; bestD = d; }
  }
  return best;
}

// Grille de 0,2 m : chemin le plus court (parcours en largeur), lissé en lignes droites ; carte de distances.
const CELL = 0.2;
const key = q => `${Math.round(q.x / CELL)},${Math.round(q.z / CELL)}`;
function nearestStandable(p) {
  for (let r = 0; r < 25; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    const q = {x: Math.round(p.x / CELL) * CELL + i * CELL, z: Math.round(p.z / CELL) * CELL + j * CELL};
    if (canStand(q.x, q.z)) return q;
  }
  return null;
}
function clearLine(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.04);
  for (let i = 1; i <= n; i++) if (!canStand(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, PLAYER_RADIUS + 0.03)) return false;
  return true;
}
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export function findPath(from, to) {
  const goal = nearestStandable(to);
  if (!goal) return [];
  if (clearLine(from, goal)) return [goal];
  const start = nearestStandable(from);
  if (!start) return [];
  const prev = new Map([[key(start), null]]), queue = [start];
  let found = null;
  for (let h = 0; h < queue.length && !found; h++) {
    const c = queue[h];
    for (const [dx, dz] of STEPS) {
      const n = {x: c.x + dx * CELL, z: c.z + dz * CELL}, k = key(n);
      if (prev.has(k) || !canStand(n.x, n.z) || (dx && dz && (!canStand(c.x + dx * CELL, c.z) || !canStand(c.x, c.z + dz * CELL)))) continue;
      prev.set(k, c); queue.push(n);
      if (k === key(goal)) { found = n; break; }
    }
  }
  if (!found) return [];
  const raw = [];
  for (let c = found; c; c = prev.get(key(c))) raw.unshift(c);
  const path = []; let anchor = from, i = 0;
  while (i < raw.length) {
    let j = raw.length - 1;
    while (j > i && !clearLine(anchor, raw[j])) j--;
    path.push(raw[j]); anchor = raw[j]; i = j + 1;
  }
  return path;
}

export function distanceField(target) {
  const goal = nearestStandable(target), field = new Map();
  if (!goal) return field;
  field.set(key(goal), 0);
  let frontier = [goal];
  while (frontier.length) {
    const next = [];
    for (const c of frontier) {
      const dc = field.get(key(c));
      for (const [dx, dz] of STEPS) {
        const n = {x: c.x + dx * CELL, z: c.z + dz * CELL}, k = key(n), nd = dc + (dx && dz ? CELL * Math.SQRT2 : CELL);
        if (!canStand(n.x, n.z) || (field.has(k) && field.get(k) <= nd)) continue;
        field.set(k, nd); next.push(n);
      }
    }
    frontier = next;
  }
  return field;
}
export const fieldDistance = (field, p) => field.get(key(p)) ?? null;
export const pathLength = (from, path) => path.reduce((s, q, i) => s + Math.hypot(q.x - (i ? path[i - 1].x : from.x), q.z - (i ? path[i - 1].z : from.z)), 0);
