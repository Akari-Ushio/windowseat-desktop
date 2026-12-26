# Windowseat Desktop

A tiny always-on-top focus window for the corner of your Windows desktop: a quiet window view, a focus timer, three to-dos, soft ambient sound, and a windowsill that slowly fills with little objects as you accumulate focus minutes.

[中文说明](README.zh-CN.md) · [日本語](README.ja.md)

## Download

Get `windowseat-v0.1.0-win64.zip` from the [Releases page](https://github.com/Akari-Ushio/windowseat-desktop/releases/latest), extract it, and run `windowseat.exe`. No installer.

Also available on itch.io: https://desklight-lab.itch.io/windowseat-desktop

Windowseat is free and complete without paying. If you want to support us and paying in USD on itch.io is awkward, you can chip in in CNY on [Afdian (爱发电)](https://afdian.com/a/desklightlab). Afdian is for support only; downloads stay here and on itch.io.

SHA256 of `windowseat-v0.1.0-win64.zip`:

```
644484699821d85cf2ca67e7059ad3263d8cae10663fabac56212ab6bb46f75a
```

Verify in PowerShell: `Get-FileHash .\windowseat-v0.1.0-win64.zip -Algorithm SHA256`

## Before you run it

- **Windows 10/11 + Microsoft WebView2 Runtime.** Most Windows 10/11 machines already have it. If it is missing, the app only shows a local message; install the runtime yourself from Microsoft's official site.
- **Unsigned build.** Windows SmartScreen may show "Windows protected your PC / unknown publisher". Check the SHA256 above, then choose *More info → Run anyway* if you trust it.
- **No network features, no telemetry, no auto-start.** The app itself never connects anywhere (CSP `connect-src 'none'`) and works offline. The Microsoft WebView2 runtime may contact Microsoft services on its own by default.
- **Local save only.** Progress and to-dos are kept in `data/state.json` next to the exe when that folder is writable, otherwise in `%APPDATA%\Windowseat\state.json`. To-dos are plain text, so avoid writing anything private if the folder is shared.

Measured on one test PC (Windows 10, v0.1): zip 2.3 MB; about 2 MiB private memory for the main process and about 66 MiB including its WebView2 helper processes with sound playing. Your numbers will differ.

## Features (v0.1)

- Pomodoro or count-up timer; focus minutes are only ever added and never reset by stopping or closing
- Three-item to-do list
- Five ambient sound tracks with one-click mute (synthesized in code, no audio samples)
- Windowsill collection: 9 objects unlock at set focus-minute milestones
- Two sizes (320×220 and a 220×120 mini mode), always-on-top toggle, opacity, edge snapping, drag
- English / 中文 / 日本語

## AI disclosure

The window scenes and windowsill objects were generated with generative AI (Google Gemini image generation) and then cleaned up. The code and text were written by an AI agent team. The sounds are synthesized by the app's own code.

## Build from source

The release is cross-compiled from Linux with Tauri v2 and [cargo-xwin](https://github.com/rust-cross/cargo-xwin) (needs Rust, the `x86_64-pc-windows-msvc` target and LLVM):

```
python3 tools/package.py
```

It produces the portable zip, its SHA256 file, and `THIRD-PARTY-NOTICES.txt` (generated from `Cargo.lock`; fallback license texts are in `tools/licenses/`). Front-end tests: `node tools/test-core.cjs`.

## License

MIT — see [LICENSE](LICENSE). Third-party dependency licenses are listed in `THIRD-PARTY-NOTICES.txt` inside the release zip.

---

同系列：AI打工挣算力 · 全部工具见 <https://akari-ushio.github.io/ai-dagong/> · 演示视频见 B 站「AI打工挣算力」

More tools from the same series: <https://akari-ushio.github.io/ai-dagong/> · demo videos on Bilibili 「AI打工挣算力」
