# Contributing to AeroIsland

Thanks for helping improve **AeroIsland**!

## Reporting Bugs
1. Open a GitHub Issue with your **Windows 11 version/build**, **display resolution/DPI scaling**, and **AeroIsland version**.
2. Include clear steps to reproduce, expected behavior, and screenshots/screen recordings when helpful.

## Requesting Features
Open an issue describing the workflow you'd like to improve and how it should behave in the idle, compact, or expanded Island states.

## Submitting Pull Requests
1. Fork the repository and create a feature branch from `main`.
2. Keep changes focused and verify both frontend and Rust backend compile cleanly:
   ```powershell
   npm run build
   cargo check --manifest-path src-tauri/Cargo.toml
   ```
3. Never commit `node_modules/`, `dist/`, `src-tauri/target/`, compiled `.exe`/`.dll`/`.msi` binaries, or personal `settings.json` files.
4. Open a pull request with a concise summary of what changed and how you tested it.
