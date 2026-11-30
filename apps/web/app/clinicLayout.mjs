// Plan unique de la clinique Quérix (mètres, repère Three.js : x à droite, z vers l'entrée, y vers le haut).
// La scène Blender (tools/blender/clinic_full.py) est construite à partir de ce plan exporté en JSON,
// et le jeu s'en sert pour les collisions, les zones de réponse et la recherche de chemin.

export const LAYOUT = {
  room: {x0: -7, x1: 7, z0: -5, z1: 5, height: 3.2},
  start: {x: 0, z: 4.1, yaw: Math.PI},
  window: {z0: -2.6, z1: 1.4, y0: 0.9, y1: 2.6},              // dans le mur de gauche (x = x0)
  booths: [                                                    // le long du mur du fond (z = z0)
    {num: 3, x: -5.1}, {num: 4, x: -1.7}, {num: 7, x: 1.7}, {num: 8, x: 5.1},
  ],
  partitions: [-6.8, -3.4, 0, 3.4, 6.8],                       // cloisons-rideaux (x), de z0 à z0 + 1.75
  desk: {w: 1.9, d: 0.8, dz: 1.05},                           // centre du bureau à z0 + dz
  staffChairDz: 0.4,
  zoneDz: 2.3,                                                 // zone de réponse devant le bureau
  reception: {x0: -6.7, x1: -5.0, z0: 2.2, z1: 3.9},           // comptoir d'accueil (façade côté +x)
  chairRows: [{x0: 2.2, z: 1.5, n: 7}, {x0: 2.2, z: 2.9, n: 7}],// chaises d'attente tournées vers les postes
  chairStep: 0.62,
  stanchions: [[-6.2, -0.7], [-4.2, -0.7], [-2.2, -0.7], [-2.2, 0.9]],
  plants: [[-6.4, 4.4, 0.5], [6.4, 4.4, 2.0], [6.4, -0.6, 4.0]],
  wetSign: [0.9, 1.5],
  ceilingLights: {xs: [-4.8, -1.6, 1.6, 4.8], zs: [-3.3, -0.3, 2.7]},
};

// Zones de réponse : une par option du moteur décisionnel (oui → poste 3, non → poste 7, etc.).
const booth = n => LAYOUT.booths.find(b => b.num === n);
export const ZONES = [3, 7, 4, 8].map(n => ({num: n, label: `Poste ${n}`, x: booth(n).x, z: LAYOUT.room.z0 + LAYOUT.zoneDz}));
export const ZONE_RADIUS = 1.0;
export const PLAYER_RADIUS = 0.26;

function buildObstacles(L) {
  const out = [], box = (x0, x1, z0, z1, tag) => out.push({x0, x1, z0, z1, tag});
  const z0 = L.room.z0;
  for (const b of L.booths) {
    const dz = z0 + L.desk.dz;
    box(b.x - L.desk.w / 2 - 0.02, b.x + L.desk.w / 2 + 0.02, dz - L.desk.d / 2 - 0.02, dz + L.desk.d / 2 + 0.02, `bureau ${b.num}`);
    box(b.x - 0.3, b.x + 0.4, z0, z0 + L.staffChairDz + 0.35, `chaise ${b.num}`);
  }
  for (const x of L.partitions) box(x - 0.06, x + 0.06, z0, z0 + 1.77, 'cloison');
  const r = L.reception; box(r.x0, r.x1, r.z0, r.z1, 'accueil');
  for (const row of L.chairRows) box(row.x0 - 0.3, row.x0 + (row.n - 1) * L.chairStep + 0.3, row.z - 0.3, row.z + 0.35, 'chaises');
  for (let i = 0; i < L.stanchions.length - 1; i++) {
    const [ax, az] = L.stanchions[i], [bx, bz] = L.stanchions[i + 1];
    box(Math.min(ax, bx) - 0.12, Math.max(ax, bx) + 0.12, Math.min(az, bz) - 0.12, Math.max(az, bz) + 0.12, 'guide-file');
  }
  for (const [x, z] of L.plants) box(x - 0.35, x + 0.35, z - 0.35, z + 0.35, 'plante');
  box(L.wetSign[0] - 0.2, L.wetSign[0] + 0.2, L.wetSign[1] - 0.2, L.wetSign[1] + 0.2, 'panneau');
  return out;
}
export const OBSTACLES = buildObstacles(LAYOUT);

export function canStand(x, z, r = PLAYER_RADIUS) {
  const R = LAYOUT.room;
  if (x - r < R.x0 + 0.1 || x + r > R.x1 - 0.1 || z - r < R.z0 + 0.1 || z + r > R.z1 - 0.1) return false;
  return !OBSTACLES.some(o => x + r > o.x0 && x - r < o.x1 && z + r > o.z0 && z - r < o.z1);
}

// Déplacement par petits pas (3 cm) et axe par axe : on avance jusqu'au contact puis on glisse
// le long du meuble au lieu de s'arrêter net, et on ne traverse jamais un obstacle mince.
export function moveWithCollisions(p, dx, dz) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.03));
  let x = p.x, z = p.z;
  for (let i = 0; i < n; i++) {
    if (canStand(x + dx / n, z)) x += dx / n;
    if (canStand(x, z + dz / n)) z += dz / n;
  }
  return {x, z};
}

export function nearestZone(p, count) {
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
  // marge de 3 cm : les raccourcis ne frôlent jamais un coin de meuble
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
      if (prev.has(k) || !canStand(n.x, n.z) || (dx && dz && (!canStand(c.x + dx * CELL, c.z) || !canStand(c.x, c.z + dz * CELL)))) continue; // pas de coin coupé
      prev.set(k, c); queue.push(n);
      if (k === key(goal)) { found = n; break; }
    }
  }
  if (!found) return [];
  const raw = [];
  for (let q = found; q; q = prev.get(key(q))) raw.unshift(q);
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
        if ((field.get(k) ?? Infinity) <= nd + 1e-6 || !canStand(n.x, n.z)) continue;
        field.set(k, nd); next.push(n);
      }
    }
    frontier = next;
  }
  return field;
}
export const fieldDistance = (field, p) => field.get(key(p)) ?? null;
export const pathLength = (from, path) => path.reduce((s, q, i) => s + Math.hypot(q.x - (i ? path[i - 1].x : from.x), q.z - (i ? path[i - 1].z : from.z)), 0);
