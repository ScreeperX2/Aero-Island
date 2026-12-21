// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Shared lean WebView2 flags applied identically to all windows (avoids 0x8007139F mismatch)
    #[cfg(windows)]
    {
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--disable-extensions --disable-sync --disable-background-networking --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,Translate --js-flags=--max-old-space-size=48",
        );
    }
    aero_island_lib::run()
}
