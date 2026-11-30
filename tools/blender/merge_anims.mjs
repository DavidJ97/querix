// Fusionne les animations de plusieurs GLB Higgsfield/Meshy dans un seul personnage.
// Chaque fichier a son propre squelette (poses de repos parfois différentes, ex. la tête) :
// les rotations sont reconverties relativement au repos (q = reposCible · reposSource⁻¹ · q_anim) ;
// seules les translations des hanches sont gardées (décalées sur le repos cible).
// Ajoute aussi une pose de repos calme « Stand » tirée de la marche (instant le plus droit) + respiration.
// Usage : node merge_anims.mjs base.glb sortie.glb Nom=fichier.glb ... [--stand-from=Walk]
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
const args = process.argv.slice(2), standFrom = (args.find(a => a.startsWith('--stand-from=')) || '').split('=')[1];
const [base, out, ...pairs] = args.filter(a => !a.startsWith('--'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(base), root = doc.getRoot();
const byName = new Map(root.listNodes().map(n => [n.getName(), n]));
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = q => [-q[0], -q[1], -q[2], q[3]];
const qang = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
for (const a of root.listAnimations()) a.dispose();
const buf = root.listBuffers()[0];
const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
const made = {};
for (const pair of pairs) {
  const [name, file] = pair.split('=');
  const src = await io.read(file), sa = src.getRoot().listAnimations()[0];
  const anim = doc.createAnimation(name), tracks = {};
  for (const ch of sa.listChannels()) {
    const sn = ch.getTargetNode(), tgt = byName.get(sn.getName()), path = ch.getTargetPath();
    if (!tgt || (path === 'translation' && sn.getName() !== 'Hips') || path === 'scale') continue;
    const s = ch.getSampler(), t = s.getInput().getArray().slice(), v = s.getOutput().getArray().slice();
    if (path === 'rotation') {
      const fix = qmul(tgt.getRotation(), qinv(sn.getRotation()));
      for (let i = 0; i < v.length; i += 4) { const q = qmul(fix, [v[i], v[i + 1], v[i + 2], v[i + 3]]); v.set(q, i); }
    } else {
      const a0 = sn.getTranslation(), b0 = tgt.getTranslation();
      for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) v[i + k] += b0[k] - a0[k];
    }
    const smp = doc.createAnimationSampler().setInput(acc('SCALAR', t)).setOutput(acc(path === 'rotation' ? 'VEC4' : 'VEC3', v)).setInterpolation(s.getInterpolation());
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(tgt).setTargetPath(path).setSampler(smp));
    tracks[`${tgt.getName()}.${path}`] = {t, v};
  }
  made[name] = tracks; console.log(name, 'canaux', anim.listChannels().length);
}
if (standFrom && made[standFrom]) {
  const tr = made[standFrom], n = tr['LeftUpLeg.rotation'].t.length;
  // instant le plus droit : jambes au plus près de leur repos
  let best = 0, bestScore = Infinity;
  for (let f = 0; f < n; f++) {
    let sc = 0;
    for (const b of ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) { const {v} = tr[`${b}.rotation`]; sc += qang([v[f * 4], v[f * 4 + 1], v[f * 4 + 2], v[f * 4 + 3]], byName.get(b).getRotation()); }
    if (sc < bestScore) { bestScore = sc; best = f; }
  }
  const anim = doc.createAnimation('Stand'), D = 3.2;
  for (const [key, {v}] of Object.entries(tr)) {
    const [bone, path] = key.split('.'), w = path === 'rotation' ? 4 : 3, p0 = Array.from(v.slice(best * w, best * w + w));
    let keys = [0, D], vals = [...p0, ...p0];
    const LEGS = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
    if (['neck', 'Head'].includes(bone) || (LEGS.includes(bone) && path === 'rotation')) vals = [...byName.get(bone).getRotation(), ...byName.get(bone).getRotation()];   // tête droite, jambes côte à côte (pose de repos)
    if (bone === 'Hips' && path === 'translation') p0.splice(0, 3, ...byName.get('Hips').getTranslation());
    // bras gauche = miroir du bras droit (squelette symétrique : y et z inversés) → bras le long du corps des deux côtés
    if (path === 'rotation' && /^Left(Shoulder|Arm|ForeArm|Hand)$/.test(bone)) {
      const r = tr[`${bone.replace('Left', 'Right')}.rotation`].v, m = [r[best * 4], -r[best * 4 + 1], -r[best * 4 + 2], r[best * 4 + 3]];
      vals = [...m, ...m];
    }
    if (bone === 'Spine02' && path === 'rotation') { const b = qmul(p0, [Math.sin(0.018), 0, 0, Math.cos(0.018)]); keys = [0, D / 2, D]; vals = [...p0, ...b, ...p0]; }
    if (bone === 'Hips' && path === 'translation') { keys = [0, D / 2, D]; vals = [...p0, p0[0], p0[1] - 0.4, p0[2], ...p0]; }
    const smp = doc.createAnimationSampler().setInput(acc('SCALAR', new Float32Array(keys))).setOutput(acc(w === 4 ? 'VEC4' : 'VEC3', new Float32Array(vals))).setInterpolation('LINEAR');
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(byName.get(bone)).setTargetPath(path).setSampler(smp));
  }
  console.log('Stand : instant', best, 'sur', n);
}
await io.write(out, doc);
