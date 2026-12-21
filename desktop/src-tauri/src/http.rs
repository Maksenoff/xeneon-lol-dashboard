//! Transport HTTP vers Riot et Data Dragon, avec liste blanche stricte.
//! Seuls `*.api.riotgames.com` (régions/plateformes connues) et `ddragon.leagueoflegends.com`
//! sont joignables ; la clé API est ajoutée ici et uniquement pour Riot ; aucune redirection suivie.

use std::collections::HashMap;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use url::Url;

const PLATFORMS: &[&str] = &[
    "euw1", "eun1", "tr1", "ru", "me1", "na1", "br1", "la1", "la2", "kr", "jp1", "oc1", "ph2", "sg2", "th2", "tw2", "vn2",
];
const REGIONS: &[&str] = &["europe", "americas", "asia", "sea"];
const DDRAGON_HOST: &str = "ddragon.leagueoflegends.com";
/// En-têtes de réponse utiles au limiteur de débit ; le reste n'est pas transmis.
const EXPOSED_HEADERS: &[&str] = &[
    "x-app-rate-limit",
    "x-app-rate-limit-count",
    "x-method-rate-limit",
    "x-method-rate-limit-count",
    "x-rate-limit-type",
    "retry-after",
];

#[derive(Deserialize)]
#[serde(tag = "target", rename_all = "lowercase")]
pub enum HttpRequest {
    Riot { host: String, path: String, query: Option<HashMap<String, String>> },
    Ddragon { path: String },
}

#[derive(Serialize)]
pub struct HttpResponse {
    status: u16,
    headers: HashMap<String, String>,
    body: String,
}

pub struct HttpState {
    client: reqwest::Client,
}

impl HttpState {
    pub fn new() -> Result<Self, reqwest::Error> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .redirect(reqwest::redirect::Policy::none())
            .user_agent("xeneon-lol-desktop")
            .build()?;
        Ok(Self { client })
    }
}

/// Chemin acceptable : absolu, sans requête/fragment/antislash/contrôle, sans segment « .. ».
fn is_safe_path(path: &str) -> bool {
    path.starts_with('/')
        && !path.starts_with("//")
        && !path.contains(['?', '#', '\\'])
        && !path.chars().any(|c| c.is_control() || c == ' ')
        && !path.split('/').any(|s| s == ".." || s.eq_ignore_ascii_case("%2e%2e"))
}

/// Construit l'URL finale en refusant toute destination hors liste blanche.
pub fn build_url(req: &HttpRequest) -> Result<Url, String> {
    let (host, path, query) = match req {
        HttpRequest::Riot { host, path, query } => {
            if !PLATFORMS.contains(&host.as_str()) && !REGIONS.contains(&host.as_str()) {
                return Err("host_not_allowed".into());
            }
            (format!("{host}.api.riotgames.com"), path, query.as_ref())
        }
        HttpRequest::Ddragon { path } => (DDRAGON_HOST.to_string(), path, None),
    };
    if !is_safe_path(path) {
        return Err("bad_path".into());
    }
    let mut url = Url::parse(&format!("https://{host}")).map_err(|_| "bad_host".to_string())?;
    url.set_path(path);
    if let Some(q) = query {
        let mut pairs = url.query_pairs_mut();
        for (k, v) in q {
            pairs.append_pair(k, v);
        }
    }
    // Ceinture et bretelles : l'URL finale doit rester sur l'hôte voulu.
    if url.scheme() != "https" || url.host_str() != Some(host.as_str()) {
        return Err("host_not_allowed".into());
    }
    Ok(url)
}

#[tauri::command]
pub async fn http_request(state: tauri::State<'_, HttpState>, req: HttpRequest) -> Result<HttpResponse, String> {
    let url = build_url(&req)?;
    let mut builder = state.client.get(url).header("Accept", "application/json");
    if matches!(req, HttpRequest::Riot { .. }) {
        let key = crate::secrets::get()?.ok_or_else(|| "no_key".to_string())?;
        builder = builder.header("X-Riot-Token", key);
    }
    let res = builder.send().await.map_err(|e| format!("network: {}", e.without_url()))?;
    let status = res.status().as_u16();
    let headers = EXPOSED_HEADERS
        .iter()
        .filter_map(|h| res.headers().get(*h).and_then(|v| v.to_str().ok()).map(|v| ((*h).to_string(), v.to_string())))
        .collect();
    let body = res.text().await.map_err(|e| format!("network: {}", e.without_url()))?;
    Ok(HttpResponse { status, headers, body })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn riot(host: &str, path: &str) -> HttpRequest {
        HttpRequest::Riot { host: host.into(), path: path.into(), query: None }
    }

    #[test]
    fn construit_les_urls_autorisees() {
        let u = build_url(&riot("europe", "/riot/account/v1/accounts/by-riot-id/Mak%20x/EUW")).unwrap();
        assert_eq!(u.as_str(), "https://europe.api.riotgames.com/riot/account/v1/accounts/by-riot-id/Mak%20x/EUW");
        let u = build_url(&HttpRequest::Ddragon { path: "/api/versions.json".into() }).unwrap();
        assert_eq!(u.as_str(), "https://ddragon.leagueoflegends.com/api/versions.json");
    }

    #[test]
    fn ajoute_la_requete_encodee() {
        let mut q = HashMap::new();
        q.insert("count".to_string(), "20".to_string());
        let u = build_url(&HttpRequest::Riot { host: "euw1".into(), path: "/x".into(), query: Some(q) }).unwrap();
        assert_eq!(u.as_str(), "https://euw1.api.riotgames.com/x?count=20");
    }

    #[test]
    fn refuse_les_hotes_hors_liste() {
        for host in ["evil", "euw1.evil.com/x", "euw1.api.riotgames.com@evil.com", "", "EUW1", "localhost"] {
            assert_eq!(build_url(&riot(host, "/x")).unwrap_err(), "host_not_allowed", "{host}");
        }
    }

    #[test]
    fn refuse_les_chemins_dangereux() {
        for path in ["x", "//evil.com/x", "/a/../b", "/a?b=1", "/a#b", "/a\\b", "/a b", "/a\nb", "/%2e%2e/x"] {
            assert_eq!(build_url(&riot("euw1", path)).unwrap_err(), "bad_path", "{path}");
        }
    }
}
