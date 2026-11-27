use std::fs;
use zed_extension_api::{self as zed, LanguageServerId, Result};

const SERVER_JS: &str = include_str!("../lsp/dist/server.cjs");
const SERVER_FILE: &str = concat!("wxml-lsp-", env!("CARGO_PKG_VERSION"), ".cjs");

struct WxmlZedExtension;

impl WxmlZedExtension {
    fn ensure_server_script() -> Result<String> {
        let cwd = std::env::current_dir()
            .map_err(|err| format!("failed to read extension work dir: {err}"))?;
        let script_path = cwd.join(SERVER_FILE);
        let needs_write = match fs::metadata(&script_path) {
            Ok(meta) => meta.len() != SERVER_JS.len() as u64,
            Err(_) => true,
        };
        if needs_write {
            fs::write(&script_path, SERVER_JS)
                .map_err(|err| format!("failed to write {SERVER_FILE}: {err}"))?;
        }
        Ok(script_path.to_string_lossy().into_owned())
    }
}

impl zed::Extension for WxmlZedExtension {
    fn new() -> Self {
        Self
    }

    fn language_server_command(
        &mut self,
        _language_server_id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<zed::Command> {
        let node = zed::node_binary_path()?;
        let server_script = Self::ensure_server_script()?;
        Ok(zed::Command {
            command: node,
            args: vec![server_script, "--stdio".to_string()],
            env: worktree.shell_env(),
        })
    }
}

zed::register_extension!(WxmlZedExtension);
