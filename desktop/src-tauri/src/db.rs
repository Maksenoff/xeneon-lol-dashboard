//! SQLite local : migrations numérotées et immuables (PRAGMA user_version), réglages, cache HTTP.
//! La webview n'exécute jamais de SQL : elle appelle uniquement les commandes nommées ci-dessous.

use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

/// L'index + 1 correspond à `user_version`. NE JAMAIS modifier une migration déjà livrée : en ajouter une.
enum Migration {
    Sql(&'static str),
    Func(fn(&rusqlite::Transaction) -> rusqlite::Result<()>),
}

use Migration::{Func, Sql};

const MIGRATIONS: &[Migration] = &[
    // 1 — socle : réglages, comptes, cache HTTP
    Sql("
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE accounts (
      puuid TEXT PRIMARY KEY,
      game_name TEXT NOT NULL,
      tag_line TEXT NOT NULL,
      platform TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX accounts_riot_id ON accounts (lower(game_name), lower(tag_line));
    CREATE TABLE http_cache (
      key TEXT PRIMARY KEY,
      status INTEGER NOT NULL,
      body TEXT,
      fetched_at INTEGER NOT NULL,
      expires_at INTEGER            -- NULL = n'expire jamais
    );
    CREATE INDEX http_cache_expires ON http_cache (expires_at);
    "),
    // 2 — parties (les 10 joueurs de chaque partie) et snapshots de rang
    Sql("
    CREATE TABLE matches (
      match_id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      queue_id INTEGER NOT NULL,
      game_start INTEGER NOT NULL,
      game_end INTEGER NOT NULL,
      duration_s INTEGER NOT NULL,
      game_version TEXT,
      raw_json TEXT NOT NULL
    );
    CREATE INDEX matches_end ON matches (game_end);
    CREATE TABLE match_participants (
      match_id TEXT NOT NULL REFERENCES matches (match_id) ON DELETE CASCADE,
      puuid TEXT NOT NULL,
      team_id INTEGER NOT NULL,
      champion_id INTEGER NOT NULL,
      champion_name TEXT NOT NULL,
      position TEXT,
      win INTEGER NOT NULL,
      remake INTEGER NOT NULL,
      kills INTEGER NOT NULL,
      deaths INTEGER NOT NULL,
      assists INTEGER NOT NULL,
      cs INTEGER NOT NULL,
      vision INTEGER NOT NULL,
      gold INTEGER NOT NULL,
      damage INTEGER NOT NULL,
      kill_participation REAL,
      champ_level INTEGER,
      riot_id_name TEXT,
      riot_id_tag TEXT,
      solo_kills INTEGER,
      epic_steals INTEGER,
      PRIMARY KEY (match_id, puuid)
    );
    CREATE INDEX match_participants_puuid ON match_participants (puuid);
    -- « historique contre un champion » et « parties communes »
    CREATE INDEX match_participants_puuid_champ ON match_participants (puuid, champion_id);
    CREATE INDEX match_participants_match_team ON match_participants (match_id, team_id);
    CREATE TABLE rank_snapshots (
      id INTEGER PRIMARY KEY,
      puuid TEXT NOT NULL,
      queue_type TEXT NOT NULL,
      tier TEXT NOT NULL,
      division TEXT NOT NULL,
      lp INTEGER NOT NULL,
      wins INTEGER NOT NULL,
      losses INTEGER NOT NULL,
      taken_at INTEGER NOT NULL,
      trigger TEXT NOT NULL
    );
    CREATE INDEX rank_snapshots_lookup ON rank_snapshots (puuid, queue_type, taken_at);
    "),
    // 3 — timelines compactes, favoris, recherches récentes
    Sql("
    CREATE TABLE match_timelines (
      match_id TEXT PRIMARY KEY REFERENCES matches (match_id) ON DELETE CASCADE,
      compact_json TEXT NOT NULL,
      computed_at INTEGER NOT NULL
    );
    CREATE TABLE favorites (
      puuid TEXT PRIMARY KEY,
      game_name TEXT NOT NULL,
      tag_line TEXT NOT NULL,
      platform TEXT NOT NULL,
      added_at INTEGER NOT NULL
    );
    CREATE TABLE recent_searches (
      puuid TEXT PRIMARY KEY,
      game_name TEXT NOT NULL,
      tag_line TEXT NOT NULL,
      platform TEXT NOT NULL,
      searched_at INTEGER NOT NULL
    );
    "),
    // 4 — colonnes nécessaires à l'aperçu des parties et aux analyses (objets, multikills, part de dégâts, sorts)
    Sql("
    ALTER TABLE match_participants ADD COLUMN items TEXT;           -- JSON [item0..item6]
    ALTER TABLE match_participants ADD COLUMN penta_kills INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE match_participants ADD COLUMN quadra_kills INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE match_participants ADD COLUMN damage_share REAL;
    ALTER TABLE match_participants ADD COLUMN spell1 INTEGER;
    ALTER TABLE match_participants ADD COLUMN spell2 INTEGER;
    "),
    // 5 — rune principale et branche secondaire (aperçu des parties) ; remplies pour les parties déjà stockées
    Sql("
    ALTER TABLE match_participants ADD COLUMN keystone INTEGER;
    ALTER TABLE match_participants ADD COLUMN rune_style INTEGER;
    "),
    Func(backfill_runes),
    // 6 — icône de profil des joueurs favoris / récents (avatar de l'accueil)
    Sql("
    ALTER TABLE favorites ADD COLUMN icon_id INTEGER;
    ALTER TABLE recent_searches ADD COLUMN icon_id INTEGER;
    "),
];

/// Relit le JSON brut des parties déjà stockées pour renseigner les runes (une lecture par partie).
fn backfill_runes(tx: &rusqlite::Transaction) -> rusqlite::Result<()> {
    let raws: Vec<(String, String)> = {
        let mut stmt = tx.prepare("SELECT match_id, raw_json FROM matches")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
        rows.collect::<rusqlite::Result<_>>()?
    };
    let mut update = tx.prepare("UPDATE match_participants SET keystone = ?1, rune_style = ?2 WHERE match_id = ?3 AND puuid = ?4")?;
    for (match_id, raw) in raws {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) else { continue };
        let Some(parts) = v.pointer("/info/participants").and_then(|p| p.as_array()) else { continue };
        for p in parts {
            let Some(puuid) = p.get("puuid").and_then(|x| x.as_str()) else { continue };
            let keystone = p.pointer("/perks/styles/0/selections/0/perk").and_then(|x| x.as_i64());
            let style = p.pointer("/perks/styles/1/style").and_then(|x| x.as_i64());
            update.execute(params![keystone, style, match_id, puuid])?;
        }
    }
    Ok(())
}

pub struct Db(Mutex<Connection>);

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

pub fn migrate(conn: &mut Connection) -> rusqlite::Result<()> {
    let current: usize = conn.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? as usize;
    for (i, migration) in MIGRATIONS.iter().enumerate().skip(current) {
        let tx = conn.transaction()?;
        match migration {
            Sql(sql) => tx.execute_batch(sql)?,
            Func(f) => f(&tx)?,
        }
        tx.pragma_update(None, "user_version", (i + 1) as i64)?;
        tx.commit()?;
    }
    Ok(())
}

impl Db {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let mut conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        migrate(&mut conn)?;
        Ok(Self(Mutex::new(conn)))
    }

    pub fn with<T>(&self, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Result<T, String> {
        let conn = self.0.lock().map_err(|_| "base verrouillée".to_string())?;
        f(&conn).map_err(|e| format!("base de données : {e}"))
    }

    /// Variante pour les écritures en transaction (besoin d'un accès mutable).
    pub fn with_mut<T>(&self, f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>) -> Result<T, String> {
        let mut conn = self.0.lock().map_err(|_| "base verrouillée".to_string())?;
        f(&mut conn).map_err(|e| format!("base de données : {e}"))
    }
}

// ───────────── Réglages ─────────────

fn valid_setting_key(key: &str) -> bool {
    !key.is_empty() && key.len() <= 64 && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.')
}

#[tauri::command]
pub fn settings_get_all(db: tauri::State<'_, Db>) -> Result<HashMap<String, String>, String> {
    db.with(|c| {
        let mut stmt = c.prepare("SELECT key, value FROM settings")?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
        rows.collect()
    })
}

#[tauri::command]
pub fn settings_set(db: tauri::State<'_, Db>, key: String, value: String) -> Result<(), String> {
    if !valid_setting_key(&key) || value.len() > 4096 {
        return Err("invalid_setting".into());
    }
    db.with(|c| {
        c.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map(|_| ())
    })
}

// ───────────── Cache HTTP ─────────────

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheEntry {
    status: i64,
    body: Option<String>,
    fetched_at: i64,
    expires_at: Option<i64>,
}

/// `any` = true : renvoie aussi une entrée expirée (repli si Riot est indisponible).
#[tauri::command]
pub fn cache_get(db: tauri::State<'_, Db>, key: String, any: bool) -> Result<Option<CacheEntry>, String> {
    let now = now_ms();
    db.with(|c| {
        c.query_row(
            "SELECT status, body, fetched_at, expires_at FROM http_cache
             WHERE key = ?1 AND (?2 = 1 OR expires_at IS NULL OR expires_at > ?3)",
            params![key, any as i64, now],
            |r| Ok(CacheEntry { status: r.get(0)?, body: r.get(1)?, fetched_at: r.get(2)?, expires_at: r.get(3)? }),
        )
        .optional()
    })
}

/// `ttl_ms` = None : n'expire jamais (donnée immuable).
#[tauri::command]
pub fn cache_set(db: tauri::State<'_, Db>, key: String, status: i64, body: Option<String>, ttl_ms: Option<i64>) -> Result<(), String> {
    let now = now_ms();
    let expires = ttl_ms.map(|t| now.saturating_add(t));
    db.with(|c| {
        c.execute(
            "INSERT INTO http_cache (key, status, body, fetched_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(key) DO UPDATE SET status = excluded.status, body = excluded.body,
               fetched_at = excluded.fetched_at, expires_at = excluded.expires_at",
            params![key, status, body, now, expires],
        )
        .map(|_| ())
    })
}

#[tauri::command]
pub fn cache_purge(db: tauri::State<'_, Db>, grace_ms: i64) -> Result<usize, String> {
    let cutoff = now_ms() - grace_ms;
    db.with(|c| c.execute("DELETE FROM http_cache WHERE expires_at IS NOT NULL AND expires_at < ?1", params![cutoff]))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheStats {
    entries: i64,
    bytes: i64,
}

#[tauri::command]
pub fn cache_stats(db: tauri::State<'_, Db>) -> Result<CacheStats, String> {
    db.with(|c| {
        c.query_row("SELECT COUNT(*), COALESCE(SUM(LENGTH(body)), 0) FROM http_cache", [], |r| {
            Ok(CacheStats { entries: r.get(0)?, bytes: r.get(1)? })
        })
    })
}

/// Vide le cache HTTP uniquement (jamais les réglages, favoris, parties ni snapshots de rang).
#[tauri::command]
pub fn cache_clear(db: tauri::State<'_, Db>) -> Result<(), String> {
    db.with(|c| c.execute("DELETE FROM http_cache", []).map(|_| ()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn les_migrations_s_appliquent_et_sont_idempotentes() {
        let mut conn = Connection::open_in_memory().unwrap();
        migrate(&mut conn).unwrap();
        migrate(&mut conn).unwrap();
        let v: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v as usize, MIGRATIONS.len());
        for table in ["settings", "accounts", "http_cache", "matches", "match_participants", "rank_snapshots", "match_timelines", "favorites", "recent_searches"] {
            let n: i64 = conn.query_row("SELECT COUNT(*) FROM sqlite_master WHERE name = ?1", [table], |r| r.get(0)).unwrap();
            assert_eq!(n, 1, "table {table}");
        }
    }

    #[test]
    fn la_migration_5_remplit_les_runes_des_parties_existantes() {
        let mut conn = Connection::open_in_memory().unwrap();
        // Base à l'état « version 4 », avec une partie stockée avant l'arrivée des runes.
        for (i, m) in MIGRATIONS.iter().take(4).enumerate() {
            if let Sql(sql) = m {
                conn.execute_batch(sql).unwrap();
            }
            conn.pragma_update(None, "user_version", (i + 1) as i64).unwrap();
        }
        let raw = r#"{"info":{"participants":[{"puuid":"P","perks":{"styles":[{"selections":[{"perk":8005}]},{"style":8100}]}},{"puuid":"Q"}]}}"#;
        conn.execute("INSERT INTO matches VALUES ('M1','euw1',420,0,1,1,NULL,?1)", [raw]).unwrap();
        for puuid in ["P", "Q"] {
            conn.execute(
                "INSERT INTO match_participants (match_id,puuid,team_id,champion_id,champion_name,win,remake,kills,deaths,assists,cs,vision,gold,damage)
                 VALUES ('M1',?1,100,1,'X',1,0,0,0,0,0,0,0,0)",
                [puuid],
            )
            .unwrap();
        }
        migrate(&mut conn).unwrap();
        let get = |p: &str| -> (Option<i64>, Option<i64>) {
            conn.query_row("SELECT keystone, rune_style FROM match_participants WHERE puuid=?1", [p], |r| Ok((r.get(0)?, r.get(1)?))).unwrap()
        };
        assert_eq!(get("P"), (Some(8005), Some(8100)));
        assert_eq!(get("Q"), (None, None)); // pas de runes dans le JSON : on n'invente rien
    }

    #[test]
    fn cles_de_reglages() {
        assert!(valid_setting_key("my_riot_id"));
        assert!(valid_setting_key("tags.negative"));
        assert!(!valid_setting_key(""));
        assert!(!valid_setting_key("a b"));
        assert!(!valid_setting_key("a'; DROP TABLE settings;--"));
    }
}
