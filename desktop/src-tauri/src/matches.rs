//! Parties terminées (immuables) et lignes par joueur. La webview n'envoie que des données déjà
//! analysées ; aucune requête SQL ne vient du front.

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

use crate::db::Db;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RowIn {
    puuid: String,
    team_id: i64,
    champion_id: i64,
    champion_name: String,
    position: Option<String>,
    win: bool,
    remake: bool,
    kills: i64,
    deaths: i64,
    assists: i64,
    cs: i64,
    vision: i64,
    gold: i64,
    damage: i64,
    kill_participation: Option<f64>,
    damage_share: Option<f64>,
    champ_level: Option<i64>,
    solo_kills: Option<i64>,
    epic_steals: Option<i64>,
    penta_kills: i64,
    quadra_kills: i64,
    items: Vec<i64>,
    spell1: Option<i64>,
    spell2: Option<i64>,
    keystone: Option<i64>,
    rune_style: Option<i64>,
    riot_id_name: Option<String>,
    riot_id_tag: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchIn {
    match_id: String,
    platform: String,
    queue_id: i64,
    game_start: i64,
    game_end: i64,
    duration_s: i64,
    game_version: Option<String>,
    raw_json: String,
    rows: Vec<RowIn>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RowOut {
    match_id: String,
    queue_id: i64,
    game_start: i64,
    game_end: i64,
    duration_s: i64,
    puuid: String,
    team_id: i64,
    win: bool,
    remake: bool,
    champion_id: i64,
    champion_name: String,
    position: Option<String>,
    kills: i64,
    deaths: i64,
    assists: i64,
    cs: i64,
    vision: i64,
    gold: i64,
    damage: i64,
    kill_participation: Option<f64>,
    damage_share: Option<f64>,
    champ_level: Option<i64>,
    solo_kills: Option<i64>,
    epic_steals: Option<i64>,
    penta_kills: i64,
    quadra_kills: i64,
    items: Vec<i64>,
    spell1: Option<i64>,
    spell2: Option<i64>,
    keystone: Option<i64>,
    rune_style: Option<i64>,
    riot_id_name: Option<String>,
    riot_id_tag: Option<String>,
}

pub fn known_ids(conn: &Connection, ids: &[String]) -> rusqlite::Result<Vec<String>> {
    let mut stmt = conn.prepare("SELECT 1 FROM matches WHERE match_id = ?1")?;
    let mut out = Vec::new();
    for id in ids {
        if stmt.exists(params![id])? {
            out.push(id.clone());
        }
    }
    Ok(out)
}

/// Une partie terminée ne change plus : si elle existe déjà, on ne touche à rien.
pub fn save_match(conn: &mut Connection, m: &MatchIn) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let inserted = tx.execute(
        "INSERT OR IGNORE INTO matches (match_id, platform, queue_id, game_start, game_end, duration_s, game_version, raw_json)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![m.match_id, m.platform, m.queue_id, m.game_start, m.game_end, m.duration_s, m.game_version, m.raw_json],
    )?;
    if inserted > 0 {
        let mut stmt = tx.prepare(
            "INSERT OR REPLACE INTO match_participants
             (match_id, puuid, team_id, champion_id, champion_name, position, win, remake, kills, deaths, assists, cs, vision,
              gold, damage, kill_participation, champ_level, riot_id_name, riot_id_tag, solo_kills, epic_steals,
              items, penta_kills, quadra_kills, damage_share, spell1, spell2, keystone, rune_style)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26,?27,?28,?29)",
        )?;
        for r in &m.rows {
            let items = serde_json::to_string(&r.items).unwrap_or_else(|_| "[]".into());
            stmt.execute(params![
                m.match_id, r.puuid, r.team_id, r.champion_id, r.champion_name, r.position, r.win, r.remake, r.kills,
                r.deaths, r.assists, r.cs, r.vision, r.gold, r.damage, r.kill_participation, r.champ_level,
                r.riot_id_name, r.riot_id_tag, r.solo_kills, r.epic_steals, items, r.penta_kills, r.quadra_kills,
                r.damage_share, r.spell1, r.spell2, r.keystone, r.rune_style
            ])?;
        }
    }
    tx.commit()
}

pub fn rows_for(conn: &Connection, puuid: &str, limit: i64) -> rusqlite::Result<Vec<RowOut>> {
    let mut stmt = conn.prepare(
        "SELECT p.match_id, m.queue_id, m.game_start, m.game_end, m.duration_s, p.puuid, p.team_id, p.win, p.remake,
                p.champion_id, p.champion_name, p.position, p.kills, p.deaths, p.assists, p.cs, p.vision, p.gold, p.damage,
                p.kill_participation, p.damage_share, p.champ_level, p.solo_kills, p.epic_steals, p.penta_kills,
                p.quadra_kills, p.items, p.spell1, p.spell2, p.riot_id_name, p.riot_id_tag, p.keystone, p.rune_style
         FROM match_participants p JOIN matches m ON m.match_id = p.match_id
         WHERE p.puuid = ?1 ORDER BY m.game_start DESC LIMIT ?2",
    )?;
    let rows = stmt.query_map(params![puuid, limit], |r| {
        let items: Option<String> = r.get(26)?;
        Ok(RowOut {
            match_id: r.get(0)?,
            queue_id: r.get(1)?,
            game_start: r.get(2)?,
            game_end: r.get(3)?,
            duration_s: r.get(4)?,
            puuid: r.get(5)?,
            team_id: r.get(6)?,
            win: r.get(7)?,
            remake: r.get(8)?,
            champion_id: r.get(9)?,
            champion_name: r.get(10)?,
            position: r.get(11)?,
            kills: r.get(12)?,
            deaths: r.get(13)?,
            assists: r.get(14)?,
            cs: r.get(15)?,
            vision: r.get(16)?,
            gold: r.get(17)?,
            damage: r.get(18)?,
            kill_participation: r.get(19)?,
            damage_share: r.get(20)?,
            champ_level: r.get(21)?,
            solo_kills: r.get(22)?,
            epic_steals: r.get(23)?,
            penta_kills: r.get(24)?,
            quadra_kills: r.get(25)?,
            items: items.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default(),
            spell1: r.get(27)?,
            spell2: r.get(28)?,
            riot_id_name: r.get(29)?,
            riot_id_tag: r.get(30)?,
            keystone: r.get(31)?,
            rune_style: r.get(32)?,
        })
    })?;
    rows.collect()
}

#[tauri::command]
pub fn match_known(db: tauri::State<'_, Db>, ids: Vec<String>) -> Result<Vec<String>, String> {
    db.with(|c| known_ids(c, &ids))
}

#[tauri::command]
pub fn match_save(db: tauri::State<'_, Db>, m: MatchIn) -> Result<(), String> {
    db.with_mut(|c| save_match(c, &m))
}

/// Lignes du joueur (les plus récentes d'abord), `limit` borné à 3000.
#[tauri::command]
pub fn player_rows(db: tauri::State<'_, Db>, puuid: String, limit: i64) -> Result<Vec<RowOut>, String> {
    db.with(|c| rows_for(c, &puuid, limit.clamp(1, 3000)))
}

/// JSON brut d'une partie (post-game, phase 4).
#[tauri::command]
pub fn match_raw(db: tauri::State<'_, Db>, match_id: String) -> Result<Option<String>, String> {
    use rusqlite::OptionalExtension;
    db.with(|c| c.query_row("SELECT raw_json FROM matches WHERE match_id = ?1", params![match_id], |r| r.get(0)).optional())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VsStats {
    games: i64,
    wins: i64,
    /// Parties où l'adversaire de ce champion jouait le même rôle que moi.
    lane_games: i64,
    lane_wins: i64,
}

/// Mes parties où `champion_id` était dans l'équipe adverse (dont, en face de moi sur la même lane).
pub fn vs_stats(conn: &Connection, me: &str, champion_id: i64) -> rusqlite::Result<VsStats> {
    conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(me.win), 0),
                COALESCE(SUM(CASE WHEN me.position IS NOT NULL AND me.position = opp.position THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN me.position IS NOT NULL AND me.position = opp.position THEN me.win ELSE 0 END), 0)
         FROM match_participants me
         JOIN match_participants opp ON opp.match_id = me.match_id AND opp.team_id != me.team_id AND opp.champion_id = ?2
         WHERE me.puuid = ?1 AND me.remake = 0",
        params![me, champion_id],
        |r| Ok(VsStats { games: r.get(0)?, wins: r.get(1)?, lane_games: r.get(2)?, lane_wins: r.get(3)? }),
    )
}

#[tauri::command]
pub fn vs_champion(db: tauri::State<'_, Db>, me: String, champion_id: i64) -> Result<VsStats, String> {
    db.with(|c| vs_stats(c, &me, champion_id))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommonMatch {
    match_id: String,
    game_end: i64,
    queue_id: i64,
    same_team: bool,
    a_win: bool,
    b_win: bool,
    a_champion_id: i64,
    b_champion_id: i64,
}

/// Parties stockées où les DEUX joueurs figurent (même équipe ou non), les plus récentes d'abord.
/// Les 10 joueurs de chaque partie sont stockés : B apparaît même si son historique n'a pas été chargé.
pub fn common_matches_for(conn: &Connection, a: &str, b: &str) -> rusqlite::Result<Vec<CommonMatch>> {
    let mut stmt = conn.prepare(
        "SELECT m.match_id, m.game_end, m.queue_id, pa.team_id = pb.team_id, pa.win, pb.win, pa.champion_id, pb.champion_id
         FROM match_participants pa
         JOIN match_participants pb ON pb.match_id = pa.match_id AND pb.puuid = ?2
         JOIN matches m ON m.match_id = pa.match_id
         WHERE pa.puuid = ?1 AND pa.remake = 0
         ORDER BY m.game_end DESC LIMIT 500",
    )?;
    let rows = stmt.query_map(params![a, b], |r| {
        Ok(CommonMatch {
            match_id: r.get(0)?,
            game_end: r.get(1)?,
            queue_id: r.get(2)?,
            same_team: r.get(3)?,
            a_win: r.get(4)?,
            b_win: r.get(5)?,
            a_champion_id: r.get(6)?,
            b_champion_id: r.get(7)?,
        })
    })?;
    rows.collect()
}

#[tauri::command]
pub fn common_matches(db: tauri::State<'_, Db>, a: String, b: String) -> Result<Vec<CommonMatch>, String> {
    if a == b {
        return Ok(Vec::new());
    }
    db.with(|c| common_matches_for(c, &a, &b))
}

/// Timeline compacte déjà calculée (JSON dérivé, jamais le brut de Riot).
#[tauri::command]
pub fn timeline_get(db: tauri::State<'_, Db>, match_id: String) -> Result<Option<String>, String> {
    use rusqlite::OptionalExtension;
    db.with(|c| c.query_row("SELECT compact_json FROM match_timelines WHERE match_id = ?1", params![match_id], |r| r.get(0)).optional())
}

/// Refusée si la partie n'est pas en base (clé étrangère) ou si le JSON est démesuré.
#[tauri::command]
pub fn timeline_save(db: tauri::State<'_, Db>, match_id: String, compact_json: String) -> Result<(), String> {
    if compact_json.len() > 2_000_000 {
        return Err("timeline trop volumineuse".into());
    }
    db.with(|c| save_timeline(c, &match_id, &compact_json))
}

pub fn save_timeline(conn: &Connection, match_id: &str, json: &str) -> rusqlite::Result<()> {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0);
    conn.execute(
        "INSERT INTO match_timelines (match_id, compact_json, computed_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(match_id) DO UPDATE SET compact_json = excluded.compact_json, computed_at = excluded.computed_at",
        params![match_id, json, now],
    )
    .map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::migrate;

    #[test]
    fn parties_communes_duo_et_face_a_face() {
        let mut c = conn();
        let mut b_ally = row("B", 2);
        b_ally.team_id = 100;
        let mut b_enemy = row("B", 2);
        b_enemy.team_id = 200;
        b_enemy.win = false;
        save_match(&mut c, &m("M1", 1000, vec![row("A", 1), b_ally, row("C", 3)])).unwrap();
        save_match(&mut c, &m("M2", 2000, vec![row("A", 1), b_enemy])).unwrap();
        save_match(&mut c, &m("M3", 3000, vec![row("A", 1), row("C", 3)])).unwrap(); // B absent
        let v = common_matches_for(&c, "A", "B").unwrap();
        assert_eq!(v.iter().map(|x| (x.match_id.as_str(), x.same_team, x.a_win, x.b_win)).collect::<Vec<_>>(), vec![("M2", false, true, false), ("M1", true, true, true)]);
        assert!(common_matches_for(&c, "A", "Z").unwrap().is_empty());
    }

    #[test]
    fn historique_contre_un_champion() {
        let mut c = conn();
        let mut mine = row("ME", 67);
        mine.position = Some("BOTTOM".into());
        let mut enemy_lane = row("E1", 99);
        enemy_lane.team_id = 200;
        enemy_lane.position = Some("BOTTOM".into());
        let mut enemy_other = row("E2", 99);
        enemy_other.team_id = 200;
        enemy_other.position = Some("TOP".into());
        let mut ally = row("A1", 99); // même champion mais dans MON équipe : ne compte pas
        ally.team_id = 100;
        save_match(&mut c, &m("M1", 1000, vec![mine, enemy_lane, ally])).unwrap();
        let mut mine2 = row("ME", 22);
        mine2.win = false;
        mine2.position = Some("BOTTOM".into());
        save_match(&mut c, &m("M2", 2000, vec![mine2, enemy_other])).unwrap();
        let v = vs_stats(&c, "ME", 99).unwrap();
        assert_eq!((v.games, v.wins, v.lane_games, v.lane_wins), (2, 1, 1, 1));
        assert_eq!(vs_stats(&c, "ME", 1).unwrap().games, 0);
    }

    #[test]
    fn la_timeline_exige_une_partie_existante() {
        let mut c = conn();
        assert!(save_timeline(&c, "M1", "{}").is_err());
        save_match(&mut c, &m("M1", 1000, vec![row("P", 67)])).unwrap();
        save_timeline(&c, "M1", "{\"v\":1}").unwrap();
        save_timeline(&c, "M1", "{\"v\":2}").unwrap();
        let v: String = c.query_row("SELECT compact_json FROM match_timelines WHERE match_id='M1'", [], |r| r.get(0)).unwrap();
        assert_eq!(v, "{\"v\":2}");
    }

    fn conn() -> Connection {
        let mut c = Connection::open_in_memory().unwrap();
        c.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrate(&mut c).unwrap();
        c
    }

    fn row(puuid: &str, champ: i64) -> RowIn {
        RowIn {
            puuid: puuid.into(), team_id: 100, champion_id: champ, champion_name: "X".into(), position: Some("TOP".into()),
            win: true, remake: false, kills: 1, deaths: 2, assists: 3, cs: 100, vision: 10, gold: 9000, damage: 15000,
            kill_participation: Some(0.5), damage_share: Some(0.2), champ_level: Some(14), solo_kills: None, epic_steals: Some(1),
            penta_kills: 0, quadra_kills: 1, items: vec![3031, 0, 3340], spell1: Some(4), spell2: Some(7), keystone: Some(8005), rune_style: Some(8100),
            riot_id_name: Some("A".into()), riot_id_tag: Some("EUW".into()),
        }
    }

    fn m(id: &str, start: i64, rows: Vec<RowIn>) -> MatchIn {
        MatchIn { match_id: id.into(), platform: "euw1".into(), queue_id: 420, game_start: start, game_end: start + 1_800_000, duration_s: 1800, game_version: None, raw_json: "{}".into(), rows }
    }

    #[test]
    fn sauvegarde_relit_et_reconnait_les_parties() {
        let mut c = conn();
        save_match(&mut c, &m("M1", 1000, vec![row("P", 67), row("Q", 1)])).unwrap();
        save_match(&mut c, &m("M2", 2000, vec![row("P", 22)])).unwrap();
        let known = known_ids(&c, &["M1".into(), "M9".into(), "M2".into()]).unwrap();
        assert_eq!(known, vec!["M1", "M2"]);
        let rows = rows_for(&c, "P", 10).unwrap();
        assert_eq!(rows.iter().map(|r| r.match_id.as_str()).collect::<Vec<_>>(), vec!["M2", "M1"]); // récent d'abord
        assert_eq!(rows[1].items, vec![3031, 0, 3340]);
        assert_eq!(rows[1].quadra_kills, 1);
        assert_eq!(rows[1].damage_share, Some(0.2));
        assert_eq!((rows[1].keystone, rows[1].rune_style), (Some(8005), Some(8100)));
        assert_eq!(rows_for(&c, "Q", 10).unwrap().len(), 1);
    }

    #[test]
    fn une_partie_deja_connue_n_est_pas_reecrite() {
        let mut c = conn();
        save_match(&mut c, &m("M1", 1000, vec![row("P", 67)])).unwrap();
        save_match(&mut c, &m("M1", 1000, vec![row("P", 99), row("Z", 1)])).unwrap();
        assert_eq!(rows_for(&c, "P", 10).unwrap()[0].champion_id, 67);
        assert_eq!(rows_for(&c, "Z", 10).unwrap().len(), 0);
    }
}
