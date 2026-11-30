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
await io.write(out, doc);
