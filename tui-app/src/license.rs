use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LicenseEntitlement {
    pub terminal_id: String,
    pub shop_id: String,
    pub shop_name: String,
    pub enabled_modules: Vec<String>,
    pub permissions: Vec<String>,
    pub issued_at: String,
    pub offline_grace_until: String,
    pub license_expires_at: Option<String>,
    pub status: String,
}

#[derive(Debug, Deserialize)]
struct ApiResponse {
    ok: bool,
    error: Option<String>,
    entitlement: Option<LicenseEntitlement>,
}

pub fn default_api_url() -> String {
    std::env::var("UNIVERSAL_SHOP_LICENSE_API")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "https://universal-shop-license-api.malikkhubaib702.workers.dev".to_string())
}

pub fn is_offline_grace_valid(ent: &LicenseEntitlement) -> bool {
    if ent.status != "active" {
        return false;
    }
    match DateTime::parse_from_rfc3339(&ent.offline_grace_until) {
        Ok(until) => until.with_timezone(&Utc) > Utc::now(),
        Err(_) => false,
    }
}

pub fn activate_online(
    api_base: &str,
    raw_key: &str,
    terminal_name: &str,
) -> Result<LicenseEntitlement, String> {
    let url = format!("{}/v1/activate", api_base.trim_end_matches('/'));
    let body = serde_json::json!({
        "activation_key": raw_key.trim().to_uppercase(),
        "terminal_name": terminal_name.trim(),
        "machine_fingerprint": std::env::var("COMPUTERNAME").unwrap_or_else(|_| "windows-pc".into()),
    });

    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(12))
        .build();

    let resp = agent
        .post(&url)
        .send_json(body)
        .map_err(|e| match e {
            ureq::Error::Status(_, r) => r
                .into_json::<ApiResponse>()
                .ok()
                .and_then(|j| j.error)
                .unwrap_or_else(|| "Activation rejected by server.".to_string()),
            ureq::Error::Transport(_) => {
                "Cannot reach licensing server. First-time activation requires internet access."
                    .to_string()
            }
        })?;

    let parsed: ApiResponse = resp
        .into_json()
        .map_err(|_| "Invalid response from licensing server.".to_string())?;

    if !parsed.ok {
        return Err(parsed.error.unwrap_or_else(|| "Activation failed.".to_string()));
    }
    parsed
        .entitlement
        .ok_or_else(|| "Server did not return an entitlement token.".to_string())
}

pub fn verify_online(api_base: &str, terminal_id: &str) -> Result<LicenseEntitlement, (bool, String)> {
    let url = format!("{}/v1/verify", api_base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(8))
        .build();

    let resp = agent
        .post(&url)
        .send_json(serde_json::json!({ "terminal_id": terminal_id }))
        .map_err(|e| match e {
            ureq::Error::Status(_, r) => {
                let msg = r
                    .into_json::<ApiResponse>()
                    .ok()
                    .and_then(|j| j.error)
                    .unwrap_or_else(|| "Terminal revoked or invalid.".to_string());
                (true, msg) // Hard server rejection -> lock app
            }
            ureq::Error::Transport(_) => (false, "Offline — using grace period if valid.".to_string()),
        })?;

    let parsed: ApiResponse = resp
        .into_json()
        .map_err(|_| (false, "Invalid verify response.".to_string()))?;

    if !parsed.ok {
        return Err((true, parsed.error.unwrap_or_else(|| "Verification denied.".to_string())));
    }
    parsed
        .entitlement
        .ok_or_else(|| (false, "Missing entitlement payload.".to_string()))
}
