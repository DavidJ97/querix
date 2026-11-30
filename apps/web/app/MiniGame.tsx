'use client';
import {useMemo, useState, type ReactNode} from 'react';
import {CH, serieDe, estJuste} from '../../../training/chapitres/autres.mjs';
import {CHAPITRES} from '../../../training/chapitres/index.mjs';

// Jeux des chapitres 2 à 15 : même boucle (appel simulé → étapes → verdict → bilan),
// mais chaque chapitre a sa scène et sa mécanique signature (ligne du temps, carnet, balance, échelles…).

type Cas = Record<string, any>;
type Choix = {id: string; label: string};
type Etape = {titre: string; question: (c: Cas) => string; choix: Choix[]; juste: (c: Cas) => string; fin: (id: string) => {verdict: string; texte: string} | null; pourquoi: (c: Cas) => string; [k: string]: unknown};
type Chapitre = {etapes: Etape[]; presentation: (c: Cas) => string; rdv: {module: string; service: string; lieux: string; consignes: string[]}};
const N = 5;
const THEME: Record<string, [string, string, string]> = {
  dc: ['#ffe3ef', '#f7a8c8', '🤰'], ve: ['#fff4d6', '#f2c14e', '🧒'], va: ['#e2ecff', '#7aa0e8', '🏙️'], tc: ['#e8f0ff', '#5b7fd6', '🪪'],
  cm: ['#eef6ff', '#bcd8f5', '❄️'], vb: ['#fff0f5', '#f3a6c0', '👶'], zo: ['#eafbe9', '#7cc576', '🐍'], pr: ['#f3ecff', '#a98ae0', '🧪'],
  sa: ['#fff1e6', '#f0a36b', '🚪'], cv: ['#e9f7f8', '#5fc0c8', '🚆'], cr: ['#e5f6ff', '#5fb3e6', '🛶'], vp: ['#fdeef7', '#e48ac0', '📅'],
  ch: ['#ecfff5', '#4fcf8f', '🏁'], tp: ['#fff6e5', '#f0b04a', '🚂'],
};

// ------------------------------------------------------------ mécaniques signatures (SVG)
function Signature({e, c, code, pos}: {e: Etape; c: Cas; code: string; pos: number}): ReactNode {
  if (e.ligneTemps) { // dcaT : la grossesse sur une ligne du temps de 40 semaines
    const x = (w: number) => 20 + (w / 40) * 360;
    return <svg viewBox="0 0 400 110" className="mg-svg" aria-label={`${c.semaines} semaines de grossesse`}>
      <rect x="20" y="40" width="360" height="26" rx="13" fill="#fff" stroke="#e7a3c0"/>
      <rect x={x(26)} y="40" width={x(32) - x(26)} height="26" fill="#7fe09c"/><rect x={x(33)} y="40" width={x(40) - x(33)} height="26" fill="#f6c36b"/>
      {[0, 13, 26, 32, 40].map(w => <text key={w} x={x(w)} y="86" textAnchor="middle" fontSize="12" fill="#6b3651">{w} sem.</text>)}
      <g transform={`translate(${x(Math.min(40, c.semaines))},34)`}><path d="M0 0 l-9 -14 h18z" fill="#c2185b"/><text y="-18" textAnchor="middle" fontSize="13" fontWeight="800" fill="#c2185b">{c.semaines}</text></g>
      <text x={(x(26) + x(32)) / 2} y="58" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0d5c2a">fenêtre</text>
    </svg>;
  }
  if (e.carnet) { // enfants : le carnet comparé au registre
    const vac = ['DCaT-Polio-Hib', 'Pneumocoque', 'RRO-Var', 'Hépatite B', 'Méningocoque'];
    const ok = (i: number) => c.registre === 'complet' || (c.registre === 'manque' && i !== 2);
    return <div className="mg-carnet"><b>Registre SI-PMI · {c.prenom}</b>{vac.map((v, i) => <span key={v} className={ok(i) ? 'ok' : 'no'}>{ok(i) ? '✓' : '—'} {v}</span>)}{c.registre === 'hors' && <em>🌍 Carnet étranger chez les parents</em>}</div>;
  }
  if (e.balance) { // VRS bébés : la balance de la pouponnière
    const a = Math.min(1, c.poids / 12) * 160 - 80;
    return <svg viewBox="0 0 400 130" className="mg-svg" aria-label={`${c.poids} kg, ${c.mois} mois au 30 septembre`}>
      <rect x="110" y="88" width="180" height="26" rx="10" fill="#f3a6c0"/><circle cx="200" cy="70" r="40" fill="#fff" stroke="#f3a6c0" strokeWidth="4"/>
      <line x1="200" y1="70" x2={200 + 32 * Math.sin(a * Math.PI / 180)} y2={70 - 32 * Math.cos(a * Math.PI / 180)} stroke="#c2185b" strokeWidth="4" strokeLinecap="round"/>
      <text x="200" y="106" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff">{c.poids.toFixed(1).replace('.', ',')} kg</text>
      <rect x="300" y="20" width="90" height="62" rx="10" fill="#fff" stroke="#f3a6c0"/><text x="345" y="44" textAnchor="middle" fontSize="11" fill="#6b3651">au 30 sept. 2026</text><text x="345" y="70" textAnchor="middle" fontSize="20" fontWeight="900" fill="#c2185b">{c.mois} mois</text>
    </svg>;
  }
  if (e.echelle) { // zona : serpents et échelles (pos = progression du joueur)
    return <svg viewBox="0 0 400 140" className="mg-svg" aria-label="Plateau serpents et échelles">
      {Array.from({length: 10}, (_, i) => <g key={i}><rect x={10 + i * 38} y="40" width="34" height="34" rx="6" fill={i % 2 ? '#d6f5d2' : '#fff'} stroke="#7cc576"/><text x={27 + i * 38} y="62" textAnchor="middle" fontSize="11" fill="#2d6b28">{i + 1}</text></g>)}
      <path d="M48 40 Q90 0 124 40" stroke="#b5651d" strokeWidth="5" fill="none"/><path d="M276 74 q20 40 -60 30" stroke="#3fa34d" strokeWidth="7" fill="none" strokeLinecap="round"/>
      <circle cx={27 + Math.min(9, pos) * 38} cy="57" r="11" fill="#1f5fc0" stroke="#fff" strokeWidth="3"/>
    </svg>;
  }
  if (e.horaire) return <div className="mg-clock">{['7 h 30', '8 h', '8 h 30', '9 h', '10 h 30', '14 h'].map(h => <span key={h} className={c.aJeun && ['7 h 30', '8 h', '8 h 30'].includes(h) ? 'ok' : ''}>{h}</span>)}<em>{c.aJeun ? '🧪 À jeun : avant 9 h' : '🧪 Pas de test à jeun'}</em></div>;
  if (e.portes) return <div className="mg-doors">{['Âge', 'Mal de gorge', 'Centre', 'Consigne'].map((d, i) => <span key={d} className={i < pos ? 'open' : i === pos ? 'now' : ''}>🚪<small>{d}</small></span>)}</div>;
  if (e.controle) return <div className="mg-check">{['GMF', 'Critères', 'Lieu'].map((d, i) => <span key={d} className={i < pos ? 'ok' : i === pos ? 'now' : ''}><i/>{d}</span>)}</div>;
  if (e.riviere) { const y = c.fit ?? c.colo ?? 0; return <svg viewBox="0 0 400 90" className="mg-svg" aria-label="Rivière des années"><path d="M0 50 Q100 30 200 50 T400 50" stroke="#5fb3e6" strokeWidth="26" fill="none"/>{[0, 1, 2, 3, 4, 5].map(a => <text key={a} x={30 + a * 65} y="86" textAnchor="middle" fontSize="11" fill="#1d5f86">{a} an{a > 1 ? 's' : ''}</text>)}<text x={30 + Math.min(5, y) * 65} y="48" textAnchor="middle" fontSize="24">🛶</text><text x="160" y="16" fontSize="11" fill="#1d5f86">RSOSi : 2 ans · coloscopie : 5 ans</text></svg>; }
  if (e.calendrier) return <div className="mg-cal">{['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'].map(d => <span key={d} className={d === 'Mar' ? 'mar' : ''}>{d}{d === 'Mar' && <b>🐹</b>}</span>)}</div>;
  if (e.train) return <div className="mg-train"><span>🚂</span>{e.choix.map((x, i) => <i key={x.id} style={{transform: `rotate(${(i - (e.choix.length - 1) / 2) * 14}deg)`}}/>)}</div>;
  if (e.ville) return <div className="mg-city">{['🏢 Adultes', '🧸 Enfants', '🏟️ Masse', '🌸 dcaT', '🔴 Rougeole'].map(b => <span key={b}>{b}</span>)}</div>;
  if (e.village) return <div className="mg-village">{['❄️ Grippe · COVID', '👶 VRS bébés', '🏥 Infirmière sur place'].map(b => <span key={b}>{b}</span>)}</div>;
  if (e.badge) return <div className="mg-badge"><b>🪪 Visiteur</b><span>{c.prenom}</span><small>{e.question(c)}</small></div>;
  return <div className="mg-icon">{THEME[code][2]}</div>;
}

export default function MiniGame({code, onExit}: {code: string; onExit: (etoiles: number) => void}) {
  const k = CH[code as keyof typeof CH] as unknown as Chapitre, meta = CHAPITRES.find(x => x.code === code)!;
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const cas = useMemo(() => serieDe(code, seed, N) as Cas[], [code, seed]);
  const [ci, setCi] = useState(0), [si, setSi] = useState(0), [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<'appel' | 'jeu' | 'erreur' | 'fin' | 'bilan'>('appel');
  const [msg, setMsg] = useState(''), [fin, setFin] = useState<{verdict: string; texte: string} | null>(null);
  const [fautes, setFautes] = useState(0), [fautesCas, setFautesCas] = useState(0);
  const c = cas[ci], e = k.etapes[si], [bg, accent] = THEME[code];
  if (typeof window !== 'undefined' && location.search.includes('debug')) (window as unknown as {__qxMg: unknown}).__qxMg = {phase, juste: e && e.choix.find(x => estJuste(e, c, x.id))?.label, faux: e && e.choix.find(x => !estJuste(e, c, x.id))?.label};

  const choisir = (id: string) => {
    if (!estJuste(e, c, id)) { setFautes(f => f + 1); setFautesCas(f => f + 1); setMsg(e.pourquoi(c)); setPos(p => Math.max(0, p - 1)); setPhase('erreur'); return; }
    setPos(p => p + 1);
    const f = e.fin(id); if (f) { setFin(f); setPhase('fin'); } else setSi(i => i + 1);
  };
  const suivant = () => { if (ci + 1 >= N) { setPhase('bilan'); return; } setCi(i => i + 1); setSi(0); setFin(null); setFautesCas(0); setPhase('appel'); };
  const rejouer = () => { setSeed(Math.floor(Math.random() * 1e9)); setCi(0); setSi(0); setPos(0); setFautes(0); setFautesCas(0); setFin(null); setPhase('appel'); };
  const etoiles = fautes === 0 ? 3 : fautes <= 2 ? 2 : 1;

  return <section className="mg" style={{['--mg-bg' as string]: bg, ['--mg-accent' as string]: accent}}>
    <header className="mg-top">
      <div className="tq-ribbon"><span aria-hidden>{THEME[code][2]}</span><div><b>{meta.num}. {meta.titre}</b><small>{meta.jeu} · appel {ci + 1}/{N}</small></div></div>
      <ol className="tq-steps">{k.etapes.map((x, i) => <li key={x.titre} className={i < si || phase === 'fin' ? 'done' : i === si ? 'now' : ''}>{i < si || phase === 'fin' ? '✓' : i + 1}</li>)}</ol>
    </header>
    <div className="mg-stage">
      {phase === 'jeu' && <>
        <small className="mg-step">Étape {si + 1} · {e.titre}</small>
        <Signature e={e} c={c} code={code} pos={pos}/>
        <h3 className="mg-q">{e.question(c)}</h3>
        <div className="mg-choices">{e.choix.map((x, i) => <button key={x.id} onClick={() => choisir(x.id)}><b>{i + 1}</b>{x.label}</button>)}</div>
      </>}
      {phase === 'appel' && <div className="qg-card static"><small>📞 Appel entrant · {ci + 1} / {N}</small><h3>{k.presentation(c)}</h3><button className="qg-main" onClick={() => setPhase('jeu')}>Prendre l’appel</button></div>}
      {phase === 'erreur' && <div className="qg-card static bad"><small>Pas tout à fait · {e.titre}</small><h3>{msg}</h3><button className="qg-main" onClick={() => setPhase('jeu')}>Réessayer</button></div>}
      {phase === 'fin' && fin && <div className={'qg-card static ' + (fin.verdict === 'GO' ? 'good' : 'neutral')}>
        <small>{fautesCas === 0 ? 'Parfait, sans erreur !' : `Appel terminé (${fautesCas} erreur${fautesCas > 1 ? 's' : ''})`}</small><h3>{fin.texte}</h3>
        {fin.verdict === 'GO' && <div className="qg-rdv"><b>🗓️ Récompense : rendez-vous</b><dl><dt>Module</dt><dd>{k.rdv.module}</dd><dt>Service</dt><dd>{k.rdv.service}</dd><dt>Lieux</dt><dd>{k.rdv.lieux}</dd></dl><p>À retenir : {k.rdv.consignes.join(' · ')}.</p></div>}
        <button className="qg-main" onClick={suivant}>{ci + 1 >= N ? 'Voir le bilan' : 'Appel suivant'}</button></div>}
      {phase === 'bilan' && <div className="qg-card static good"><small>Chapitre {meta.num} · {meta.titre}</small><h3>{N} appels traités · {fautes} erreur{fautes > 1 ? 's' : ''}</h3>
        <p className="qg-stars">{'★'.repeat(etoiles)}{'☆'.repeat(3 - etoiles)}</p>
        <div className="qg-row"><button onClick={rejouer}>Rejouer d’autres appels</button><button className="qg-main" onClick={() => onExit(etoiles)}>Retour aux chapitres</button></div></div>}
    </div>
  </section>;
}
