import { useMemo, useRef, useState } from 'react';
import { scoreGames, summarize, SCORE_FORMULA, type DataDragon, type GameRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { MatchRow, fileCourte, type Moyennes } from '../../components/MatchRow';
import { cleJour, libelleJour } from '../../format';
import { labels, profilLabels as P } from '../../i18n/fr';
import { Select } from '../../ui/Select';
import { useCascade } from '../../ui/mouvement';

const PAR_PAGE = 20;
const FILES = [{ id: '', label: P.queueAll }, { id: '420', label: 'Solo/Duo' }, { id: '440', label: 'Flex' }, { id: '450', label: 'ARAM' }];
const ROLES = [['TOP', 'Top'], ['JUNGLE', 'Jungle'], ['MIDDLE', 'Mid'], ['BOTTOM', 'ADC'], ['UTILITY', 'Support']] as const;

export function OverviewTab({ rows, dragon, platform, champion, setChampion }: {
  rows: GameRow[]; dragon: DataDragon; platform: string; champion: string; setChampion: (id: string) => void;
}) {
  const [queue, setQueue] = useState('');
  const [role, setRole] = useState('');
  const [visibles, setVisibles] = useState(PAR_PAGE);
  const zone = useRef<HTMLDivElement>(null);
  const maintenant = Date.now();

  const scores = useMemo(() => new Map((scoreGames(rows) ?? []).map((s) => [s.row.matchId, s.score])), [rows]);
  const moyennes = useMemo<Moyennes>(() => {
    const s = summarize(rows);
    return { kda: s.kda, csPerMin: s.csPerMin, damagePerMin: s.damagePerMin, visionPerMin: s.visionPerMin, killParticipation: s.killParticipation };
  }, [rows]);
  const championOptions = useMemo(() => {
    const m = new Map(rows.map((r) => [r.championId, dragon.championName(r.championId) ?? r.championName] as const));
    return [{ value: '', label: P.allChamps }, ...[...m.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({
      value: String(id), label: name,
      icon: dragon.imageUrls.champion(id) ? <img className="sel__img" src={dragon.imageUrls.champion(id)!} alt="" width={20} height={20} /> : undefined,
    }))];
  }, [rows, dragon]);
  const autresFiles = useMemo(() => [...new Set(rows.map((r) => r.queueId))].filter((q) => ![420, 440, 450].includes(q)), [rows]);

  const filtrees = useMemo(
    () => rows.filter((r) => (!queue || String(r.queueId) === queue) && (!champion || String(r.championId) === champion) && (!role || r.position === role)).sort((a, b) => b.gameEnd - a.gameEnd),
    [rows, queue, champion, role],
  );
  const affichees = filtrees.slice(0, visibles);
  const jours = useMemo(() => {
    const out: Array<{ cle: string; label: string; ts: number; parties: GameRow[]; v: number; d: number }> = [];
    for (const r of affichees) {
      const k = cleJour(r.gameEnd);
      let g = out.at(-1);
      if (!g || g.cle !== k) out.push((g = { cle: k, label: libelleJour(r.gameEnd, maintenant), ts: r.gameEnd, parties: [], v: 0, d: 0 }));
      g.parties.push(r);
      if (!r.remake) (r.win ? g.v++ : g.d++);
    }
    return out;
  }, [affichees, maintenant]);

  useCascade(zone, `${queue}|${role}|${champion}`);
  if (rows.length === 0) return <EmptyState icon="list" message={labels.overview.noHistory} />;
  const reste = filtrees.length - affichees.length;
  let n = 0;

  return (
    <div ref={zone}>
      <div className="filtres" data-a>
        <div className="puces" role="group" aria-label={labels.overview.filterQueue}>
          {FILES.map((f) => <button key={f.id} type="button" className="puce" aria-pressed={queue === f.id} onClick={() => (setQueue(f.id), setVisibles(PAR_PAGE))}>{f.label}</button>)}
          {autresFiles.length > 0 && <Select value={autresFiles.map(String).includes(queue) ? queue : ''} options={[{ value: '', label: 'Autres files' }, ...autresFiles.map((q) => ({ value: String(q), label: fileCourte(q) }))]} onChange={(v) => (setQueue(v), setVisibles(PAR_PAGE))} label="Autres files" minWidth={170} className="sel--compact" />}
        </div>
        <span className="filtres__trait" aria-hidden />
        <div className="puces" role="group" aria-label={labels.overview.filterRole}>
          {ROLES.map(([id, nom]) => <button key={id} type="button" className="puce" aria-pressed={role === id} onClick={() => (setRole(role === id ? '' : id), setVisibles(PAR_PAGE))}>{nom}</button>)}
        </div>
        <Select value={champion} options={championOptions} onChange={(v) => (setChampion(v), setVisibles(PAR_PAGE))} label={labels.overview.filterChampion} minWidth={220} />
      </div>

      {jours.length === 0 ? (
        <EmptyState icon="search" message={labels.overview.noGames} />
      ) : (
        jours.map((j) => (
          <section key={j.cle} className="jour">
            <header className="jour__tete" data-a><h2>{j.label}</h2><span>{P.winsLossShort(j.v, j.d)}</span></header>
            <div className="jour__liste">
              {j.parties.map((r) => (
                <div key={r.matchId} data-a={n < 16 ? '' : undefined}>
                  <MatchRow row={r} dragon={dragon} score={scores.get(r.matchId)} scoreHint={SCORE_FORMULA} href={`/match/${platform}/${r.matchId}`} moyennes={moyennes} retard={n++} />
                </div>
              ))}
            </div>
          </section>
        ))
      )}
      {reste > 0 && <button type="button" className="plus" onClick={() => setVisibles((v) => v + PAR_PAGE)}>{P.showMore(reste)}</button>}
    </div>
  );
}
