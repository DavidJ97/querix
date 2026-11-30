// Fusionne les animations de plusieurs GLB (même squelette, noms d'os identiques) dans un seul personnage.
// Usage : node merge_anims.mjs base.glb sortie.glb Nom1=fichier1.glb Nom2=fichier2.glb ...
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
const [base, out, ...pairs] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(base), root = doc.getRoot();
const byName = new Map(root.listNodes().map(n => [n.getName(), n]));
for (const a of root.listAnimations()) a.dispose();
for (const pair of pairs) {
  const [name, file] = pair.split('=');
  const src = await io.read(file);
  for (const sa of src.getRoot().listAnimations()) {
    const anim = doc.createAnimation(name); let ok = 0;
    for (const ch of sa.listChannels()) {
      const tgt = byName.get(ch.getTargetNode()?.getName()); if (!tgt) continue;
      const s = ch.getSampler(), copy = a => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice());
      const smp = doc.createAnimationSampler().setInput(copy(s.getInput())).setOutput(copy(s.getOutput())).setInterpolation(s.getInterpolation());
      anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(tgt).setTargetPath(ch.getTargetPath()).setSampler(smp)); ok++;
    }
    console.log(name, 'canaux', ok);
    break;
  }
}
const buf = root.listBuffers()[0]; for (const a of root.listAccessors()) a.setBuffer(buf);
await io.write(out, doc);
