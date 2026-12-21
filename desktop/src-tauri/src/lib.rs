//! App desktop LoL. La webview ne parle jamais à Riot directement : tout passe par les commandes
//! ci-dessous, qui appliquent la liste blanche réseau et injectent la clé API (stockée dans le coffre
//! du système, jamais renvoyée au front).

mod autostart;
mod db;
mod matches;
mod players;
mod http;
mod secrets;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            app.manage(db::Db::open(&dir.join("xeneon-lol.db"))?);
            app.manage(http::HttpState::new()?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            http::http_request,
            autostart::autostart_get,
            autostart::autostart_set,
            secrets::key_set,
            secrets::key_clear,
            secrets::key_status,
            db::settings_get_all,
            db::settings_set,
            db::cache_get,
            db::cache_set,
            db::cache_purge,
            db::cache_stats,
            db::cache_clear,
            matches::match_known,
            matches::match_save,
            matches::player_rows,
            matches::match_raw,
            matches::vs_champion,
            matches::common_matches,
            matches::timeline_get,
            matches::timeline_save,
            players::favorites_list,
            players::favorite_add,
            players::favorite_remove,
            players::recents_list,
            players::recent_add,
            players::snapshot_add,
            players::snapshots_list,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
