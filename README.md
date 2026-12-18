# Emacs Electron

Emacs Electron is a desktop prototype that runs GNU Emacs in terminal mode inside an Electron window. It uses `node-pty` to launch `emacs -nw` and xterm.js to render the terminal. The goal is to preserve normal Emacs terminal behavior while exploring a web-based desktop interface.

This is a terminal-based prototype, not a native web editor: Emacs still owns the editing experience and emits terminal control sequences, which xterm.js renders.

## Requirements

- Node.js 18 or newer and npm
- GNU Emacs available as `emacs` on `PATH`
- A desktop environment supported by Electron

The current PTY launcher uses `/usr/bin/env`, so the implementation is Unix/Linux-focused.

## Run

```sh
npm install
npm start
```

`npm start` builds the Electron main/preload TypeScript files and Vite renderer, then launches Electron. To build without starting the app:

```sh
npm run build
```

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

## Project scope

The current milestone is the Emacs-in-a-terminal proof of concept. It does not yet expose Emacs buffers, faces, overlays, or completion UI as structured web components. A future custom protocol could provide those richer UI integrations while retaining the PTY implementation as a fallback.
