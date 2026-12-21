//! App desktop LoL. La webview ne parle jamais à Riot directement : tout passe par les commandes
//! ci-dessous, qui appliquent la liste blanche réseau et injectent la clé API (stockée dans le coffre
//! du système, jamais renvoyée au front).

mod db;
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
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
