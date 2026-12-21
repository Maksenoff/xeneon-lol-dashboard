//! Démarrage avec Windows : clé `HKCU\...\Run` de l'utilisateur courant (aucun droit administrateur).
//! Appels à `reg.exe` sans shell : les arguments ne sont jamais interprétés.

use std::process::Command;

const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const VALUE_NAME: &str = "XeneonLoL";

#[cfg(windows)]
fn reg(args: &[&str]) -> Result<std::process::Output, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    Command::new("reg").args(args).creation_flags(CREATE_NO_WINDOW).output().map_err(|e| format!("reg.exe : {e}"))
}

#[cfg(not(windows))]
fn reg(_args: &[&str]) -> Result<std::process::Output, String> {
    Err("démarrage automatique : Windows uniquement".into())
}

#[tauri::command]
pub fn autostart_get() -> Result<bool, String> {
    Ok(reg(&["query", RUN_KEY, "/v", VALUE_NAME])?.status.success())
}

#[tauri::command]
pub fn autostart_set(enabled: bool) -> Result<(), String> {
    let out = if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let value = format!("\"{}\"", exe.display());
        reg(&["add", RUN_KEY, "/v", VALUE_NAME, "/t", "REG_SZ", "/d", &value, "/f"])?
    } else {
        // Déjà absente = succès.
        if !autostart_get()? {
            return Ok(());
        }
        reg(&["delete", RUN_KEY, "/v", VALUE_NAME, "/f"])?
    };
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}
