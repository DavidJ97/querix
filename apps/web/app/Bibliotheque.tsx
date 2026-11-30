'use client';
import {useMemo, useState} from 'react';
import ClinicToon from './ClinicToon';
import {CHAP, casDemo} from '../../../training/chapitres/appels.mjs';
import {CHAPITRES} from '../../../training/chapitres/index.mjs';

// Bibliothèque des 15 chapitres : une fiche à consulter + une démonstration 3D du parcours, étape par étape.
type Pas = {titre: string; question: string; choix: string; pourquoi: string};
type Demo = {cas: Record<string, unknown>; pas: Pas[]; fin: {verdict: string; texte: string}};
type Rdv = {module: string; service: string; lieux: string; consignes: string[]};

export default function Bibliotheque({initial = '', onTrain}: {initial?: string; onTrain?: (code: string) => void}) {
  const [code, setCode] = useState(initial);
  if (code) return <Fiche code={code} onBack={() => setCode('')} onTrain={onTrain}/>;
  const groupes = [...new Set(CHAPITRES.map(c => c.groupe))];
  return <section className="bib">
    <p>Les 15 chapitres à consulter. Chaque fiche montre le but, chaque étape avec sa règle, le rendez-vous à réserver, et une démonstration en 3D.</p>
    {groupes.map(g => <div key={g}><h3>{g}</h3><div className="bib-list">{CHAPITRES.filter(c => c.groupe === g).map(c =>
      <button key={c.code} onClick={() => setCode(c.code)}><b>{String(c.num).padStart(2, '0')}</b><span>{c.titre}<small>{c.but}</small></span></button>)}</div></div>)}
  </section>;
}

function Fiche({code, onBack, onTrain}: {code: string; onBack: () => void; onTrain?: (code: string) => void}) {
  const k = CHAP[code], m = k.meta, rdv = k.rdv as Rdv;
  const demo = useMemo(() => casDemo(code) as unknown as Demo, [code]);
  const [vue, setVue] = useState<'fiche' | '3d'>('fiche');
  const [i, setI] = useState(0);
  const fini = i >= demo.pas.length;
  return <section className="bib-fiche">
    <button className="bib-back" onClick={onBack}>← Bibliothèque</button>
    <small>Chapitre {m.num} · {m.groupe}</small>
    <h2>{m.titre}</h2>
    <p><b>But :</b> {m.but}</p>
    {onTrain && <button className="qg-main" onClick={() => onTrain(code)}>☎️ S’entraîner sur ce chapitre</button>}
    <div className="bib-tabs"><button className={vue === 'fiche' ? 'on' : ''} onClick={() => setVue('fiche')}>📋 Fiche</button><button className={vue === '3d' ? 'on' : ''} onClick={() => { setVue('3d'); setI(0); }}>🎮 Démonstration 3D</button></div>
    {vue === 'fiche' ? <>
      <h3>Le parcours, étape par étape</h3>
      <p className="bib-cas">Exemple : {k.presentation(demo.cas)}</p>
      <ol className="bib-steps">{demo.pas.map((p, n) => <li key={n}><b>{p.titre}</b><p>{p.question}</p><p className="bib-ok">✔ {p.choix}</p><p className="bib-why">{p.pourquoi}</p></li>)}</ol>
      <p className="bib-fin">➡️ {demo.fin.texte}</p>
      <h3>Étapes du protocole</h3>
      <ul className="bib-all">{k.etapes.map((e: {titre: string; choix: {label: string}[]}) => <li key={e.titre}><b>{e.titre}</b> : {e.choix.map(c => c.label).join(' · ')}</li>)}</ul>
      <h3>Rendez-vous</h3>
      <dl className="bib-rdv"><dt>Module</dt><dd>{rdv.module}</dd><dt>Service</dt><dd>{rdv.service}</dd><dt>Lieux</dt><dd>{rdv.lieux}</dd><dt>Consignes</dt><dd>{rdv.consignes.join(' · ')}</dd></dl>
      <p className="cg-note">Cas fictifs. Règles tirées des aide-mémoires ; en cas de doute au travail : chef d’équipe.</p>
    </> : fini ? <div className="bib-end"><h3>✅ Démonstration terminée</h3><p>{demo.fin.texte}</p><button className="qg-main" onClick={() => setI(0)}>Revoir</button></div> :
      <div className="cg-full bib-3d"><button className="cg-quit" aria-label="Fermer la démonstration" onClick={() => setVue('fiche')}>✕ Fermer</button><ClinicToon auto icon={({Vaccination: '💉', 'Dépistage et prélèvements': '🧪', Suivi: '🩺'} as Record<string, string>)[m.groupe] || '📋'} title={`${m.num}. ${m.titre}`} subtitle="Démonstration" step={i} total={demo.pas.length}
        stepLabel={`Étape ${i + 1} · ${demo.pas[i].titre}`} prompt={`${demo.pas[i].question}\n\n💡 ${demo.pas[i].pourquoi}`}
        options={[demo.pas[i].choix]} onAnswer={() => setI(i + 1)}/></div>}
  </section>;
}
