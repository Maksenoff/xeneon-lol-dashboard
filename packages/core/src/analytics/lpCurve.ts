/** Courbe de LP à partir des snapshots de rang d'un compte suivi. */
import { absoluteLp } from '../domain/rank.js';

export interface RankSnapshotRow {
  queueType: string;
  tier: string;
  division: string;
  lp: number;
  wins: number;
  losses: number;
  takenAt: number;
}

export interface LpPoint {
  t: number;
  /** LP « absolus » (palier × 400 + division × 100 + LP), cf. `absoluteLp`. */
  value: number;
  tier: string;
  division: string;
  lp: number;
}

export function lpCurve(snapshots: readonly RankSnapshotRow[], queueType: string): LpPoint[] {
  return snapshots
    .filter((s) => s.queueType === queueType)
    .sort((a, b) => a.takenAt - b.takenAt)
    .flatMap((s) => {
      const value = absoluteLp(s.tier, s.division, s.lp);
      return value === null ? [] : [{ t: s.takenAt, value, tier: s.tier, division: s.division, lp: s.lp }];
    });
}

/** Faut-il enregistrer un nouveau snapshot ? Oui si le rang a changé depuis le dernier. */
export function snapshotChanged(last: RankSnapshotRow | undefined, next: RankSnapshotRow): boolean {
  return !last || last.tier !== next.tier || last.division !== next.division || last.lp !== next.lp || last.wins !== next.wins || last.losses !== next.losses;
}
