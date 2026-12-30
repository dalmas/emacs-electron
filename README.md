# Emacs Electron

Emacs Electron is a desktop prototype that runs GNU Emacs in terminal mode inside an Electron window. It uses `node-pty` to launch `emacs -nw` and xterm.js to render the terminal. The goal is to preserve normal Emacs terminal behavior while exploring a web-based desktop interface.

This is a terminal-based prototype, not a native web editor: Emacs still owns the editing experience and emits terminal control sequences, which xterm.js renders.

## Requirements

- Node.js 22 or newer and npm
- GNU Emacs available as `emacs` on `PATH` for development
- A desktop environment supported by Electron

Packaged desktop releases bundle a terminal-only GNU Emacs build together with its standard Lisp runtime and packages. During development, the app continues to launch the system Emacs from `PATH`.

## Run

```sh
npm install
npm start
```

`npm start` builds the Electron main/preload TypeScript files and Vite renderer, then launches Electron. To build without starting the app:

```sh
npm run build
```

On startup failures, the app displays a diagnostic dialog. Development runs require GNU Emacs on `PATH`; packaged builds use their bundled Emacs runtime. If the interface fails to load while running from source, rebuild it with `npm run build`.

## Desktop releases

Pull requests and pushes to `main` run a build on Linux, macOS, and Windows.

The GitHub Actions workflow builds GNU Emacs from the `vendor/emacs` submodule for each target, then builds an AppImage for Linux, a DMG for macOS, and an NSIS installer for Windows. The bundled Emacs disables optional libraries and graphical backends where supported; it still includes the Lisp runtime and standard packages required to run Emacs. To start a release, push a version tag:

```sh
git tag v0.1.0
git push origin v0.1.0
```

The workflow also supports manual runs from the **Actions → Release** page when given an existing `v*` tag. It builds each platform installer and creates a **draft** GitHub Release with the artifacts attached; review and publish the draft when ready. The installers are unsigned.

The Linux AppImage is built on Ubuntu 22.04 to keep its native `node-pty` addon compatible with older glibc-based distributions.

To build a local installer, initialize the source submodule and build Emacs before packaging:

```sh
git submodule update --init --recursive
npm run build:emacs
npm run dist
```

The Emacs build requires Autoconf, Texinfo, GNU Make, a C compiler, and platform-specific build dependencies. On Windows, run the build from an MSYS2 MINGW64 environment with the packages listed in `.github/workflows/release.yml`.

The app starts Emacs in the home directory. Emacs’s normal configuration is loaded. Emacs terminal colors are rendered by xterm.js; the terminal background is transparent so Emacs-provided background colors can show through. Set the default Emacs face in your Emacs configuration to customize its colors, for example:

```elisp
(set-face-attribute 'default nil :background "#282a36" :foreground "#f8f8f2")
```

## Architecture

```text
GNU Emacs (-nw)
      │ terminal input/output
      ▼
 node-pty (Electron main process)
      │ IPC events
      ▼
 preload bridge
      │
      ▼
 xterm.js (renderer) ── rendered in BrowserWindow
```

- **Electron main process — `src/main.ts`** creates the window, starts Emacs in a pseudo-terminal, sets `TERM=xterm-256color` and `COLORTERM=truecolor`, and synchronizes PTY size with the terminal. PTY output is buffered until the renderer reports it is ready. Closing the window stops the PTY; when Emacs exits, the app exits.
- **Preload — `src/preload.ts`** exposes a small `emacsBridge` API using `contextBridge`. The renderer does not get direct Node.js access.
- **Renderer — `src/renderer.ts`** creates the xterm.js terminal, fits it to the window, forwards terminal input to Emacs, and renders Emacs output.
- **HTML and build — `index.html`, `vite.config.ts`, and `tsconfig.json`** provide the renderer entry point and build configuration. Vite writes renderer assets to `dist-renderer/`; TypeScript writes Electron code to `dist/`.

## Input and clipboard

- Ctrl/Alt shortcuts intercepted by Electron are translated into terminal input for Emacs.
- Ctrl+Shift+C copies the current xterm selection; Ctrl+Shift+V pastes system clipboard text.
- Emacs starts with `xterm-mouse-mode` enabled so terminal mouse reports can drive Emacs mouse interactions.
- OSC 52 clipboard writes from terminal output are decoded and sent to Electron’s system clipboard API.
- The xterm viewport scrollbar is hidden; terminal scrolling remains available.

### Linux desktop behavior and verification

The desktop environment or window manager may consume global shortcuts before Electron receives them. Super-key shortcuts, Alt+Tab, workspace-switch bindings, and commonly Alt+F4 therefore may not reach Emacs; their bindings vary by desktop and user configuration. Ctrl+Shift+C/V are app-level clipboard shortcuts and do not reach Emacs. Keyboard translation uses Electron's key value, so behavior can also vary with keyboard layout.

Mouse input follows the xterm.js/PTY path, not native GUI Emacs events. Emacs must have terminal mouse reporting enabled (`xterm-mouse-mode`, enabled at app startup); supported clicks, drags, and wheel events depend on the terminal mouse mode. Native GUI behaviors such as desktop-specific gestures and primary-selection conventions are not provided by this terminal interface.

The automated `npm test` suite verifies key-sequence translation, but does not test compositor shortcut delivery or live mouse input. Validation for this change ran in GNOME Shell 48.7 on Wayland; KDE Plasma and Xfce were not available, and no GUI input automation was present. Cross-desktop behavior is consequently not certified.

To extend the manual check on each desktop/session, run `npm start` and verify Emacs commands such as Ctrl+X Ctrl+S and Alt+X, Ctrl+Shift+C/V copy and paste, mouse click/drag/wheel behavior in a buffer, and the desktop's own Alt+Tab/Alt+F4/workspace shortcuts. Record the desktop version, session type (X11 or Wayland), and any shortcuts consumed by the compositor.

## Project scope

The current milestone is the Emacs-in-a-terminal proof of concept. It does not yet expose Emacs buffers, faces, overlays, or completion UI as structured web components. A future custom protocol could provide those richer UI integrations while retaining the PTY implementation as a fallback.

For a longer-term native frame backend proposal, see [doc/electron-gui-backend.md](doc/electron-gui-backend.md).
