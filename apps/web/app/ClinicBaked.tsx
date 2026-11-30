'use client';
import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {EXRLoader} from 'three/examples/jsm/loaders/EXRLoader.js';
import {LAYOUT, ZONES, OBSTACLES, moveWithCollisions, nearestZone, findPath, distanceField, fieldDistance} from './clinicLayout.mjs';

// Clinique 3D réaliste : décor modélisé dans Blender et éclairé par Cycles (lightmap précalculée,
// tools/blender/clinic_full.py), personnages Microsoft Rocketbox, accessoires Poly Haven.
// Aucun calcul coûteux en direct (pas d'ombres temps réel ni de post-traitement) : fluide sur téléphone.

type V2 = {x: number; z: number};
const WALK = 1.4, RUN = 3.4, R = LAYOUT.room;
// Le panorama ne sert qu'aux reflets du décor : sa lumière diffuse est déjà dans la lightmap.
const LIGHTS_SPECULAR_ONLY = THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/, '');

function label(text: string, sub: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 230;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(10,63,140,0.9)'; g.beginPath(); g.roundRect(0, 0, 512, 230, 40); g.fill();
  g.textAlign = 'center'; g.fillStyle = '#cfe4ff'; g.font = '600 54px Arial, sans-serif'; g.fillText(sub, 256, 78);
  g.fillStyle = '#fff'; g.font = '800 96px Arial, sans-serif'; g.fillText(text, 256, 185);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export default function ClinicBaked({options, onAnswer}: {options: string[]; onAnswer: (s: string) => void}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef<HTMLDivElement>(null);
  const distRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const debugRef = useRef<HTMLSpanElement>(null);
  const optionsRef = useRef(options);
  const nearRef = useRef(-1);
  const input = useRef({joy: {x: 0, y: 0}, run: false, keys: new Set<string>()});
  const routeTo = useRef<(i: number) => void>(() => {});
  const resetRef = useRef<() => void>(() => {});
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [progress, setProgress] = useState(0);
  const [near, setNear] = useState(-1);
  const [flash, setFlash] = useState(0);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('querix.sound') === 'off'; } catch { return false; } });
  const mutedRef = useRef(muted);
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/game3d/';

  useEffect(() => { optionsRef.current = options; }, [options]);
  useEffect(() => { mutedRef.current = muted; try { localStorage.setItem('querix.sound', muted ? 'off' : 'on'); } catch { /* */ } }, [muted]);

  // Sons Kenney (CC0), débloqués au premier contact.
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
    let pr = Math.min(devicePixelRatio || 1, touch ? 1 : 1.5);
    renderer.setPixelRatio(pr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;            // couleurs fidèles, blancs cliniques non brûlés
    renderer.toneMappingExposure = Number(q.get('exp')) || 0.3;
    renderer.domElement.className = 'c3d-canvas';
    stage.prepend(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#b9cfe8');
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 60);
    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1 ? 70 : 58; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(stage);

    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = (u: string) => new Promise<GLTF>((ok, ko) => loader.load(u, ok, undefined, ko));
    const pmrem = new THREE.PMREMGenerator(renderer);
    let loaded = 0; const tick1 = () => { if (!disposed) setProgress(++loaded / 4); };

    new EXRLoader().load(base + 'clinic/env.exr', t => {
      t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(t).texture; t.dispose(); tick1();
    }, undefined, () => tick1());
    const lightmap = new THREE.TextureLoader().load(base + 'clinic/lightmap.webp', tick1);
    lightmap.channel = 1; lightmap.flipY = false; lightmap.colorSpace = THREE.SRGBColorSpace;
    const decor = gltf(base + 'clinic/clinic.glb').then(g => {
      g.scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
          mat.lightMap = lightmap; mat.lightMapIntensity = 4 * Math.PI; mat.envMapIntensity = 1;
          if (mat.map) mat.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
          mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', LIGHTS_SPECULAR_ONLY); };
          mat.customProgramCacheKey = () => 'lightmapped';
        }
      });
      if (!disposed) scene.add(g.scene); tick1();
    });

    // Accessoires Poly Haven (mêmes positions que dans Blender, où ils projettent leurs ombres).
    const prop = (name: string, x: number, y: number, z: number, ry = 0, k = 1) => gltf(`${base}props/${name}.glb`).then(g => {
      g.scene.position.set(x, y, z); g.scene.rotation.y = ry; g.scene.scale.setScalar(k);
      g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.MeshStandardMaterial).envMapIntensity = 0.9; });
      if (!disposed) scene.add(g.scene);
    }).catch(() => {});
    for (const [x, z, ry] of LAYOUT.plants) prop('potted_plant_02', x, 0, z, ry, 1.45);
    prop('WetFloorSign_01', LAYOUT.wetSign[0], 0, LAYOUT.wetSign[1], 0.7);
    prop('wall_clock', R.x1 - 0.02, 2.5, -2.0, -Math.PI / 2, 1.3);
    for (const b of LAYOUT.booths) prop('clipboard', b.x - 0.65, 0.755, R.z0 + LAYOUT.desk.dz + 0.05, 0.3);

    // Ombre de contact douce sous les personnages.
    const blob = new THREE.CanvasTexture((() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c;
    })());
    const shadowOf = (o: THREE.Object3D, size: number) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({map: blob, transparent: true, depthWrite: false}));
      s.rotation.x = -Math.PI / 2; s.position.y = 0.006; s.renderOrder = 1; o.add(s);
    };

    // Zones de réponse : anneau au sol + étiquette.
    const zones = ZONES.map(z => {
      const g = new THREE.Group(); g.position.set(z.x, 0, z.z); scene.add(g);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 64), new THREE.MeshBasicMaterial({color: '#3cc8ff', transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false}));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; g.add(ring);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({transparent: true, depthTest: false, toneMapped: false}));
      sprite.position.y = 2.05; sprite.scale.set(1.1, 0.5, 1); sprite.renderOrder = 10; g.add(sprite);
      return {g, ring, sprite, text: ''};
    });
    const syncZones = () => zones.forEach((o, i) => {
      const opt = optionsRef.current[i]; o.g.visible = !!opt;
      if (opt && o.text !== opt) { o.text = opt; o.sprite.material.map?.dispose(); o.sprite.material.map = label(opt.toUpperCase(), ZONES[i].label); o.sprite.material.needsUpdate = true; }
    });

    // Flèches de guidage au sol (vers la destination choisie seulement : elles n'indiquent jamais la bonne réponse).
    const chev = new THREE.Shape(); chev.moveTo(-0.26, -0.1); chev.lineTo(0, 0.13); chev.lineTo(0.26, -0.1); chev.lineTo(0.26, -0.21); chev.lineTo(0, 0.02); chev.lineTo(-0.26, -0.21);
    const MAXC = 40, chevrons = new THREE.InstancedMesh(new THREE.ShapeGeometry(chev), new THREE.MeshBasicMaterial({color: '#6fe3ff', transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false}), MAXC);
    chevrons.count = 0; chevrons.renderOrder = 5; scene.add(chevrons);

    // Personnages Rocketbox.
    const mixers: THREE.AnimationMixer[] = [];
    const clips = new Map<string, Promise<THREE.AnimationClip>>();
    const anim = (g: string, k: string) => {
      const id = `${g}_${k}`;
      if (!clips.has(id)) clips.set(id, gltf(`${base}anims/${id}.glb`).then(x => { const c = x.animations[0]; c.tracks = c.tracks.filter(t => !/Footsteps|MotionExtraction/.test(t.name)); return c; }));
      return clips.get(id)!;
    };
    const avatar = async (id: string, g: string, x: number, z: number, ry: number, k: string, shadow = 0) => {
      const [a, clip] = await Promise.all([gltf(`${base}avatars/${id}.glb`), anim(g, k)]);
      const o = a.scene; o.position.set(x, 0, z); o.rotation.y = ry;
      o.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; (m.material as THREE.MeshStandardMaterial).envMapIntensity = 1.6; } });
      if (shadow) shadowOf(o, shadow);
      await renderer.compileAsync(o, camera, scene).catch(() => {});   // shaders prêts avant l'apparition : pas d'à-coup
      if (!disposed) scene.add(o);
      const mx = new THREE.AnimationMixer(o);
      const act = mx.clipAction(clip); act.play(); act.time = Math.random() * clip.duration;
      // Sur téléphone, les figurants gardent une pose fixe : seule l'animation du joueur est calculée.
      if (!touch || id === 'player') mixers.push(mx); else mx.update(0);
      return {o, mx, act};
    };
    const player = {pos: {x: LAYOUT.start.x, z: LAYOUT.start.z} as V2, yaw: LAYOUT.start.yaw, obj: null as THREE.Object3D | null,
      act: {} as Record<string, THREE.AnimationAction>, cur: 'idle', route: [] as V2[], stuck: 0};
    let camYaw = LAYOUT.start.yaw, manual = 0;
    Promise.all([decor, (async () => {
      const p = await avatar('player', 'm', player.pos.x, player.pos.z, player.yaw, 'idle', 1.0); p.act.time = 0;
      const [w, r] = await Promise.all([anim('m', 'walk'), anim('m', 'run')]);
      player.obj = p.o; player.act = {idle: p.act, walk: p.mx.clipAction(w), run: p.mx.clipAction(r)};
    })()]).then(() => {
      if (disposed) return;
      setStatus('ready');
      const staff: [string, string][] = [['staff_f1', 'f'], ['staff_m1', 'm'], ['staff_f2', 'f'], ['staff_m4', 'm']];
      // Figurants chargés un par un (pas de gros à-coup pendant qu'on joue).
      const pts: [string, string, number, number][] = [['patient_f1', 'f', 0, 1], ['patient_m6', 'm', 0, 4], ['patient_f12', 'f', 1, 0], ['patient_m8', 'm', 1, 3]];
      (async () => {
        for (const [i, b] of LAYOUT.booths.entries()) { if (disposed) return; await avatar(staff[i][0], staff[i][1], b.x + 0.05, R.z0 + LAYOUT.staffChairDz + 0.05, 0, 'sit_desk').catch(() => {}); }
        for (const [id, g, ri, si] of pts) { if (disposed) return; const row = LAYOUT.chairRows[ri]; await avatar(id, g, row.x0 + si * LAYOUT.chairStep, row.z + 0.04, Math.PI, 'sit_wait').catch(() => {}); }
      })();
    }).catch(() => { if (!disposed) setStatus('error'); });

    const setRoute = (to: V2) => { player.route = findPath(player.pos, to) as V2[]; player.stuck = 0; };
    routeTo.current = i => setRoute(ZONES[i]);
    resetRef.current = () => { player.pos = {x: LAYOUT.start.x, z: LAYOUT.start.z}; player.yaw = LAYOUT.start.yaw; camYaw = player.yaw; player.route = []; };

    // Clavier.
    const keyDir: Record<string, [number, number]> = {arrowup: [0, 1], w: [0, 1], z: [0, 1], arrowdown: [0, -1], s: [0, -1], arrowleft: [-1, 0], a: [-1, 0], q: [-1, 0], arrowright: [1, 0], d: [1, 0]};
    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if (k in keyDir || k === 'shift') { e.preventDefault(); input.current.keys.add(k); }
      if ((k === 'e' || k === 'enter') && nearRef.current >= 0 && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); interactRef.current(); }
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
        ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(floor, hit)) setRoute({x: hit.x, z: hit.z});
      }
      drag = null;
    };
    canvas.addEventListener('pointerdown', pd); canvas.addEventListener('pointermove', pm); canvas.addEventListener('pointerup', pu); canvas.addEventListener('pointercancel', pu);

    const play = (n: string) => { if (player.cur === n || !player.act[n]) return; player.act[n].reset().play().crossFadeFrom(player.act[player.cur], 0.25, true); player.cur = n; };
    const fields: (Map<string, number> | null)[] = ZONES.map(() => null);
    ZONES.forEach((z, i) => setTimeout(() => { if (!disposed) fields[i] = distanceField(z); }, 400 + i * 150));
    const clock = new THREE.Clock(), dummy = new THREE.Object3D(), look = new THREE.Vector3(), camPos = new THREE.Vector3();
    let boom = camera.aspect < 1 ? 3.7 : 3.0, avg = 1 / 60, first = true, distT = 0, stepPhase = -1, tDbg = 0, slow = 0, smoothSpeed = 0;
    // La caméra ne passe jamais à travers les rideaux (seuls obstacles plus hauts qu'elle).
    const TALL = OBSTACLES.filter(o => o.tag === 'cloison');
    const camFree = (x: number, z: number, curtainsOnly = false) => (curtainsOnly || (x > R.x0 + 0.2 && x < R.x1 - 0.2 && z > R.z0 + 0.2 && z < R.z1 - 0.2)) && !TALL.some(o => x > o.x0 - 0.15 && x < o.x1 + 0.15 && z > o.z0 - 0.15 && z < o.z1 + 0.15);
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const raw = clock.getDelta(), dt = Math.min(raw, 1 / 20), t = clock.elapsedTime;
      // Résolution adaptative : si le téléphone peine, on baisse un peu la définition plutôt que les images/seconde.
      if (touch) { slow = raw > 0.04 ? slow + 1 : Math.max(0, slow - 1); if (slow > 40 && pr > 0.75) { pr = Math.max(0.75, pr - 0.1); renderer.setPixelRatio(pr); resize(); slow = 0; } }
      avg += (raw - avg) * 0.05;
      syncZones();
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
      if (ml > 0.01) {
        const sp = (running ? RUN : WALK) * Math.min(1, ml) * dt;
        const next = moveWithCollisions(player.pos, (mx / ml) * sp, (mz / ml) * sp);
        speed = Math.hypot(next.x - player.pos.x, next.z - player.pos.z) / dt;
        if (speed < 0.05 && player.route.length && (player.stuck += dt) > 0.4) player.route = [];
        player.pos = next;
        let d = Math.atan2(mx, mz) - player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); player.yaw += d * Math.min(1, dt * 10);
        if (manual <= 0 && (len < 0.05 || fy > -0.3)) { let c = player.yaw - camYaw; c = Math.atan2(Math.sin(c), Math.cos(c)); camYaw += c * Math.min(1, dt * 1.5); }
      }
      manual = Math.max(0, manual - dt);
      // Vitesse lissée + seuils différents à l'arrêt et en marche : plus de clignotement marche/arrêt contre un meuble.
      smoothSpeed += (speed - smoothSpeed) * Math.min(1, dt * 10);
      play(smoothSpeed > 2.4 ? 'run' : smoothSpeed > (player.cur === 'idle' ? 0.35 : 0.12) ? 'walk' : 'idle');
      if (player.act.walk) player.act.walk.timeScale = Math.max(0.6, smoothSpeed / WALK);
      if (player.act.run) player.act.run.timeScale = Math.max(0.7, smoothSpeed / RUN);
      if (player.obj) { player.obj.position.set(player.pos.x, 0, player.pos.z); player.obj.rotation.y = player.yaw; }
      for (const m of mixers) m.update(dt);
      const a = player.act[player.cur];
      if (a && player.cur !== 'idle') {
        const ph = (a.time % a.getClip().duration) / a.getClip().duration;
        if (stepPhase >= 0 && ((stepPhase < 0.1 && ph >= 0.1) || (stepPhase < 0.6 && ph >= 0.6))) sfxRef.current('step', player.cur === 'run' ? 0.38 : 0.26, 0.9 + Math.random() * 0.2);
        stepPhase = ph;
      } else stepPhase = -1;

      const ni = nearestZone(player.pos, optionsRef.current.length);
      if (ni !== nearRef.current) { if (ni >= 0) { sfxRef.current('ui', 0.5, 1.1); try { navigator.vibrate?.(12); } catch { /* */ } } nearRef.current = ni; setNear(ni); }
      zones.forEach((o, i) => { (o.ring.material as THREE.MeshBasicMaterial).opacity = i === ni ? 1 : 0.55 + 0.3 * (0.5 + 0.5 * Math.sin(t * 3 + i)); o.sprite.position.y = 2.05 + Math.sin(t * 2 + i) * 0.04; });
      if ((distT -= dt) <= 0) {
        distT = 0.3;
        optionsRef.current.forEach((_, i) => {
          const el = distRefs.current[i]; if (!el || !ZONES[i]) return;
          const f = fields[i], d = f ? fieldDistance(f, player.pos) : null;
          el.textContent = `${Math.round(d ?? Math.hypot(player.pos.x - ZONES[i].x, player.pos.z - ZONES[i].z))} m`;
        });
      }
      if (player.route.length) {
        const pts = [player.pos, ...player.route]; let c = 0, off = (t * 1.2) % 0.7;
        for (let s = 0; s < pts.length - 1 && c < MAXC; s++) {
          const p0 = pts[s], p1 = pts[s + 1], L = Math.hypot(p1.x - p0.x, p1.z - p0.z), yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          for (let d = s === 0 ? 0.8 + off : off; d < L && c < MAXC; d += 0.7) {
            dummy.position.set(p0.x + ((p1.x - p0.x) * d) / L, 0.015, p0.z + ((p1.z - p0.z) * d) / L);
            dummy.rotation.set(-Math.PI / 2, yaw + Math.PI, 0, 'YXZ'); dummy.updateMatrix(); chevrons.setMatrixAt(c++, dummy.matrix);
          }
          off = 0;
        }
        chevrons.count = c; chevrons.instanceMatrix.needsUpdate = true;
      } else chevrons.count = 0;

      const dist = camera.aspect < 1 ? 3.7 : 3.0;
      // Caméra : jamais dans un mur (elle glisse le long), raccourcie seulement derrière un rideau,
      // et le recul change en douceur (rapprochement rapide, éloignement lent) : plus de sauts.
      let want = dist;
      for (let d = 0.3; d <= dist; d += 0.05) if (!camFree(player.pos.x - Math.sin(camYaw) * d, player.pos.z - Math.cos(camYaw) * d, true)) { want = Math.max(0.7, d - 0.2); break; }
      boom += (want - boom) * (1 - Math.exp(-dt * (want < boom ? 14 : 3)));
      camPos.set(player.pos.x - Math.sin(camYaw) * boom, 1.85, player.pos.z - Math.cos(camYaw) * boom);
      camPos.x = Math.max(R.x0 + 0.25, Math.min(R.x1 - 0.25, camPos.x)); camPos.z = Math.max(R.z0 + 0.25, Math.min(R.z1 - 0.25, camPos.z));
      // Dos au mur : la caméra monte au lieu de coller au personnage.
      camPos.y = Math.min(2.8, 1.85 + Math.max(0, boom - Math.hypot(camPos.x - player.pos.x, camPos.z - player.pos.z)) * 0.55);
      if (first) { camera.position.copy(camPos); first = false; } else camera.position.lerp(camPos, 1 - Math.exp(-dt * 10));
      look.set(player.pos.x + Math.sin(camYaw) * 3, 1.2, player.pos.z + Math.cos(camYaw) * 3); camera.lookAt(look);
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

  const interact = () => {
    const i = nearRef.current, opts = optionsRef.current;
    if (i < 0 || i >= opts.length) return;
    sfx('confirm', 0.7); buzz(25); setFlash(f => f + 1);
    onAnswer(opts[i]); resetRef.current();
  };
  const interactRef = useRef(interact); interactRef.current = interact;

  // Joystick flottant : il apparaît sous le pouce, dans la moitié gauche basse de la scène.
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

  const debug = typeof location !== 'undefined' && location.search.includes('debug');
  return <section className="c3d">
    <div ref={stageRef} className="c3d-stage" onPointerDownCapture={unlockAudio} aria-label="Clinique 3D — déplace-toi jusqu'au poste qui correspond à ta réponse">
      <div className="c3d-chips">
        {options.slice(0, ZONES.length).map((o, i) =>
          <button key={o} className={'c3d-chip' + (near === i ? ' active' : '')} onClick={() => { sfx('ui', 0.5); buzz(8); routeTo.current(i); }}>
            <span className="pin" aria-hidden>⌖</span><b>{ZONES[i].label} · {o.toUpperCase()}</b><span ref={el => { distRefs.current[i] = el; }} className="dist">…</span>
          </button>)}
      </div>
      <div className="c3d-tools">
        {debug && <span ref={debugRef} className="c3d-q">mesure…</span>}
        <button className="c3d-mute" aria-pressed={muted} aria-label={muted ? 'Activer le son' : 'Couper le son'} onClick={() => setMuted(m => !m)}>{muted ? '🔇' : '🔊'}</button>
      </div>
      <div className="c3d-joyzone" onPointerDown={joyStart} aria-hidden/>
      <div ref={joyRef} className="c3d-joy" aria-label="Joystick de déplacement"><div ref={knobRef} className="knob"/></div>
      {flash > 0 && <div key={flash} className="c3d-flash" aria-hidden/>}
      <div className="c3d-actions">
        {near >= 0 && <button className="c3d-act" onClick={interact}>Interagir<small>{ZONES[near].label} · {options[near]?.toUpperCase()}</small></button>}
        <button className="c3d-run" aria-label="Courir (maintenir)"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); input.current.run = true; }}
          onPointerUp={() => { input.current.run = false; }} onPointerCancel={() => { input.current.run = false; }}>
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="14" cy="4" r="2"/><path d="M8 21l3-6 3 3v3M6 12l3-4 4 1 3 4 3 1M11 15l1-5"/></svg>
        </button>
      </div>
      {status !== 'ready' && <div className="c3d-loading" role="status">{status === 'loading' ? `Chargement de la clinique… ${Math.round(progress * 100)} %` : 'La 3D n’a pas pu démarrer sur cet appareil. Utilise le mode 2,5D ou les boutons de réponse.'}</div>}
    </div>
    <p className="c3d-hint">{near >= 0 ? `Tu es au ${ZONES[near].label} : appuie sur Interagir (ou E) pour répondre « ${options[near]} ».` : 'Joystick ou flèches/ZQSD pour marcher, glisse pour tourner la caméra, touche le sol ou une destination pour y aller.'}</p>
  </section>;
}
