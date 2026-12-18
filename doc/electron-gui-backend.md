# Electron GUI Backend for GNU Emacs

## Status and scope

This document describes a possible future architecture for a native Electron-backed GNU Emacs frame. It is a design proposal, not an implementation plan tied to a specific Emacs release. The current application still runs `emacs -nw` in a `node-pty` pseudo-terminal and renders terminal output with xterm.js.

A native backend would be a substantial GNU Emacs core change, built and maintained against a chosen Emacs source revision. Internal structures, callback names, configure options, and event-loop APIs can change between revisions. Confirm each detail against that revision's `src/` sources before coding. Relevant upstream entry points include [`src/dispextern.h`](https://github.com/emacs-mirror/emacs/blob/master/src/dispextern.h), [`src/frame.h`](https://github.com/emacs-mirror/emacs/blob/master/src/frame.h), [`src/termhooks.h`](https://github.com/emacs-mirror/emacs/blob/master/src/termhooks.h), and the existing PGTK backend (`src/pgtkterm.c`, `src/pgtkfns.c`).

## Why a native GUI backend?

A terminal frontend is a good proof of concept, but the terminal grid constrains rendering. A native display backend could give Emacs direct pixel-level control over its frames and support mixed or variable-pitch text, child frames (including `posframe`), images, and smooth scrolling without encoding the display as terminal cells.

Electron would own the OS window and GPU-capable renderer. Emacs would remain responsible for editing, redisplay decisions, faces, fonts, and input semantics.

## How Emacs display backends fit in

Emacs routes display operations through backend-specific frame and terminal state and a redisplay interface:

- `struct redisplay_interface` in `src/dispextern.h` provides display hooks called by Emacs's redisplay engine.
- `struct terminal` and `struct frame` in the display/frame headers describe a display connection and an individual frame. A new backend will need backend-specific state reachable from the frame's output data.
- The redisplay engine (including `src/xdisp.c`) builds glyph matrices, resolves faces and fonts, and uses the selected backend's hooks to present the result.

The redisplay engine should not need to know whether a frame is presented by X11, PGTK, Windows, or Electron. The Electron backend translates its display operations into protocol messages for the host renderer.

Treat these interfaces as internal implementation details, not a stable external plugin API. The exact division of responsibilities among headers and source files should follow the selected Emacs revision and existing backends.

## Proposed C backend

### Register the display type and lifecycle

Add an Electron output method to `enum output_method` in `src/termhooks.h`, then implement backend lifecycle and frame operations in new files such as:

- `src/electronterm.h` and `src/electronterm.c`: terminal creation/deletion, frame output state, display connection, and redisplay hooks.
- `src/electronfns.c`: Lisp-visible frame creation and backend-specific display queries, following the existing backend conventions.
- `src/electronselect.c` (if needed): clipboard/selection integration.

The names and exact set of files are provisional. Emacs's existing frame creation and `window-system` dispatch paths must be updated so an Electron frame selects the new output method.

### Implement the redisplay interface

The Electron redisplay interface should serialize drawing operations and send them to the host. Candidate operations and their conceptual payloads:

| Redisplay operation | Purpose | Example renderer payload |
| --- | --- | --- |
| Glyph-string drawing | Draw a run of glyphs sharing face/font properties | `{x, y, width, height, font_id, foreground, background, text, underline}` |
| Window cursor drawing | Draw a block, hollow, bar, or horizontal-bar cursor | `{window_id, x, y, width, height, cursor_type, color}` |
| Frame/area clearing | Clear dirty rectangles before drawing | `{rect: [x, y, width, height], background}` |
| Scroll-run handling | Move or redraw a rectangular region | `{source_y, destination_y, height}` |
| Display flush | Finish one redisplay transaction | `COMMIT_FRAME` |
| Frame cursor definition | Set the host pointer shape | `{cursor_shape}` |

These are protocol concepts, not guaranteed callback names. Map them to the callbacks actually present in `struct redisplay_interface` for the chosen Emacs revision.

Batch operations until the flush hook and commit a frame atomically in the renderer. This keeps intermediate redisplay work from appearing as flicker or tearing. Scroll-copy operations can be an optimization; the renderer must still be able to redraw the affected region correctly.

### Fonts and text metrics

Emacs must know glyph advances, ascent/descent, and line metrics before laying out text and windows. Reusing the existing FreeType/HarfBuzz font drivers may be possible on supported headless builds, but that must be verified for the target configuration; font-driver availability and display requirements depend on build options.

The host renderer must use metrics compatible with those used by Emacs. Font identity, shaping, fallback, ligatures, DPI scaling, and variable-pitch runs all need an explicit policy. Otherwise, pixel positions and line wrapping can drift even if both sides select a nominally identical font.

### Event-loop integration

The Electron host sends input and window events to Emacs. The backend must integrate the connection with Emacs's input loop using the fd/event registration and socket-read hooks available in the selected source revision. Conceptually, a read callback decodes messages and translates them into Emacs input events such as:

- key press and text input
- mouse click, motion, and wheel
- frame resize and scale-factor changes
- focus changes
- close/delete-window requests

Use Emacs's normal event queue APIs to deliver these events. A Unix domain socket is a reasonable first transport on Linux and macOS. For Windows, choose a supported transport such as a named pipe or local socket and hide platform differences behind the backend transport layer.

## Host-side Electron architecture

Keep the current Electron process split:

```text
GNU Emacs GUI backend
        │ framed display/input protocol
        ▼
Electron main process
        │ context-isolated IPC
        ▼
preload bridge
        │ narrow typed API
        ▼
renderer (Canvas2D first; GPU renderer later)
        │
        ▼
BrowserWindow
```

The main process owns the local connection and window lifecycle. The preload bridge exposes only the required operations. The renderer applies display updates and reports input, resize, focus, and close events back through the bridge.

The existing PTY/xterm.js implementation should remain usable as a fallback while the native protocol is experimental.

## Wire protocol

Start with a small, versioned protocol over a local socket. A simple binary frame can use a fixed header such as:

```text
u8 opcode | u32 payload_length | payload bytes
```

Specify byte order, maximum message size, string encoding, numeric units, and protocol version. Initial opcodes should cover:

1. handshake/version negotiation and display metrics
2. frame creation, resize, and deletion
3. begin-frame, clear, glyph-run, cursor, scroll, and commit-frame
4. keyboard, text input, mouse, wheel, focus, and close events

Batch outgoing commands in a bounded per-frame buffer and define what happens when the buffer fills. Avoid assuming that a fixed-size scratch buffer or allocation-free serialization is automatically safe: glyph runs and images can be large, so overflow and backpressure need explicit handling.

## Build configuration

Add an opt-in `--with-electron` configure option only after the backend has a defined dependency model. Wire its objects and feature macros into the appropriate build files, and keep it independent of GTK/X11 libraries if the implementation truly needs none. Reuse font drivers such as FreeType/HarfBuzz only when configure checks and runtime behavior confirm they work for that build.

## Suggested development sequence

1. **Choose and pin an Emacs revision.** Read its PGTK backend, frame/output-method registration, redisplay interface, font drivers, and input-loop APIs.
2. **Write a protocol specification.** Define framing, versioning, metrics, errors, lifecycle, and a minimal glyph/cursor event set before writing the renderer.
3. **Build a minimal backend skeleton.** Add configure wiring and lifecycle code, then create one Electron frame and clear it to a solid color.
4. **Render text and cursor.** Add glyph runs and cursor updates; verify font metrics, DPI scaling, and redraw correctness.
5. **Add input and window events.** Implement keyboard/text input, mouse, resize, focus, and close handling.
6. **Add optimization and richer features.** Introduce scroll copying, child frames, images, clipboard/selection, and GPU rendering only after the basic protocol is reliable.
7. **Keep the terminal path as fallback.** Test both implementations and document which build/runtime capabilities are required by each.

## Main risks

- GNU Emacs backend APIs are internal and change across versions; carrying a fork has ongoing merge and maintenance costs.
- Electron and Emacs must agree on font metrics, DPI, coordinate spaces, and text shaping to prevent layout drift.
- Socket backpressure, renderer crashes, partial messages, and frame lifecycle must not block or corrupt Emacs redisplay.
- Electron window close, Emacs frame deletion, and process shutdown need a single well-defined lifecycle.
- A new native backend is not a small extension to the current TypeScript application; it requires building and distributing a custom Emacs binary.
