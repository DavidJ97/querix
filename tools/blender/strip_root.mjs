// Supprime l'avancée « root motion » (axe Z des hanches) des animations : c'est le jeu qui déplace le personnage.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
const [inp, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) {
  if (c.getTargetNode()?.getName() !== 'Hips' || c.getTargetPath() !== 'translation') continue;
  const acc = c.getSampler().getOutput(), v = acc.getArray().slice(), z0 = v[2];
  for (let i = 2; i < v.length; i += 3) v[i] = z0;
  acc.setArray(v); console.log(a.getName(), 'racine figée');
}
// Repos : les hanches pivotent jusqu'à 80° dans l'animation d'origine ; on retire ce pivot (le corps reste face à l'avant).
const yawOf = (x, y, z, w) => Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + x * x));
for (const a of doc.getRoot().listAnimations()) {
  if (a.getName() !== 'Idle') continue;
  for (const c of a.listChannels()) {
    if (c.getTargetNode()?.getName() !== 'Hips' || c.getTargetPath() !== 'rotation') continue;
    const acc = c.getSampler().getOutput(), v = acc.getArray().slice();
    for (let i = 0; i < v.length; i += 4) {
      const [x, y, z, w] = [v[i], v[i + 1], v[i + 2], v[i + 3]], h = -yawOf(x, y, z, w) / 2, qy = [0, Math.sin(h), 0, Math.cos(h)];
      // q' = qy * q
      v[i] = qy[3] * x + qy[1] * z; v[i + 1] = qy[3] * y + qy[1] * w; v[i + 2] = qy[3] * z - qy[1] * x; v[i + 3] = qy[3] * w - qy[1] * y;
    }
    acc.setArray(v); console.log('Idle : pivot des hanches retiré');
  }
}
await io.write(out, doc);
