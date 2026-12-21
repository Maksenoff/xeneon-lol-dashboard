//! Clé API Riot : stockée dans le coffre du système (Gestionnaire d'identifiants Windows).
//! Le front peut l'écrire, l'effacer et savoir si elle existe, mais JAMAIS la relire.

use keyring::Entry;

const SERVICE: &str = "xeneon-lol-desktop";
const USER: &str = "riot-api-key";

fn entry() -> Result<Entry, String> {
    Entry::new(SERVICE, USER).map_err(|e| format!("coffre indisponible : {e}"))
}

/// Lecture réservée au code Rust (injection dans les requêtes).
pub fn get() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(k) => Ok(Some(k)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("coffre illisible : {e}")),
    }
}

/// Une clé Riot ressemble à « RGAPI-xxxxxxxx-xxxx-… » : on refuse tout le reste (ex. en-têtes injectés).
fn is_valid_key(key: &str) -> bool {
    key.len() >= 20
        && key.len() <= 100
        && key.starts_with("RGAPI-")
        && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

#[tauri::command]
pub fn key_set(key: String) -> Result<(), String> {
    let key = key.trim();
    if !is_valid_key(key) {
        return Err("invalid_key_format".into());
    }
    entry()?.set_password(key).map_err(|e| format!("écriture dans le coffre impossible : {e}"))
}

#[tauri::command]
pub fn key_clear() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("suppression impossible : {e}")),
    }
}

#[tauri::command]
pub fn key_status() -> Result<bool, String> {
    Ok(get()?.is_some())
}

#[cfg(test)]
mod tests {
    use super::is_valid_key;

    #[test]
    fn accepte_une_cle_riot() {
        assert!(is_valid_key("RGAPI-12345678-1234-1234-1234-123456789abc"));
    }

    #[test]
    fn refuse_le_reste() {
        assert!(!is_valid_key(""));
        assert!(!is_valid_key("pas-une-cle"));
        assert!(!is_valid_key("RGAPI-1234\r\nX-Evil: 1-aaaaaaaaaaaaaaaaaaaa"));
        assert!(!is_valid_key(&format!("RGAPI-{}", "a".repeat(200))));
    }
}
