mod commands;
mod core;
mod plugins;
mod state;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            std::fs::create_dir_all(&dir)?;
            let store = core::hosts::store::HostStore::open(dir.join("hosts.json"))
                .map_err(|e| format!("ShellDock cannot open the host file: {e}"))?;
            let settings = core::settings::store::SettingsStore::open(dir.join("settings.json"))
                .map_err(|e| format!("ShellDock cannot open the settings file: {e}"))?;
            app.manage(state::AppState::new(store, settings, dir));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::hosts::list_hosts,
            commands::hosts::create_host,
            commands::hosts::update_host,
            commands::hosts::duplicate_host,
            commands::hosts::delete_host,
            commands::hosts::rename_group,
            commands::hosts::delete_group,
            commands::fingerprints::probe_host_key,
            commands::fingerprints::accept_host_key,
            commands::fingerprints::clear_host_key,
            commands::import::scan_ssh_config,
            commands::import::import_hosts,
            commands::secrets::set_host_password,
            commands::secrets::clear_host_password,
            commands::sessions::start_session,
            commands::sessions::write_session,
            commands::sessions::resize_session,
            commands::sessions::close_session,
            commands::settings::get_settings,
            commands::settings::save_settings,
            commands::sftp::sftp_connect,
            commands::sftp::sftp_list,
            commands::sftp::sftp_mkdir,
            commands::sftp::sftp_delete,
            commands::sftp::sftp_rename,
            commands::sftp::sftp_download,
            commands::sftp::sftp_upload,
            commands::sftp::sftp_disconnect,
            commands::run::run_host_command,
            commands::tunnels::start_tunnel,
            commands::tunnels::stop_tunnel,
        ])
        .run(tauri::generate_context!())
        .expect("ShellDock failed to start");
}
