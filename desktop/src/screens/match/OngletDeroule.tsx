import { useMemo, useState } from 'react';
import type { CompactTimeline, DataDragon, GameRow } from '@xeneon/core';
import { partieLabels as L } from '../../i18n/fr';
import { analyser } from './evenements';
import { Etapes, FilmPartie } from './FilmPartie';
import { completerClutch, moments } from './moments';
import { MomentsDecisifs } from './MomentsDecisifs';
import { ObjetsCompetences } from './ObjetsCompetences';

export function OngletDeroule({ compact, rows, dragon, chargement, depart }: { compact: CompactTimeline | null; rows: GameRow[]; dragon: DataDragon; chargement: boolean; /** puuid du joueur mis en avant dans l'en-tête. */ depart: string }) {
  const [mode, setMode] = useState<'gold' | 'cs'>('gold');
  const lecture = useMemo(() => {
    if (!compact) return null;
    const a = analyser(compact, rows, (r) => dragon.championName(r.championId) ?? r.championName);
    return {
      marqueurs: a.marqueurs,
      clutch: a.clutch ? completerClutch(compact, a.clutch, a.marqueurs, (p) => rows[p - 1]?.teamId ?? 0) : null,
      liste: moments(compact, rows, a.marqueurs, a.clutch),
    };
  }, [compact, rows, dragon]);

  if (chargement) return <div className="panneau" aria-busy="true"><p className="muted">{L.timelineLoading}</p></div>;
  if (!compact || !lecture) return <div className="panneau"><p className="muted">{L.timelineMissing}</p></div>;

  return (
    <div className="dr">
      <section className="panneau" data-a>
        <header className="dr__tete">
          <div><h2>Le film de la partie</h2><p>En haut, ce que <b className="texte-win">Bleu</b> a pris. En bas, ce que <b className="texte-loss">Rouge</b> a pris. Au milieu, qui était devant.</p></div>
          <div className="dr__mode" role="group" aria-label="Donnée affichée">
            <button type="button" aria-pressed={mode === 'gold'} onClick={() => setMode('gold')}>Or</button>
            <button type="button" aria-pressed={mode === 'cs'} onClick={() => setMode('cs')}>CS</button>
          </div>
        </header>
        <FilmPartie compact={compact} mode={mode} marqueurs={lecture.marqueurs} rows={rows} dragon={dragon} />
        <Etapes serie={mode === 'gold' ? compact.goldDiff : compact.csDiff} fin={compact.durationMs / 60_000} unite={mode === 'gold' ? 'or' : 'CS'} />
      </section>
      <MomentsDecisifs compact={compact} clutch={lecture.clutch} liste={lecture.liste} rows={rows} dragon={dragon} />
      <ObjetsCompetences compact={compact} rows={rows} dragon={dragon} depart={depart} />
    </div>
  );
}
