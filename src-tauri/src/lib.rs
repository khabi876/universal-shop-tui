use serde::Serialize;
use sha2::{Digest, Sha256};

#[derive(Debug, Serialize)]
pub struct RuntimeInfo {
    pub app_name: &'static str,
    pub version: &'static str,
    pub platform: &'static str,
    pub arch: &'static str,
}

#[tauri::command]
fn get_runtime_info() -> RuntimeInfo {
    RuntimeInfo {
        app_name: "Universal Shop TUI",
        version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

#[tauri::command]
fn hash_activation_key(raw_key: String) -> String {
    let normalized = raw_key.trim().to_uppercase();
    let mut hasher = Sha256::new();
    hasher.update(normalized.as_bytes());
    hex::encode(hasher.finalize())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            get_runtime_info,
            hash_activation_key
        ])
        .run(tauri::generate_context!())
        .expect("error while running Universal Shop TUI");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_activation_keys_deterministically() {
        let a = hash_activation_key("  abcd-1234 ".to_string());
        let b = hash_activation_key("ABCD-1234".to_string());
        assert_eq!(a, b);
        assert_eq!(a.len(), 64);
    }
}
