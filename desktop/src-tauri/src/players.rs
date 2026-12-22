//! Favoris, recherches récentes et snapshots de rang (courbe de LP des comptes suivis).

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::db::Db;

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PlayerRef {
    puuid: String,
    game_name: String,
    tag_line: String,
    platform: String,
    /// Date d'ajout (favoris) ou de dernière recherche (récents), en ms. Ignoré à l'écriture.
    #[serde(default)]
    at: Option<i64>,
    /// Icône de profil (Summoner-V4), si on la connaît.
    #[serde(default)]
    icon_id: Option<i64>,
}

const MAX_RECENTS: i64 = 15;

fn list(conn: &Connection, table: &str, order_col: &str) -> rusqlite::Result<Vec<PlayerRef>> {
    // `table` et `order_col` sont des constantes internes, jamais des entrées du front.
    let sql = format!("SELECT puuid, game_name, tag_line, platform, {order_col}, icon_id FROM {table} ORDER BY {order_col} DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], |r| Ok(PlayerRef { puuid: r.get(0)?, game_name: r.get(1)?, tag_line: r.get(2)?, platform: r.get(3)?, at: r.get(4)?, icon_id: r.get(5)? }))?;
    rows.collect()
}

pub fn add_recent(conn: &Connection, p: &PlayerRef) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO recent_searches (puuid, game_name, tag_line, platform, searched_at, icon_id) VALUES (?1,?2,?3,?4,?5,?6)
         ON CONFLICT(puuid) DO UPDATE SET game_name=excluded.game_name, tag_line=excluded.tag_line,
           platform=excluded.platform, searched_at=excluded.searched_at, icon_id=COALESCE(excluded.icon_id, icon_id)",
        params![p.puuid, p.game_name, p.tag_line, p.platform, now_ms(), p.icon_id],
    )?;
    conn.execute(
        "DELETE FROM recent_searches WHERE puuid NOT IN (SELECT puuid FROM recent_searches ORDER BY searched_at DESC LIMIT ?1)",
        params![MAX_RECENTS],
    )?;
    Ok(())
}

#[tauri::command]
pub fn favorites_list(db: tauri::State<'_, Db>) -> Result<Vec<PlayerRef>, String> {
    db.with(|c| list(c, "favorites", "added_at"))
}

#[tauri::command]
pub fn favorite_add(db: tauri::State<'_, Db>, player: PlayerRef) -> Result<(), String> {
    db.with(|c| {
        c.execute(
            "INSERT INTO favorites (puuid, game_name, tag_line, platform, added_at, icon_id) VALUES (?1,?2,?3,?4,?5,?6)
             ON CONFLICT(puuid) DO UPDATE SET game_name=excluded.game_name, tag_line=excluded.tag_line, platform=excluded.platform,
               icon_id=COALESCE(excluded.icon_id, icon_id)",
            params![player.puuid, player.game_name, player.tag_line, player.platform, now_ms(), player.icon_id],
        )
        .map(|_| ())
    })
}

#[tauri::command]
pub fn favorite_remove(db: tauri::State<'_, Db>, puuid: String) -> Result<(), String> {
    db.with(|c| c.execute("DELETE FROM favorites WHERE puuid = ?1", params![puuid]).map(|_| ()))
}

#[tauri::command]
pub fn recents_list(db: tauri::State<'_, Db>) -> Result<Vec<PlayerRef>, String> {
    db.with(|c| list(c, "recent_searches", "searched_at"))
}

#[tauri::command]
pub fn recent_add(db: tauri::State<'_, Db>, player: PlayerRef) -> Result<(), String> {
    db.with(|c| add_recent(c, &player))
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotIn {
    puuid: String,
    queue_type: String,
    tier: String,
    division: String,
    lp: i64,
    wins: i64,
    losses: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotOut {
    queue_type: String,
    tier: String,
    division: String,
    lp: i64,
    wins: i64,
    losses: i64,
    taken_at: i64,
}

#[tauri::command]
pub fn snapshot_add(db: tauri::State<'_, Db>, s: SnapshotIn) -> Result<(), String> {
    db.with(|c| {
        c.execute(
            "INSERT INTO rank_snapshots (puuid, queue_type, tier, division, lp, wins, losses, taken_at, trigger)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,'open')",
            params![s.puuid, s.queue_type, s.tier, s.division, s.lp, s.wins, s.losses, now_ms()],
        )
        .map(|_| ())
    })
}

#[tauri::command]
pub fn snapshots_list(db: tauri::State<'_, Db>, puuid: String) -> Result<Vec<SnapshotOut>, String> {
    db.with(|c| {
        let mut stmt = c.prepare(
            "SELECT queue_type, tier, division, lp, wins, losses, taken_at FROM rank_snapshots WHERE puuid = ?1 ORDER BY taken_at",
        )?;
        let rows = stmt.query_map(params![puuid], |r| {
            Ok(SnapshotOut { queue_type: r.get(0)?, tier: r.get(1)?, division: r.get(2)?, lp: r.get(3)?, wins: r.get(4)?, losses: r.get(5)?, taken_at: r.get(6)? })
        })?;
        rows.collect()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::migrate;

    fn p(id: &str) -> PlayerRef {
        PlayerRef { puuid: id.into(), game_name: id.into(), tag_line: "EUW".into(), platform: "euw1".into(), at: None, icon_id: None }
    }

    #[test]
    fn les_recherches_recentes_sont_limitees_et_dedoublonnees() {
        let mut c = Connection::open_in_memory().unwrap();
        migrate(&mut c).unwrap();
        for i in 0..20 {
            add_recent(&c, &p(&format!("P{i}"))).unwrap();
            std::thread::sleep(std::time::Duration::from_millis(2));
        }
        add_recent(&c, &p("P3")).unwrap();
        let l = list(&c, "recent_searches", "searched_at").unwrap();
        assert_eq!(l.len() as i64, MAX_RECENTS);
        assert_eq!(l[0].puuid, "P3");
        // L'icône déjà connue n'est pas effacée par une recherche qui ne la fournit pas.
        add_recent(&c, &PlayerRef { icon_id: Some(3456), ..p("P3") }).unwrap();
        add_recent(&c, &p("P3")).unwrap();
        assert_eq!(list(&c, "recent_searches", "searched_at").unwrap()[0].icon_id, Some(3456));
        assert!(l[0].at.is_some(), "la date de recherche est renvoyée");
    }
}
