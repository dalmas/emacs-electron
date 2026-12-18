# TODO

The current app is a working Emacs-in-a-terminal prototype. Keep the PTY/xterm.js path usable while developing richer integrations.

## 1. Stabilize the prototype

- [ ] Add focused tests for keyboard-sequence translation, clipboard handling, PTY shutdown, and window-close behavior.
- [ ] Improve startup diagnostics for missing Emacs, PTY spawn failures, and renderer load failures.
- [ ] Verify keyboard shortcuts and mouse behavior across Linux desktop environments; document platform-specific limitations.
- [ ] Exercise copy/paste, OSC 52, terminal resizing, and clean shutdown in repeatable integration tests.
- [x] Add packaging instructions and an automated tagged-release workflow.
- [ ] Test packaged installers on each target OS and document platform-specific caveats.

## 2. Explore a structured Emacs-to-renderer protocol

- [ ] Define a versioned message format for buffer contents, cursor position, faces, and frame/window layout.
- [ ] Prototype sending updates from Emacs to Electron and input actions back to Emacs; compare a local socket with JSON-RPC over the PTY.
- [ ] Preserve the current terminal renderer as a fallback while the protocol is experimental.
- [ ] Document protocol lifecycle, error handling, and compatibility requirements before expanding the renderer.

## 3. Build richer web UI integrations

- [ ] Prototype a web-rendered completion UI by integrating with Emacs completion functions such as `completing-read`.
- [ ] Explore `display-buffer` and `eldoc` integrations for popups and contextual help.
- [ ] Investigate rich rendering for overlays and media, with a way to return to standard Emacs behavior.
- [ ] Evaluate whether an Emacs dynamic module is necessary after validating the protocol prototype.
