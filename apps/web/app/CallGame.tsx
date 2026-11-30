'use client';
import {useEffect, useMemo, useRef, useState} from 'react';
import {CHAP, DEMANDES as DEM, questionsPour, conclusionsPour, journee, estJuste, MAX_PATIENCE} from '../../../training/chapitres/appels.mjs';
import {CHAPITRES} from '../../../training/chapitres/index.mjs';
import {rng} from '../../../training/chapitres/rougeole.mjs';

// Quérix · simulation d'appels en dialogue.
// Journées de travail (une nouvelle règle par jour, façon Papers, Please), appels en conversation,
// patience de l'appelant, leçon immédiate à chaque erreur, répétition espacée des chapitres ratés.

type Cas = Record<string, any>;
type Ligne = {qui: 'appelant' | 'agent' | 'dossier' | 'info' | 'erreur' | 'ok'; texte: string};
type Option = {texte: string; juste: boolean; lecon?: string; id?: string};
type Etape = {titre: string; question: (c: Cas) => string; choix: {id: string; label: string}[]; juste: (c: Cas) => string; fin: (id: string) => {verdict: string; texte: string} | null; pourquoi: (c: Cas) => string};
type Save = {jour: number; etoiles: Record<number, number>; rappels: string[]};
const KEY = 'querix.appels';
const DEMANDES = DEM as Record<string, (string[] | null)[]>;
type Jour = {nouveau: string; appels: {code: string; cas: Cas; revision?: boolean}[]};
const lire = (): Save => { try { return {jour: 1, etoiles: {}, rappels: [], ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch { return {jour: 1, etoiles: {}, rappels: []}; } };
const COULEURS = ['#e2674f', '#2f63c4', '#3aa6a0', '#9b59b6', '#f2b134', '#5aa364', '#d6597a'];

export function lireProgression() { return lire(); }

export default function CallGame({pratique, onFinPratique}: {pratique?: string; onFinPratique?: () => void}) {
  const [save, setSave] = useState<Save>({jour: 1, etoiles: {}, rappels: []});
  const [jour, setJour] = useState<number | null>(null);
  useEffect(() => setSave(lire()), []);
  const ecrire = (s: Save) => { setSave(s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* */ } };

  if (pratique) return <div className="cg-full"><button className="cg-quit" aria-label="Quitter l’entraînement" onClick={onFinPratique}>✕</button><Journee jour={0} code={pratique} rappels={[]} onFin={(_e, rates) => {
    ecrire({...save, rappels: [...new Set([...rates, ...save.rappels.filter(c => c !== pratique)])].slice(0, 6)}); onFinPratique?.();
  }}/></div>;
  if (jour) return <div className="cg-full"><button className="cg-quit" aria-label="Quitter la journée" onClick={() => setJour(null)}>✕</button><Journee jour={jour} rappels={save.rappels} onFin={(etoiles, rates) => {
    const rappels = [...new Set([...rates, ...save.rappels.filter(c => !rates.includes(c))])].slice(0, 6);
    ecrire({jour: Math.max(save.jour, Math.min(15, jour + 1)), etoiles: {...save.etoiles, [jour]: Math.max(etoiles, save.etoiles[jour] || 0)}, rappels});
    setJour(null);
  }}/></div>;

  return <section className="cg-hub">
    <h2>☎️ Ton quart de travail</h2>
    <p>Chaque journée ajoute un type d’appel. Pose les bonnes questions, dans l’ordre du protocole, puis décide. Les appels ratés reviennent les jours suivants.</p>
    <div className="cg-days">{CHAPITRES.map((c, i) => {
      const d = i + 1, ouvert = d <= save.jour, n = save.etoiles[d] || 0;
      return <button key={c.code} className={'cg-day' + (ouvert ? ' open' : '') + (d === save.jour ? ' now' : '')} disabled={!ouvert} onClick={() => setJour(d)}>
        <small>Jour {d}</small><b>{c.titre}</b><i>{ouvert ? '★'.repeat(n) + '☆'.repeat(3 - n) : '🔒'}</i>
      </button>;
    })}</div>
    {save.rappels.length > 0 && <p className="cg-rappel">🔁 À revoir : {save.rappels.map(c => CHAP[c].meta.titre).join(', ')}</p>}
  </section>;
}

function Journee({jour, code, rappels, onFin}: {jour: number; code?: string; rappels: string[]; onFin: (etoiles: number, rates: string[]) => void}) {
  const [seed] = useState(() => Math.floor(Math.random() * 1e9));
  const j = useMemo(() => (code ? {nouveau: code, appels: CHAP[code].serie(seed, 3).map((cas: Cas) => ({code, cas}))} : journee(jour, seed, rappels)) as Jour, [jour, code, seed, rappels]);
  const [i, setI] = useState(-1);
  const [bilan, setBilan] = useState<{fautes: number; code: string}[]>([]);
  const meta = CHAP[j.nouveau].meta;
  if (i === -1) return <section className="cg-brief">
    <small>{code ? 'Entraînement' : `Jour ${jour} · Nouvelle consigne`}</small>
    <h2>{meta.titre}</h2>
    <p><b>Le but :</b> {meta.but}</p>
    <p className="cg-note">Appelants fictifs. Règles tirées des aide-mémoires ; au vrai travail, en cas de doute : chef d’équipe.</p>
    <p>{j.appels.length} appels aujourd’hui{j.appels.some(a => a.revision) ? ', dont des révisions' : ''}.</p>
    <button className="qg-main" onClick={() => setI(0)}>Commencer la journée</button>
  </section>;
  if (i >= j.appels.length) {
    const fautes = bilan.reduce((s, b) => s + b.fautes, 0), etoiles = fautes === 0 ? 3 : fautes <= 3 ? 2 : 1;
    const rates = [...new Set(bilan.filter(b => b.fautes > 0).map(b => b.code))];
    return <section className="cg-brief">
      <small>{code ? 'Fin de l’entraînement' : `Fin du jour ${jour}`}</small><h2>{j.appels.length} appels · {fautes} erreur{fautes > 1 ? 's' : ''}</h2>
      <p className="qg-stars">{'★'.repeat(etoiles)}{'☆'.repeat(3 - etoiles)}</p>
      {rates.length > 0 && <p>🔁 Ces appels reviendront en révision : {rates.map(c => CHAP[c].meta.titre).join(', ')}.</p>}
      <button className="qg-main" onClick={() => onFin(etoiles, rates)}>{!code && jour < 15 ? 'Journée suivante débloquée' : 'Terminer'}</button>
    </section>;
  }
  const a = j.appels[i];
  return <Appel key={i} code={a.code} cas={a.cas} revision={!!a.revision} rang={`${code ? 'Entraînement' : `Jour ${jour}`} · appel ${i + 1}/${j.appels.length}`} seed={seed + i}
    onFin={fautes => { setBilan(b => [...b, {fautes, code: a.code}]); setI(i + 1); }}/>;
}

function Appel({code, cas: c, revision, rang, seed, onFin}: {code: string; cas: Cas; revision: boolean; rang: string; seed: number; onFin: (fautes: number) => void}) {
  const k = CHAP[code], etapes = k.etapes as Etape[], r = useMemo(() => rng(seed), [seed]);
  const [decroche, setDecroche] = useState(false);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [si, setSi] = useState(0);
  const [mode, setMode] = useState<'question' | 'decision' | 'conclusion' | 'fini'>('question');
  const [patience, setPatience] = useState(MAX_PATIENCE);
  const [fautes, setFautes] = useState(0);
  const [lecons, setLecons] = useState<string[]>([]);
  const [fin, setFin] = useState<{verdict: string; texte: string} | null>(null);
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => { log.current?.scrollTo({top: log.current.scrollHeight, behavior: 'smooth'}); }, [lignes, mode]);
  const dire = (...l: Ligne[]) => setLignes(x => [...x, ...l]);
  const nom = c.prenom as string, couleur = COULEURS[nom.length % COULEURS.length];

  // Entrée dans une étape : question à choisir, ou décision directe si le protocole ne demande rien à l'appelant.
  const entrer = (i: number) => { setSi(i); setMode(DEMANDES[code][i] ? 'question' : 'decision'); if (!DEMANDES[code][i]) dire({qui: 'info', texte: etapes[i].question(c)}); };
  const erreur = (lecon: string) => { setFautes(f => f + 1); setPatience(p => Math.max(0, p - 1)); setLecons(l => [...l, lecon]); dire({qui: 'erreur', texte: lecon}); };
  const opts: Option[] = useMemo(() => {
    if (mode === 'question') return questionsPour(code, si, r) || [];
    if (mode === 'decision') return etapes[si].choix.map(ch => ({texte: ch.label, juste: estJuste(etapes[si], c, ch.id), id: ch.id, lecon: etapes[si].pourquoi(c)}));
    if (mode === 'conclusion') return conclusionsPour(code, r);
    return [];
  }, [mode, si, code, c, r, etapes]);

  const choisir = (o: Option) => {
    if (mode === 'question') {
      dire({qui: 'agent', texte: o.texte});
      if (!o.juste) { dire({qui: 'appelant', texte: 'Euh… pourquoi vous me demandez ça ?'}); erreur(o.lecon!); return; }
      const [source] = DEMANDES[code][si]!;
      dire(source === 'dossier' ? {qui: 'dossier', texte: etapes[si].question(c)} : {qui: 'appelant', texte: etapes[si].question(c)});
      setMode('decision'); return;
    }
    if (mode === 'decision') {
      if (!o.juste) { dire({qui: 'agent', texte: `(Je choisis : ${o.texte})`}); erreur(o.lecon!); return; }
      dire({qui: 'ok', texte: `✔ ${o.texte}`});
      const f = etapes[si].fin(o.id!);
      if (!f) { entrer(si + 1); return; }
      setFin(f);
      if (f.verdict === 'GO') { setMode('conclusion'); dire({qui: 'info', texte: 'Le rendez-vous est réservé. Comment conclus-tu l’appel ?'}); }
      else { dire({qui: 'agent', texte: f.texte}, {qui: 'appelant', texte: 'D’accord, merci de votre aide.'}); setMode('fini'); }
      return;
    }
    if (mode === 'conclusion') {
      dire({qui: 'agent', texte: o.texte});
      if (!o.juste) { erreur(o.lecon!); return; }
      dire({qui: 'appelant', texte: 'Parfait, merci beaucoup !'}); setMode('fini');
    }
  };
  if (typeof window !== 'undefined' && location.search.includes('debug')) (window as unknown as {__qxCall: unknown}).__qxCall = {decroche, mode, juste: opts.find(o => o.juste)?.texte, faux: opts.find(o => !o.juste)?.texte};

  const sec = Math.floor((now - t0) / 1000), duree = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  const titreAction = {question: 'Que demandes-tu ?', decision: 'Que fais-tu ?', conclusion: 'Que dis-tu pour conclure ?', fini: ''}[mode];

  if (!decroche) return <section className="cg-phone ring">
    <small>{rang}{revision ? ' · révision' : ''}</small>
    <div className="cg-avatar big" style={{background: couleur}}>{nom[0]}</div>
    <h3>Appel entrant…</h3><p>{k.meta.titre}</p>
    <button className="cg-answer" onClick={() => { setDecroche(true); dire({qui: 'agent', texte: 'Centrale de rendez-vous, bonjour ! Comment puis-je vous aider ?'}, {qui: 'appelant', texte: k.presentation(c)}); entrer(0); }}>📞 Décrocher</button>
  </section>;

  return <section className="cg-phone">
    <header className="cg-bar">
      <div className="cg-avatar" style={{background: couleur}}>{nom[0]}</div>
      <div><b>{nom}</b><small>{k.meta.titre} · {rang}</small></div>
      <div className="cg-meta"><span aria-label={`Patience ${patience} sur ${MAX_PATIENCE}`}>{'❤️'.repeat(patience)}{'🤍'.repeat(MAX_PATIENCE - patience)}</span><small>⏱ {duree}</small></div>
    </header>
    <ol className="cg-steps">{etapes.map((e, i) => <li key={e.titre} className={i < si || mode === 'fini' ? 'done' : i === si ? 'now' : ''}>{e.titre}</li>)}</ol>
    <div className="cg-log" ref={log} aria-live="polite">{lignes.map((l, i) => <p key={i} className={'cg-' + l.qui}>{l.qui === 'dossier' ? '📋 ' : l.qui === 'info' ? 'ℹ️ ' : l.qui === 'erreur' ? '⚠️ ' : ''}{l.texte}</p>)}</div>
    {mode !== 'fini' ? <div className="cg-actions"><small>{titreAction}</small>{opts.map((o, i) => <button key={o.texte} onClick={() => choisir(o)}><b>{i + 1}</b>{o.texte}</button>)}</div> :
      <div className="cg-actions done">
        {fin?.verdict === 'GO' && <div className="qg-rdv"><b>🗓️ Rendez-vous</b><dl><dt>Module</dt><dd>{k.rdv.module}</dd><dt>Service</dt><dd>{k.rdv.service}</dd><dt>Lieux</dt><dd>{k.rdv.lieux}</dd></dl></div>}
        <p className="cg-score">{fautes === 0 ? '⭐ Appel parfait' : `${fautes} erreur${fautes > 1 ? 's' : ''} : relis les leçons ci-dessus`} · {duree}</p>
        <button className="qg-main" onClick={() => onFin(fautes)}>Appel suivant</button>
      </div>}
  </section>;
}

export function Progression() {
  const [s, setS] = useState<Save | null>(null);
  useEffect(() => setS(lire()), []);
  if (!s) return null;
  const total = Object.values(s.etoiles).reduce((a, b) => a + b, 0), faits = Object.keys(s.etoiles).length;
  return <section className="bib">
    <p><b>{faits}/15</b> journées terminées · <b>{total}/45</b> étoiles</p>
    <div className="bib-list">{CHAPITRES.map((c, i) => <div key={c.code} className="prog-row"><b>{i + 1}</b><span>{c.titre}</span><i>{i + 1 <= s.jour ? '★'.repeat(s.etoiles[i + 1] || 0) + '☆'.repeat(3 - (s.etoiles[i + 1] || 0)) : '🔒'}</i></div>)}</div>
    {s.rappels.length > 0 && <p className="cg-rappel">🔁 À revoir : {s.rappels.map(c => CHAP[c].meta.titre).join(', ')}</p>}
  </section>;
}

export function Repertoire() {
  return <section className="bib"><p>Les rendez-vous à réserver, chapitre par chapitre.</p>
    <div className="bib-list">{CHAPITRES.map(c => { const r = CHAP[c.code].rdv as {module: string; service: string; lieux: string}; return <div key={c.code} className="rep-row"><b>{c.num}. {c.titre}</b><span>{r.module}</span><span>{r.service}</span><small>{r.lieux}</small></div>; })}</div>
    <p className="cg-note">Fictif et à valider avec le chef d’équipe.</p></section>;
}

export function Profil() {
  const [s, setS] = useState<Save | null>(null);
  const [nom, setNom] = useState('');
  useEffect(() => { setS(lire()); try { setNom(localStorage.getItem('querix.nom') || ''); } catch { /* */ } }, []);
  if (!s) return null;
  const etoiles = Object.values(s.etoiles).reduce((a, b) => a + b, 0), niveau = etoiles >= 40 ? 'Agent confirmé' : etoiles >= 20 ? 'Agent autonome' : etoiles >= 6 ? 'Agent en formation' : 'Nouvel agent';
  return <section className="bib">
    <label className="prof-nom">Ton prénom<input value={nom} placeholder="Ex. : Alex" onChange={e => { setNom(e.target.value); try { localStorage.setItem('querix.nom', e.target.value); } catch { /* */ } }}/></label>
    <div className="prog-row"><span>Niveau</span><i>{niveau}</i></div>
    <div className="prog-row"><span>Journée atteinte</span><i>{s.jour}/15</i></div>
    <div className="prog-row"><span>Étoiles</span><i>{etoiles}/45</i></div>
    <button onClick={() => { if (confirm('Effacer toute ta progression ?')) { localStorage.removeItem(KEY); setS(lire()); } }}>Recommencer à zéro</button>
    <p className="cg-note">Ta progression reste sur cet appareil seulement.</p>
  </section>;
}

export function Notifications() {
  const [s, setS] = useState<Save | null>(null);
  useEffect(() => setS(lire()), []);
  if (!s) return null;
  const items: string[] = [];
  if (s.jour <= 15 && !s.etoiles[s.jour]) items.push(`☎️ Journée ${s.jour} prête : ${CHAPITRES[s.jour - 1].titre}.`);
  s.rappels.forEach(c => items.push(`🔁 À revoir : ${CHAP[c].meta.titre} (erreurs lors du dernier appel).`));
  if (Object.keys(s.etoiles).length === 15) items.push('🏆 Les 15 journées sont terminées. Bravo !');
  return <section className="bib">{items.length ? <div className="bib-list">{items.map(t => <div key={t} className="prog-row"><span>{t}</span></div>)}</div> : <p>Aucune notification.</p>}</section>;
}
