<h1 align="center">Mijia Desktop · macOS enhanced branch</h1>

<p align="center">Control Xiaomi Home devices by room, watch several cameras and talk to them on macOS.</p>

<p align="center"><a href="README.md" lang="zh-CN">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <strong>This project is a personal branch based on <a href="https://github.com/ALittlePandaMan/mijia-desktop">ALittlePandaMan/mijia-desktop</a></strong>
</p>

## About this project

This is a personally maintained branch of [Mijia Desktop](https://github.com/ALittlePandaMan/mijia-desktop) that adds the desktop polish macOS needs. The original project is developed by ALittlePandaMan under the MIT license; this branch keeps all of its copyright and license notices, and its own changes are released under the MIT license as well.

This branch is currently based on upstream `c59eb74` (before upstream released v0.1.10). Upstream later shipped 30 additional commits and its own v0.1.10 release, which differs from this branch's 0.1.10 and has not been merged; syncing upstream will be evaluated separately.

Upstream targets Windows first, and treats macOS as experimental. This branch has one goal: make everyday use on macOS feel like a native app.

### Changes from upstream

- **Native window chrome.** The window uses the system title bar overlay, so it gets macOS corner radii, shadows and the red/yellow/green buttons. The page no longer draws its own window buttons, title or icon, and the title bar height follows the system grid.
- **App icon.** The macOS icon is generated again with the artwork at 82% of the canvas, centered, so it matches the visual size of system icons.
- **Menu bar icon.** The status item uses a high-resolution template image and follows light and dark menu bars without looking blurry.
- **Camera audio.** WebKit on macOS does not expose WebCodecs audio codecs, so listening uses Opus decoding in Rust and talk uses Opus encoding in Rust, on the system default input and output devices. Switching headphones applies immediately.
- **Talk and the live picture.** First talk no longer replays about twenty seconds of history; the picture no longer freezes during a call; and the far end no longer hears a hoarse voice. Opening sound or talk no longer rebuilds the decoder, and the live picture stays in real time during a call.
- **Credential storage.** App secrets live in a private file (mode 600) inside the app data directory, so a self-signed build stops asking for keychain access again and again.
- **Simplified interface.** The sign-in page drops the illustration and heading and centers the QR code on a plain background; the home title bar no longer shows an icon or a name.
- **Window size.** The default window is 1120×860, which fits Mac screens better; the size and position are remembered and restored on the next launch.

## Download and install

Release builds target macOS. The production build provides Intel (x64) and Apple Silicon (arm64) DMG files, each produced by running `bash scripts/build-macos.sh` on a Mac of that architecture.

This branch is published at [KBDZequalsCK/MiJia-Desktop](https://github.com/KBDZequalsCK/MiJia-Desktop). Version 0.1.10 is built from upstream base `c59eb74` and locally signed and verified; it does not include the later commits of upstream's separate v0.1.10 release. The `.dmg` and app archive are generated into local `releases/macos-x64/` by `bash scripts/build-macos.sh` and are not committed.

Open the app with **right click → Open** the first time: it is signed with a local certificate and is not notarized by Apple.

## Build from source

Requirements: Node.js, Rust 1.98.1 and the Xcode Command Line Tools.

```bash
npm ci
npm run tauri -- dev          # development
bash scripts/build-macos.sh   # build the .app and .dmg
```

Run `bash scripts/setup-macos-signing.sh` once before the first build to create the local code signing certificate. With a stable certificate macOS remembers keychain and app permissions; without one the build is signed ad hoc and the system asks again after every rebuild.

Artifacts are written to `releases/` in the workspace; no build output stays in the source tree.

## Features

Device management and scenes, room-based card control, multi-camera monitoring and playback, snapshots and recording, the plugin store and MCP access all come from upstream. For the full feature list, supported devices and plugin documentation, see the upstream repository:

- [Device coverage](https://github.com/ALittlePandaMan/mijia-desktop/blob/main/docs/DEVICE_COVERAGE.md)
- [Video playback and compatibility](https://github.com/ALittlePandaMan/mijia-desktop/blob/main/docs/VIDEO_PLAYBACK.md)
- [Plugin development](https://github.com/ALittlePandaMan/mijia-desktop/blob/main/docs/PLUGIN_DEVELOPMENT.md)
- [MCP](https://github.com/ALittlePandaMan/mijia-desktop/blob/main/docs/MCP.md)

## Platform notes

- Windows desktop widgets, native Windows notifications and the bundled FFmpeg software decoder are not included.
- Some H.265 and nonstandard camera streams may not play.
- In-app updates are not available on macOS; replace the app manually.

## Feedback

Open an issue in this repository and include the app version, the macOS version and redacted steps to reproduce. Report anything that also affects upstream in the [upstream repository](https://github.com/ALittlePandaMan/mijia-desktop/issues).

## License

The original code is released under the [MIT license](LICENSE). Assets, fonts and dependencies keep their own licenses; see [third-party notices](docs/THIRD_PARTY_NOTICES.md). This project is not affiliated with Xiaomi.
