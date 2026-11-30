# Scène réaliste (démo) — Blender + Cycles

Prérequis : `uv venv blendenv --python 3.13 && uv pip install --python blendenv/bin/python bpy==5.3.0 pillow`.

1. Aperçu : `blendenv/bin/python clinic_booth.py -- --preview aperçu.png 48`
2. Précalcul (≈ 15 min sur 2 cœurs) : `blendenv/bin/python clinic_booth.py -- --bake out 2048 64`
   → `out/clinic_booth.glb` (2 jeux d'UV), `out/lightmap.exr`, `out/env.exr`.
3. Débruitage : `blendenv/bin/python denoise.py -- out/lightmap.exr out/lightmap_dn.exr`
4. Encodage web : `blendenv/bin/python encode_lightmap.py -- out/lightmap_dn.exr lightmap.webp`
5. Compression : `node compress_scene.mjs out/clinic_booth.glb clinic_booth.glb` (garde l'UV de la lightmap).

Dans le navigateur (`apps/web/app/demo/DemoScene.tsx`) : lightmap × 4π sur l'UV 1, panorama utilisé
seulement pour les reflets, rendu tonal Khronos PBR Neutral, exposition 0,3. Réglages testables :
`/demo/?tm=agx&exp=0.4&env=1`.

## CLSC stylisé (version actuelle du jeu)
1. Signalétique et textures : `blendenv/bin/python toon_textures.py <dossier> <dossier polices Nunito>`
2. Plan : `node -e "import('./apps/web/app/clinicToon.mjs').then(m=>require('fs').writeFileSync('<dossier>/layout.json',JSON.stringify(m.LAYOUT)))"`
3. Aperçu : `blendenv/bin/python clinic_toon.py -- --preview apercu.png 48`
4. Cuisson : `clinic_toon.py -- --bake out 2048 64`, puis `--env out`, puis `denoise.py`, `encode_lightmap.py`, `compress_scene.mjs`.
5. Personnages : `stylize_char.py -- <source.gltf> <sortie.glb> '<palette JSON>'` (distribution dans `cast.json`), puis `node charpack.mjs <in> <out> 0.45`.
