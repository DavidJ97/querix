'use client';
import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {EXRLoader} from 'three/examples/jsm/loaders/EXRLoader.js';
import {LAYOUT, ZONES, OBSTACLES, moveWithCollisions, nearestZone, findPath} from './clinicToon.mjs';

// CLSC stylisé de Quérix : décor arrondi modélisé dans Blender, éclairage chaleureux précalculé par Cycles
// (tools/blender/clinic_toon.py), personnages Quaternius (CC0) stylisés (tools/blender/stylize_char.py).
// Le joueur suit le parcours poste par poste ; à chaque poste, la question du moteur décisionnel s'affiche.

type V2 = {x: number; z: number};
type Props = {options: string[]; onAnswer: (s: string) => void; prompt?: string; step?: number; total?: number; title?: string; subtitle?: string; resetKey?: number; stepLabel?: string; auto?: boolean; icon?: string};
const WALK = 1.3, RUN = 3.6, WALK_STRIDE = 1.0, R = LAYOUT.room;   // WALK_STRIDE : vitesse naturelle de l'animation de marche (m/s)
const LIGHTS_SPECULAR_ONLY = THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/, '');

export default function ClinicToon({options, onAnswer, prompt = '', step = 0, total = 5, title = '1. Rougeole', subtitle = 'Parcours d’admissibilité', resetKey = 0, stepLabel, auto = false, icon = '💉'}: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef<HTMLDivElement>(null);
  const debugRef = useRef<HTMLSpanElement>(null);
  const stepRef = useRef(step);
  const nearNowRef = useRef(false);
  const resetPlayer = useRef<() => void>(() => {});
  const goRef = useRef<() => void>(() => {});
  const input = useRef({joy: {x: 0, y: 0}, run: false, keys: new Set<string>()});
  const celebrate = useRef<() => void>(() => {});
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [progress, setProgress] = useState(0);
  const [atStation, setAtStation] = useState(false);
  const [portrait, setPortrait] = useState('');
  const [panel, setPanel] = useState<'' | 'aide' | 'repertoire'>('');
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('querix.sound') === 'off'; } catch { return false; } });
  const mutedRef = useRef(muted);
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/game3d/';
  const station = Math.min(step, ZONES.length - 1);

  useEffect(() => { stepRef.current = step; if (auto) { const t = setTimeout(() => goRef.current(), 700); return () => clearTimeout(t); } }, [step, auto, status]);
  // Nouvelle question (ou nouvel essai) alors qu'on est déjà devant le poste : on la réaffiche.
  useEffect(() => { if (options.length && nearNowRef.current) setAtStation(true); }, [options, prompt]);
  useEffect(() => { if (resetKey) resetPlayer.current(); }, [resetKey]);
  useEffect(() => { mutedRef.current = muted; try { localStorage.setItem('querix.sound', muted ? 'off' : 'on'); } catch { /* */ } }, [muted]);

  const audio = useRef<{ctx: AudioContext | null; buf: Record<string, AudioBuffer>}>({ctx: null, buf: {}});
  const unlockAudio = () => {
    const a = audio.current;
    if (a.ctx) { if (a.ctx.state === 'suspended') a.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AC) return;
    a.ctx = new AC();
    for (const n of ['step', 'ui', 'confirm']) fetch(base + 'audio/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => a.ctx!.decodeAudioData(b)).then(d => { a.buf[n] = d; }).catch(() => {});
  };
  const sfx = (name: string, vol = 0.6, rate = 1) => {
    const a = audio.current, b = a.buf[name];
    if (mutedRef.current || !a.ctx || !b) return;
    const s = a.ctx.createBufferSource(), g = a.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(a.ctx.destination); s.start();
  };
  const sfxRef = useRef(sfx); sfxRef.current = sfx;
  const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* */ } };

  useEffect(() => {
    const stage = stageRef.current!;
    const touch = matchMedia('(pointer: coarse)').matches;
    const q = new URLSearchParams(location.search);
    let disposed = false, raf = 0;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'high-performance'}); } catch { setStatus('error'); return; }
    let pr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = q.get('tm') === 'agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;   // contraste et couleurs riches
    renderer.toneMappingExposure = Number(q.get('exp')) || 0.95;
    renderer.domElement.className = 'c3d-canvas';
    stage.prepend(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#f3dcc0');
    const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 40);   // plage serrée : pas de scintillement sur les panneaux
    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1 ? 68 : 56; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(stage);

    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const V = '?v=' + (process.env.NEXT_PUBLIC_COMMIT || 'dev').slice(0, 7);   // chaque version recharge ses fichiers 3D (pas de vieux cache)
    const gltf = (u: string) => new Promise<GLTF>((ok, ko) => loader.load(u + V, ok, undefined, ko));
    const pmrem = new THREE.PMREMGenerator(renderer);
    let loaded = 0; const tick1 = () => { if (!disposed) setProgress(++loaded / 4); };
    new EXRLoader().load(base + 'toon/env.exr' + V, t => {
      t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(t).texture; t.dispose(); tick1();
    }, undefined, () => tick1());
    const lightmap = new THREE.TextureLoader().load(base + 'toon/lightmap.webp' + V, tick1);
    lightmap.channel = 1; lightmap.flipY = false; lightmap.colorSpace = THREE.SRGBColorSpace;
    const decor = gltf(base + 'toon/clinic.glb').then(g => {
      g.scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
          mat.lightMap = lightmap; mat.lightMapIntensity = 4 * Math.PI; mat.envMapIntensity = 0.8;
          if (mat.map) mat.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
          mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', LIGHTS_SPECULAR_ONLY); };
          mat.customProgramCacheKey = () => 'lightmapped';
        }
      });
      if (!disposed) scene.add(g.scene); tick1();
    });

    // Plantes Quaternius (mêmes positions que dans Blender, où elles projettent leurs ombres).
    const plants: {x: number; z: number; mats: THREE.MeshStandardMaterial[]}[] = [];
    const KINDS = ['Plant_7_Big', 'Bush_Common_Flowers', 'Plant_1_Big'], SCALE = [0.8, 0.7, 0.9];
    LAYOUT.plants.forEach(([x, z, ry], i) => gltf(`${base}toon/plants/${KINDS[i % 3]}.glb`).then(g => {
      g.scene.position.set(x, 0.58, z); g.scene.rotation.y = ry; g.scene.scale.setScalar(SCALE[i % 3]);
      const mats: THREE.MeshStandardMaterial[] = [];
      g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const mt = m.material as THREE.MeshStandardMaterial; mt.envMapIntensity = 1.3; mt.alphaTest = 0.4; mt.side = THREE.DoubleSide; mats.push(mt); } });
      plants.push({x, z, mats});
      if (!disposed) scene.add(g.scene);
    }).catch(() => {}));

    // Ombre de contact douce sous les personnages.
    const blob = new THREE.CanvasTexture((() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(60,30,10,0.5)'); gr.addColorStop(1, 'rgba(60,30,10,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c;
    })());
    const shadowOf = (o: THREE.Object3D, size: number) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({map: blob, transparent: true, depthWrite: false}));
      s.rotation.x = -Math.PI / 2; s.position.y = 0.012; s.renderOrder = 1; o.add(s);
    };

    // Arches : liseré lumineux (vert = poste actif, sarcelle = poste terminé) et anneau au sol.
    const archCurve = (x: number) => {
      const pts: THREE.Vector3[] = [], r = LAYOUT.arch.w / 2 + 0.1, z = R.z0 + 0.25, rect = LAYOUT.arch.rect;
      pts.push(new THREE.Vector3(x - r, 0.25, z), new THREE.Vector3(x - r, rect, z));
      for (let i = 1; i < 24; i++) { const a = Math.PI - Math.PI * i / 24; pts.push(new THREE.Vector3(x + r * Math.cos(a), rect + r * Math.sin(a), z)); }
      pts.push(new THREE.Vector3(x + r, rect, z), new THREE.Vector3(x + r, 0.25, z));
      return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
    };
    const glows = ZONES.map(z => {
      const curve = archCurve(z.x);
      const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.045, 8), new THREE.MeshBasicMaterial({color: '#7dff9a', toneMapped: false}));
      const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.17, 10), new THREE.MeshBasicMaterial({color: '#4dff7a', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false}));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.74, 64), new THREE.MeshBasicMaterial({color: '#5dff86', transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false}));
      ring.rotation.x = -Math.PI / 2; ring.position.set(z.x, 0.02, z.z);
      const g = new THREE.Group(); g.add(core, halo, ring); scene.add(g);
      return {g, core, halo, ring};
    });

    // Flèches lumineuses au sol vers le poste actif (le guide montre l'étape, jamais la réponse).
    const chev = new THREE.Shape(); chev.moveTo(-0.3, -0.12); chev.lineTo(0, 0.15); chev.lineTo(0.3, -0.12); chev.lineTo(0.3, -0.25); chev.lineTo(0, 0.02); chev.lineTo(-0.3, -0.25);
    const MAXC = 40, chevrons = new THREE.InstancedMesh(new THREE.ShapeGeometry(chev), new THREE.MeshBasicMaterial({color: '#8fe8ff', transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false}), MAXC);
    chevrons.count = 0; chevrons.renderOrder = 5; scene.add(chevrons);

    // Personnages stylisés : chaque fichier contient ses animations (Idle, Walk, Run, SitDown, Victory).
    const mixers: THREE.AnimationMixer[] = [];
    const clipOf = (g: GLTF, n: string) => g.animations.find(a => a.name === n || a.name.endsWith(n)) ?? g.animations.find(a => a.name.toLowerCase().includes('_' + n.toLowerCase()));
    const avatar = async (id: string, x: number, z: number, ry: number, pose: 'Idle' | 'SitDown', shadow = 0.9) => {
      const g = await gltf(`${base}toon/${id}.glb`);
      const o = g.scene; o.position.set(x, 0, z); o.rotation.y = ry;
      o.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; const mt = m.material as THREE.MeshStandardMaterial; mt.envMapIntensity = 1.5; } });
      if (shadow) shadowOf(o, shadow);
      await renderer.compileAsync(o, camera, scene).catch(() => {});
      if (!disposed) scene.add(o);
      const mx = new THREE.AnimationMixer(o), clip = clipOf(g, pose);
      if (clip) {
        const act = mx.clipAction(clip);
        if (pose === 'SitDown') { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play(); act.time = clip.duration; }
        else { act.play(); act.time = Math.random() * clip.duration; }
      }
      if (!touch || pose === 'Idle') mixers.push(mx); else mx.update(0.01);
      return {o, g, mx};
    };
    const player = {pos: {x: LAYOUT.start.x, z: LAYOUT.start.z} as V2, yaw: LAYOUT.start.yaw, obj: null as THREE.Object3D | null,
      act: {} as Record<string, THREE.AnimationAction>, cur: 'Idle', route: [] as V2[], stuck: 0, cheer: 0, still: 0};
    let camYaw = LAYOUT.start.yaw, manual = 0, runFromWalk = false;
    Promise.all([decor, (async () => {
      const p = await avatar('player', player.pos.x, player.pos.z, player.yaw, 'Idle', 0.95);
      player.obj = p.o;
      for (const n of ['Idle', 'Walk', 'Run', 'Victory']) { const c = clipOf(p.g, n); if (c) player.act[n] = p.mx.clipAction(c); }
      // Repos calme par défaut ; l'animation « regarder autour » ne joue qu'après ~25 s d'immobilité.
      const stand = p.g.animations.find(a => a.name === 'Stand'), fidget = p.g.animations.find(a => a.name === 'Fidget');
      if (stand) player.act.Idle = p.mx.clipAction(stand);
      void fidget;   // « regarder autour » retiré : à l'arrêt, le personnage reste simplement debout
      // Personnage Higgsfield : seule la marche est fournie. Repos = pose de marche la plus droite, avec respiration ;
      // course = marche accélérée (en attendant de vraies animations).
      const walkClip = clipOf(p.g, 'Walk');
      if (walkClip && !player.act.Idle) {
        const hips = walkClip.tracks.find(t => /Hips\.position$/.test(t.name));
        let f = 0; if (hips) { let best = -Infinity; for (let i = 0; i < hips.times.length; i++) if (hips.values[i * 3 + 1] > best) { best = hips.values[i * 3 + 1]; f = i; } }
        const t0 = hips ? hips.times[f] : 0;
        const tracks = walkClip.tracks.map(tr => {
          const it = (tr as THREE.KeyframeTrack & {createInterpolant: () => THREE.Interpolant}).createInterpolant(), v: number[] = Array.from(it.evaluate(t0) as ArrayLike<number>), n = v.length;
          if (/Spine02\.quaternion$/.test(tr.name)) {
            const q0 = new THREE.Quaternion().fromArray(v), q1 = q0.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.035));
            return new THREE.QuaternionKeyframeTrack(tr.name, [0, 1.6, 3.2], [...q0.toArray(), ...q1.toArray(), ...q0.toArray()]);
          }
          const Ctor = tr.constructor as unknown as new (n: string, t: number[], v: number[]) => THREE.KeyframeTrack;
          return new Ctor(tr.name, [0, 3.2], [...v, ...v].slice(0, n * 2));
        });
        player.act.Idle = p.mx.clipAction(new THREE.AnimationClip('Idle', 3.2, tracks));
      }
      if (walkClip && !player.act.Run) { player.act.Run = p.mx.clipAction(walkClip.clone()); runFromWalk = true; }
      player.act.Idle?.play(); if (player.act.Victory) { player.act.Victory.setLoop(THREE.LoopOnce, 1); player.act.Victory.clampWhenFinished = false; }
      // Portrait du joueur pour la carte d'agent (rendu une fois, hors écran).
      const shootPortrait = () => { try {
        const rt = new THREE.WebGLRenderTarget(160, 160, {colorSpace: THREE.SRGBColorSpace}), pc = new THREE.PerspectiveCamera(26, 1, 0.05, 10);
        const head = new THREE.Vector3(); p.o.updateMatrixWorld(true); new THREE.Box3().setFromObject(p.o).getCenter(head);
        const hb = p.o.getObjectByName('Head') ?? p.o.getObjectByName('head'); if (hb) hb.getWorldPosition(head); else head.y = 1.25;
        head.y += 0.06; pc.position.set(head.x + Math.sin(player.yaw) * 0.95, head.y + 0.03, head.z + Math.cos(player.yaw) * 0.95); pc.lookAt(head);
        const bg = scene.background; scene.background = new THREE.Color('#2f6fd0');
        renderer.setRenderTarget(rt); renderer.render(scene, pc); renderer.setRenderTarget(null); scene.background = bg;
        const px = new Uint8Array(160 * 160 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 160, 160, px);
        const c = document.createElement('canvas'); c.width = c.height = 160; const cx = c.getContext('2d')!, img = cx.createImageData(160, 160);
        for (let y = 0; y < 160; y++) img.data.set(px.subarray((159 - y) * 640, (160 - y) * 640), y * 640);
        let lum = 0; for (let i = 0; i < px.length; i += 16) lum += px[i] + px[i + 1] + px[i + 2];
        cx.putImageData(img, 0, 0); if (!disposed && lum / (px.length / 16) > 60) setPortrait(c.toDataURL()); rt.dispose();
      } catch { /* portrait facultatif */ } };
      const waitEnv = () => { if (disposed) return; if (scene.environment) setTimeout(shootPortrait, 300); else setTimeout(waitEnv, 300); };
      waitEnv();
    })()]).then(() => {
      if (disposed) return;
      setStatus('ready');
      const staff = ['staff1', 'staff2', 'staff3', 'staff4', 'staff5'];
      const rc = LAYOUT.reception;
      (async () => {
        await avatar('reception', rc.cx + 0.55, rc.cz, Math.PI / 2, 'Idle').catch(() => {});
        for (const [i, s] of LAYOUT.stations.entries()) { if (disposed) return; await avatar(staff[i], s.x, R.z0 - LAYOUT.staffDz, 0, 'SitDown', 0).catch(() => {}); }
        const seated: [string, number, number][] = [['patient1', 0, 1], ['patient2', 0, 3], ['patient3', 1, 0], ['patient4', 1, 2], ['patient5', 1, 4]];
        for (const [id, b, k] of seated) { if (disposed) return; const bn = LAYOUT.benches[b]; await avatar(id, bn.x, bn.z0 + k * LAYOUT.seatStep, -Math.PI / 2, 'SitDown', 0).catch(() => {}); }
      })();
    }).catch(() => { if (!disposed) setStatus('error'); });

    if (q.has('debug')) (window as unknown as {__qx: unknown}).__qx = {pos: () => ({...player.pos, anim: player.cur, speed: smoothSpeed}), go: () => { player.route = findPath(player.pos, ZONES[Math.min(stepRef.current, ZONES.length - 1)]) as V2[]; }};
    goRef.current = () => { player.route = findPath(player.pos, ZONES[Math.min(stepRef.current, ZONES.length - 1)]) as V2[]; };
    resetPlayer.current = () => { player.pos = {x: LAYOUT.start.x, z: LAYOUT.start.z}; player.yaw = LAYOUT.start.yaw; camYaw = player.yaw; player.route = []; first = true; };
    celebrate.current = () => { if (player.act.Victory) { player.cheer = 1.4; play('Victory'); } };

    // Clavier.
    const keyDir: Record<string, [number, number]> = {arrowup: [0, 1], w: [0, 1], z: [0, 1], arrowdown: [0, -1], s: [0, -1], arrowleft: [-1, 0], a: [-1, 0], q: [-1, 0], arrowright: [1, 0], d: [1, 0]};
    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if (k in keyDir || k === 'shift') { e.preventDefault(); input.current.keys.add(k); }
    };
    const ku = (e: KeyboardEvent) => input.current.keys.delete(e.key.toLowerCase());
    const blur = () => input.current.keys.clear();
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);

    // Glisser : tourner la caméra. Toucher bref : aller à ce point du sol.
    const canvas = renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    let drag: {id: number; x: number; moved: number; t: number} | null = null;
    const pd = (e: PointerEvent) => { unlockAudio(); drag = {id: e.pointerId, x: e.clientX, moved: 0, t: performance.now()}; };
    const pm = (e: PointerEvent) => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(dx); if (drag.moved > 6) { camYaw -= dx * 0.006; manual = 1.5; } };
    const pu = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.moved <= 6 && performance.now() - drag.t < 400) {
        const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(floor, hit)) { player.route = findPath(player.pos, {x: hit.x, z: hit.z}) as V2[]; player.stuck = 0; }
      }
      drag = null;
    };
    canvas.addEventListener('pointerdown', pd); canvas.addEventListener('pointermove', pm); canvas.addEventListener('pointerup', pu); canvas.addEventListener('pointercancel', pu);

    function play(n: string) { if (player.cur === n || !player.act[n]) return; player.act[n].reset().play().crossFadeFrom(player.act[player.cur], n === 'Idle' ? 0.18 : 0.22, false); player.cur = n; }
    const clock = new THREE.Clock(), dummy = new THREE.Object3D(), look = new THREE.Vector3(), camPos = new THREE.Vector3();
    let avg = 1 / 60, first = true, stepPhase = -1, tDbg = 0, slow = 0, smoothSpeed = 0, guide: V2[] = [], guideT = 0, lastStep = -1, near = false;
    let boom = 3.4;
    const TALL = OBSTACLES.box.filter(o => o.tag === 'pilier');
    const camBlocked = (x: number, z: number) => TALL.some(o => x > o.x0 - 0.1 && x < o.x1 + 0.1 && z > o.z0 - 0.1 && z < o.z1 + 0.1);
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const raw = clock.getDelta(), dt = Math.min(raw, 1 / 20), t = clock.elapsedTime;
      if (touch) { slow = raw > 0.04 ? slow + 1 : Math.max(0, slow - 1); if (slow > 40 && pr > 1.25) { pr = Math.max(1.25, pr - 0.15); renderer.setPixelRatio(pr); resize(); slow = 0; } }
      avg += (raw - avg) * 0.05;
      const cur = Math.min(stepRef.current, ZONES.length - 1), target = ZONES[cur];
      if (cur !== lastStep) { lastStep = cur; guideT = 0; }
      const inp = input.current;
      let fx = inp.joy.x, fy = inp.joy.y;
      inp.keys.forEach(k => { const d = keyDir[k]; if (d) { fx += d[0]; fy += d[1]; } });
      const len = Math.hypot(fx, fy);
      let mx = 0, mz = 0, running = inp.run || inp.keys.has('shift');
      if (len > 0.05) {
        player.route = [];
        const n = Math.min(1, len), ux = fx / len, uy = fy / len;
        mx = (Math.sin(camYaw) * uy - Math.cos(camYaw) * ux) * n; mz = (Math.cos(camYaw) * uy + Math.sin(camYaw) * ux) * n;
        running = running || len > 0.95;
      } else if (player.route.length) {
        const w = player.route[0], dx = w.x - player.pos.x, dz = w.z - player.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.1) player.route.shift(); else { mx = dx / d; mz = dz / d; running = running || d > 4; }
      }
      const ml = Math.hypot(mx, mz);
      let speed = 0;
      if (ml > 0.01 && player.cheer <= 0) {
        const sp = (running ? RUN : WALK) * Math.min(1, ml) * dt;
        const next = moveWithCollisions(player.pos, (mx / ml) * sp, (mz / ml) * sp);
        speed = Math.hypot(next.x - player.pos.x, next.z - player.pos.z) / dt;
        if (speed < 0.05 && player.route.length && (player.stuck += dt) > 0.4) player.route = [];
        player.pos = next;
        let d = Math.atan2(mx, mz) - player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); player.yaw += d * Math.min(1, dt * 10);
        if (manual <= 0 && (len < 0.05 || fy > -0.3)) { let c = player.yaw - camYaw; c = Math.atan2(Math.sin(c), Math.cos(c)); camYaw += c * Math.min(1, dt * 1.5); }
      }
      // Arrivé au poste : la caméra se place face à l'arche pour bien voir l'employé.
      if (near && ml < 0.01 && manual <= 0) { let c = Math.PI + 0.4 - camYaw; c = Math.atan2(Math.sin(c), Math.cos(c)); camYaw += c * Math.min(1, dt * 2.2); let py = Math.PI - player.yaw; py = Math.atan2(Math.sin(py), Math.cos(py)); player.yaw += py * Math.min(1, dt * 4); }
      manual = Math.max(0, manual - dt);
      smoothSpeed += (speed - smoothSpeed) * Math.min(1, dt * 10);
      if (player.cheer > 0) player.cheer -= dt;
      else {
        const moving = speed > 0.05;   // vitesse réelle de cette image : on s'arrête net, sans pas en trop
        player.still = moving ? 0 : player.still + dt;
        const fid = player.act.Fidget;
        if (!moving && fid && player.cur === 'Fidget' && fid.isRunning()) { /* laisse finir */ }
        else if (!moving && fid && player.still > 25) { player.still = 0; play('Fidget'); }
        else play(!moving ? 'Idle' : smoothSpeed > 2.6 ? 'Run' : 'Walk');
      }
      if (player.act.Walk) player.act.Walk.timeScale = Math.max(0.6, smoothSpeed / WALK_STRIDE);
      if (player.act.Run) player.act.Run.timeScale = runFromWalk ? Math.max(1.2, smoothSpeed / (WALK * 1.3)) : Math.max(0.7, smoothSpeed / RUN);
      if (player.obj) { player.obj.position.set(player.pos.x, 0, player.pos.z); player.obj.rotation.y = player.yaw; }
      for (const m of mixers) m.update(dt);
      const a = player.act[player.cur];
      if (a && (player.cur === 'Walk' || player.cur === 'Run')) {
        const ph = (a.time % a.getClip().duration) / a.getClip().duration;
        if (stepPhase >= 0 && ((stepPhase < 0.1 && ph >= 0.1) || (stepPhase < 0.6 && ph >= 0.6))) sfxRef.current('step', player.cur === 'Run' ? 0.36 : 0.24, 0.9 + Math.random() * 0.2);
        stepPhase = ph;
      } else stepPhase = -1;

      const isNear = nearestZone(player.pos) === cur;
      nearNowRef.current = isNear;
      if (isNear !== near) { near = isNear; setAtStation(isNear); if (isNear) { sfxRef.current('ui', 0.5, 1.1); try { navigator.vibrate?.(14); } catch { /* */ } } }
      glows.forEach((gl, i) => {
        const active = i === cur, done = i < stepRef.current;
        gl.g.visible = active || done;
        const pulse = 0.5 + 0.5 * Math.sin(t * 3);
        (gl.core.material as THREE.MeshBasicMaterial).color.set(active ? '#7dff9a' : '#59d6e8');
        (gl.halo.material as THREE.MeshBasicMaterial).opacity = active ? 0.16 + 0.14 * pulse : 0.08;
        gl.ring.visible = active; (gl.ring.material as THREE.MeshBasicMaterial).opacity = near ? 1 : 0.55 + 0.35 * pulse;
      });
      // trajet guidé recalculé de temps en temps
      if ((guideT -= dt) <= 0) { guideT = 0.5; guide = near ? [] : findPath(player.pos, target) as V2[]; }
      const showPath = player.route.length ? player.route : guide;
      if (showPath.length) {
        const pts = [player.pos, ...showPath]; let c = 0, off = (t * 1.2) % 0.75;
        for (let s = 0; s < pts.length - 1 && c < MAXC; s++) {
          const p0 = pts[s], p1 = pts[s + 1], L = Math.hypot(p1.x - p0.x, p1.z - p0.z), yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          for (let d = s === 0 ? 0.9 + off : off; d < L && c < MAXC; d += 0.75) {
            dummy.position.set(p0.x + ((p1.x - p0.x) * d) / L, 0.022, p0.z + ((p1.z - p0.z) * d) / L);
            dummy.rotation.set(-Math.PI / 2, yaw + Math.PI, 0, 'YXZ'); dummy.updateMatrix(); chevrons.setMatrixAt(c++, dummy.matrix);
          }
          off = 0;
        }
        chevrons.count = c; chevrons.instanceMatrix.needsUpdate = true;
      } else chevrons.count = 0;

      // Caméra à l'épaule : légèrement plongeante, ne traverse pas les piliers, monte dos au mur.
      const dist = camera.aspect < 1 ? 3.4 : 3.0;
      let want = dist;
      for (let d = 0.3; d <= dist; d += 0.05) if (camBlocked(player.pos.x - Math.sin(camYaw) * d, player.pos.z - Math.cos(camYaw) * d)) { want = Math.max(0.8, d - 0.2); break; }
      boom += (want - boom) * (1 - Math.exp(-dt * (want < boom ? 14 : 3)));
      camPos.set(player.pos.x - Math.sin(camYaw) * boom, 1.7, player.pos.z - Math.cos(camYaw) * boom);
      camPos.x = Math.max(R.x0 + 0.25, Math.min(R.x1 - 0.25, camPos.x)); camPos.z = Math.max(R.z0 - LAYOUT.arch.depth + 0.25, Math.min(R.z1 - 0.25, camPos.z));
      camPos.y = Math.min(3.2, 1.7 + Math.max(0, boom - Math.hypot(camPos.x - player.pos.x, camPos.z - player.pos.z)) * 0.55);
      if (first) { camera.position.copy(camPos); first = false; } else camera.position.lerp(camPos, 1 - Math.exp(-dt * 10));
      look.set(player.pos.x + Math.sin(camYaw) * 4, 1.45, player.pos.z + Math.cos(camYaw) * 4); camera.lookAt(look);
      // Une plante trop près de la caméra s'efface pour ne jamais boucher la vue.
      for (const pl of plants) {
        const cx = camera.position.x, cz = camera.position.z, px = player.pos.x - cx, pz = player.pos.z - cz, L2 = px * px + pz * pz || 1;
        const u = Math.max(0, Math.min(1, ((pl.x - cx) * px + (pl.z - cz) * pz) / L2));                  // plante entre caméra et joueur ?
        const seg = Math.hypot(cx + px * u - pl.x, cz + pz * u - pl.z), d = Math.hypot(cx - pl.x, cz - pl.z);
        const op = Math.max(0.12, Math.min(1, (d - 0.5) / 1.1, u < 0.98 ? (seg - 0.35) / 0.6 : 1));
        for (const mt of pl.mats) { const tr = op < 0.99; if (mt.transparent !== tr) { mt.transparent = tr; mt.depthWrite = !tr; mt.alphaTest = tr ? 0 : 0.4; mt.needsUpdate = true; } mt.opacity = op; }
      }
      renderer.render(scene, camera);
      if (debugRef.current && (tDbg += raw) > 1) { tDbg = 0; debugRef.current.textContent = `${Math.round(1 / avg)} i/s · ${renderer.info.render.calls} appels`; }
    };
    tick();
    return () => {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect();
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur);
      scene.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
      pmrem.dispose(); renderer.dispose(); canvas.remove();
    };
  }, [base]);

  const answer = (o: string) => {
    sfx('confirm', 0.7); buzz(25); celebrate.current();
    setAtStation(false); onAnswer(o);
  };
  const answerRef = useRef(answer); answerRef.current = answer;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!atStation) return;
      const key = e.key.toLowerCase();
      const n = Number(key);
      if (n >= 1 && n <= options.length) answerRef.current(options[n - 1]);
      else if (key === 'o' && options[0]) answerRef.current(options[0]);
      else if (key === 'n' && options[1]) answerRef.current(options[1]);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [atStation, options]);

  const joyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    unlockAudio();
    const zone = e.currentTarget, joy = joyRef.current, stage = stageRef.current;
    if (!joy || !stage) return;
    zone.setPointerCapture(e.pointerId);
    const sr = stage.getBoundingClientRect(), Rr = joy.offsetWidth / 2;
    const cx = Math.max(sr.left + Rr + 6, Math.min(e.clientX, sr.left + sr.width / 2)), cy = Math.max(sr.top + Rr + 60, Math.min(e.clientY, sr.bottom - Rr - 6));
    joy.style.left = `${cx - sr.left - Rr}px`; joy.style.top = `${cy - sr.top - Rr}px`; joy.style.bottom = 'auto'; joy.classList.add('active');
    const upd = (ev: PointerEvent | React.PointerEvent) => {
      let dx = (ev.clientX - cx) / Rr, dy = (ev.clientY - cy) / Rr; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      const m = Math.min(1, l), k = m < 0.12 ? 0 : ((m - 0.12) / 0.88) ** 1.3 / Math.max(m, 1e-3);
      input.current.joy = {x: dx * k, y: -dy * k};
      if (knobRef.current) knobRef.current.style.transform = `translate(${dx * Rr * 0.6}px, ${dy * Rr * 0.6}px)`;
    };
    upd(e);
    const mv = (ev: PointerEvent) => upd(ev);
    const end = () => {
      input.current.joy = {x: 0, y: 0}; if (knobRef.current) knobRef.current.style.transform = '';
      joy.classList.remove('active'); joy.style.left = ''; joy.style.top = ''; joy.style.bottom = '';
      zone.removeEventListener('pointermove', mv); zone.removeEventListener('pointerup', end); zone.removeEventListener('pointercancel', end);
    };
    zone.addEventListener('pointermove', mv); zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  };

  const [num, ...rest] = title.split(' ');
  const debug = typeof location !== 'undefined' && location.search.includes('debug');
  const z = ZONES[station];
  return <section className="c3d toon">
    <div ref={stageRef} className="c3d-stage" onPointerDownCapture={unlockAudio} aria-label="CLSC Quérix en 3D — suis le parcours jusqu'au poste en surbrillance">
      <div className="tq-hud">
        <div className="tq-agent">
          <div className="tq-face">{portrait ? <img src={portrait} alt=""/> : <span>🙂</span>}</div>
          <div><b>Agent administratif</b><small>Niveau {1 + step}</small><i className="tq-xp"><span style={{width: `${Math.round((step / total) * 100)}%`}}/></i></div>
        </div>
        <div className="tq-menu">
          <button onClick={() => setPanel(p => p === 'aide' ? '' : 'aide')} aria-pressed={panel === 'aide'}><span aria-hidden>📖</span>Aide</button>
          <button onClick={() => setPanel(p => p === 'repertoire' ? '' : 'repertoire')} aria-pressed={panel === 'repertoire'}><span aria-hidden>📞</span>Répertoire</button>
          <a href={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/'}><span aria-hidden>🏠</span>Accueil</a>
        </div>
        <div className="tq-quest">
          <div className="tq-ribbon"><span aria-hidden>{icon}</span><div><b>{num} {rest.join(' ').split('·')[0].trim() || 'Rougeole'}</b><small>{subtitle}</small></div></div>
          <ol className="tq-steps" aria-label={`Étape ${step + 1} sur ${total}`}>
            {Array.from({length: total}, (_, i) => <li key={i} className={i < step ? 'done' : i === step ? 'now' : ''}>{i < step ? '✓' : i + 1}</li>)}
          </ol>
        </div>
      </div>
      {panel && <div className="tq-panel" role="dialog" aria-label={panel === 'aide' ? 'Aide' : 'Répertoire des postes'}>
        <button className="tq-close" onClick={() => setPanel('')} aria-label="Fermer">✕</button>
        {panel === 'aide' ? <><h3>Comment jouer</h3><p>Suis les flèches lumineuses jusqu’au poste en vert. Arrivé devant l’arche, réponds à la question de l’employé.</p><p>Téléphone : joystick à gauche, bouton de course à droite, glisse pour tourner la caméra, touche le sol pour y aller.<br/>Clavier : flèches ou ZQSD, Maj pour courir, O / N pour répondre.</p><p className="tq-note">Exercice fictif : aucune donnée réelle, aucune décision clinique.</p></>
          : <><h3>Répertoire des postes</h3><ul>{ZONES.map((p, i) => <li key={p.num} className={i < step ? 'done' : i === step ? 'now' : ''}><b>{p.num}</b>{p.title}<em>{i < step ? 'terminé' : i === step ? 'en cours' : 'à venir'}</em></li>)}</ul></>}
      </div>}
      <div className="c3d-tools">
        {debug && <span ref={debugRef} className="c3d-q">mesure…</span>}
        <button className="c3d-mute" aria-pressed={muted} aria-label={muted ? 'Activer le son' : 'Couper le son'} onClick={() => setMuted(m => !m)}>{muted ? '🔇' : '🔊'}</button>
      </div>
      <div className="c3d-joyzone" onPointerDown={joyStart} aria-hidden/>
      <div ref={joyRef} className="c3d-joy" aria-label="Joystick de déplacement"><div ref={knobRef} className="knob"/></div>
      {atStation && options.length > 0 && <div className="tq-talk" role="dialog" aria-label={`${z.label} · ${z.title}`}>
        <small>{stepLabel ?? `${z.label} · ${z.title}`}</small>
        <p>{prompt}</p>
        <div className={'tq-answers' + (options.length > 2 || options.some(o => o.length > 14) ? ' list' : '')}>{options.map((o, i) => <button key={o} className={options.length > 2 || o.length > 14 ? 'pick' : i ? 'no' : 'yes'} onClick={() => answer(o)}>{options.length > 2 || o.length > 14 ? <><b>{i + 1}</b>{o}</> : o.toUpperCase()}</button>)}</div>
      </div>}
      <div className="c3d-actions">
        <button className="c3d-run" aria-label="Courir (maintenir)"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); input.current.run = true; }}
          onPointerUp={() => { input.current.run = false; }} onPointerCancel={() => { input.current.run = false; }}>
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="14" cy="4" r="2"/><path d="M8 21l3-6 3 3v3M6 12l3-4 4 1 3 4 3 1M11 15l1-5"/></svg>
        </button>
      </div>
      {status !== 'ready' && <div className="c3d-loading" role="status">{status === 'loading' ? `Ouverture du CLSC… ${Math.round(progress * 100)} %` : 'La 3D n’a pas pu démarrer sur cet appareil. Utilise le mode 2,5D ou les boutons de réponse.'}</div>}
    </div>
    <p className="c3d-hint">{atStation ? `Tu es au ${z.label} (${z.title}) : réponds à la question.` : `Étape ${step + 1} : rends-toi au ${z.label} · ${z.title} en suivant les flèches.`}</p>
  </section>;
}
