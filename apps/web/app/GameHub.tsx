'use client';
import {useEffect, useState} from 'react';
import {CHAPITRES, DISPONIBLES} from '../../../training/chapitres/index.mjs';
import RougeoleGame from './RougeoleGame';
import MiniGame from './MiniGame';

type Chap = (typeof CHAPITRES)[number];
const KEY = 'querix.etoiles';

// Carte des chapitres : un jeu différent par chapitre, pour apprendre le but de chaque type d'appel.
export default function GameHub() {
  const [etoiles, setEtoiles] = useState<Record<string, number>>({});
  const [choisi, setChoisi] = useState<Chap | null>(null);
  const [joue, setJoue] = useState(false);
  useEffect(() => { try { setEtoiles(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* */ } }, []);
  const garder = (code: string, n: number) => {
    const e = {...etoiles, [code]: Math.max(n, etoiles[code] || 0)}; setEtoiles(e);
    try { localStorage.setItem(KEY, JSON.stringify(e)); } catch { /* */ }
  };

  const sortir = (n: number) => { if (choisi) garder(choisi.code, n); setJoue(false); setChoisi(null); };
  if (choisi && joue) return choisi.code === 'rg' ? <RougeoleGame onExit={sortir}/> : <MiniGame code={choisi.code} onExit={sortir}/>;

  if (choisi) {
    const ok = DISPONIBLES.includes(choisi.code);
    return <section className="qg-intro glass">
      <button className="qg-back" onClick={() => setChoisi(null)}>← Chapitres</button>
      <small>Chapitre {String(choisi.num).padStart(2, '0')} · {choisi.groupe}</small>
      <h2>{choisi.titre}</h2>
      <h3>🎮 {choisi.jeu}</h3>
      <p><b>Le but du travail :</b> {choisi.but}</p>
      <p><b>Comment on joue :</b> {choisi.mecanique}</p>
      <p className="qg-note">Appelants fictifs. Règles tirées des aide-mémoires ; en cas de doute au vrai travail : chef d’équipe.</p>
      {ok ? <button className="qg-main" onClick={() => setJoue(true)}>Commencer le chapitre</button> : <p className="qg-soon">🚧 Ce jeu est en construction.</p>}
    </section>;
  }

  const groupes = [...new Set(CHAPITRES.map(c => c.groupe))];
  return <section className="qg-map">
    <h2>Les chapitres</h2>
    <p>Chaque chapitre est un jeu différent qui t’apprend un type d’appel.</p>
    {groupes.map(g => <div key={g}><h3>{g}</h3><div className="qg-grid">
      {CHAPITRES.filter(c => c.groupe === g).map(c => {
        const ok = DISPONIBLES.includes(c.code), n = etoiles[c.code] || 0;
        return <button key={c.code} className={'qg-chap' + (ok ? ' open' : '')} onClick={() => setChoisi(c)}>
          <b>{String(c.num).padStart(2, '0')}</b><span>{c.titre}</span><small>{c.jeu}</small>
          <i aria-label={ok ? `${n} étoiles sur 3` : 'en construction'}>{ok ? '★'.repeat(n) + '☆'.repeat(3 - n) : '🚧'}</i>
        </button>;
      })}
    </div></div>)}
  </section>;
}
