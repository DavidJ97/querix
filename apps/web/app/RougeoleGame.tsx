'use client';
import {useMemo, useState} from 'react';
import dynamic from 'next/dynamic';
import {ETAPES, RDV, serie, presentation} from '../../../training/chapitres/rougeole.mjs';

const ClinicToon = dynamic(() => import('./ClinicToon'), {ssr: false, loading: () => <p className="c3d-hint">Ouverture du CLSC…</p>});

type Cas = ReturnType<typeof serie>[number];
type Fin = {verdict: string; texte: string};
const N = 5;

// Chapitre 1 · Rougeole : une série d'appels simulés. Pour chaque appel, l'agent va de poste en poste dans le CLSC ;
// à chaque arche, il choisit l'action du protocole. Une erreur affiche la règle et on réessaie.
export default function RougeoleGame({onExit}: {onExit: (etoiles: number) => void}) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const cas = useMemo(() => serie(seed, N) as Cas[], [seed]);
  const [ci, setCi] = useState(0);
  const [si, setSi] = useState(0);
  const [phase, setPhase] = useState<'appel' | 'jeu' | 'erreur' | 'fin' | 'bilan'>('appel');
  const [erreur, setErreur] = useState('');
  const [fin, setFin] = useState<Fin | null>(null);
  const [fautes, setFautes] = useState(0);
  const [fautesCas, setFautesCas] = useState(0);
  const [reset, setReset] = useState(0);
  const c = cas[ci], e = ETAPES[si];

  const repondre = (label: string) => {
    const choix = e.choix.find(x => x.label === label);
    if (!choix) return;
    if (choix.id !== e.juste(c)) { setFautes(f => f + 1); setFautesCas(f => f + 1); setErreur(e.pourquoi(c)); setPhase('erreur'); return; }
    const f = e.fin(choix.id);
    if (f) { setFin(f); setPhase('fin'); } else setSi(i => i + 1);
  };
  const suivant = () => {
    if (ci + 1 >= N) { setPhase('bilan'); return; }
    setCi(i => i + 1); setSi(0); setFin(null); setFautesCas(0); setPhase('appel'); setReset(r => r + 1);
  };
  if (typeof window !== 'undefined' && location.search.includes('debug')) (window as unknown as {__qxRg: unknown}).__qxRg = {phase, juste: e.choix.find(x => x.id === e.juste(c))?.label, faux: e.choix.find(x => x.id !== e.juste(c))?.label};
  const etoiles = fautes === 0 ? 3 : fautes <= 2 ? 2 : 1;
  const enJeu = phase === 'jeu';

  return <div className="qg-wrap">
    <ClinicToon options={enJeu ? e.choix.map(x => x.label) : []} onAnswer={repondre} prompt={enJeu ? e.question(c) : ''}
      step={e.poste - 1} total={5} title="1. Rougeole" subtitle={`Appel ${ci + 1} sur ${N} · ${c.prenom}`} resetKey={reset}
      stepLabel={`Poste ${e.poste} · ${e.titre}`}/>
    {phase === 'appel' && <div className="qg-card" role="dialog" aria-label="Appel entrant">
      <small>📞 Appel entrant · {ci + 1} / {N}</small>
      <h3>{presentation(c)}</h3>
      <p>Suis les flèches de poste en poste. À chaque arche, choisis ce que dit le protocole.</p>
      <button className="qg-main" onClick={() => setPhase('jeu')}>Prendre l’appel</button>
    </div>}
    {phase === 'erreur' && <div className="qg-card bad" role="alertdialog" aria-label="Pas tout à fait">
      <small>Pas tout à fait · Poste {e.poste}</small>
      <h3>{erreur}</h3>
      <button className="qg-main" onClick={() => setPhase('jeu')}>Réessayer</button>
    </div>}
    {phase === 'fin' && fin && <div className={'qg-card ' + (fin.verdict === 'GO' ? 'good' : 'neutral')} role="dialog" aria-label="Fin de l'appel">
      <small>{fautesCas === 0 ? 'Parfait, sans erreur !' : `Appel terminé (${fautesCas} erreur${fautesCas > 1 ? 's' : ''})`}</small>
      <h3>{fin.texte}</h3>
      {fin.verdict === 'GO' && <div className="qg-rdv">
        <b>🗓️ Récompense : rendez-vous</b>
        <dl><dt>Module</dt><dd>{RDV.module}</dd><dt>Service</dt><dd>{RDV.service} ({RDV.acces})</dd><dt>Lieux</dt><dd>{RDV.lieux}</dd><dt>Horaire</dt><dd>{RDV.horaire}</dd></dl>
        <p>À dire : {RDV.consignes.join(' · ')}.</p>
      </div>}
      <button className="qg-main" onClick={suivant}>{ci + 1 >= N ? 'Voir le bilan' : 'Appel suivant'}</button>
    </div>}
    {phase === 'bilan' && <div className="qg-card good" role="dialog" aria-label="Bilan">
      <small>Chapitre 1 · Rougeole</small>
      <h3>{N} appels traités · {fautes} erreur{fautes > 1 ? 's' : ''}</h3>
      <p className="qg-stars" aria-label={`${etoiles} étoiles sur 3`}>{'★'.repeat(etoiles)}{'☆'.repeat(3 - etoiles)}</p>
      <div className="qg-row"><button onClick={() => { setSeed(Math.floor(Math.random() * 1e9)); setCi(0); setSi(0); setFautes(0); setFautesCas(0); setFin(null); setPhase('appel'); setReset(r => r + 1); }}>Rejouer d’autres appels</button>
        <button className="qg-main" onClick={() => onExit(etoiles)}>Retour aux chapitres</button></div>
    </div>}
  </div>;
}
