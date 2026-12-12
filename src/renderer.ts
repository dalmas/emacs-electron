import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import '@xterm/xterm/css/xterm.css';

declare global {
  interface Window {
    emacsBridge: {
      sendInput: (data: string) => void;
      resize: (cols: number, rows: number) => void;
      onData: (cb: (data: string) => void) => void;
      onKeyPassthrough: (cb: (evt: any) => void) => void;
    };
  }
}

const term = new Terminal({
  fontFamily: '"JetBrains Mono", "Fira Code", monospace',
  fontSize: 14,
  cursorBlink: false,
  allowProposedApi: true,
});

const fitAddon = new FitAddon();
term.loadAddon(fitAddon);

const container = document.getElementById('terminal')!;
term.open(container);

try {
  term.loadAddon(new WebglAddon());
} catch {
  console.warn('WebGL addon unavailable, falling back to canvas renderer.');
}

fitAddon.fit();
window.emacsBridge.resize(term.cols, term.rows);

// Forward user typing from xterm.js to Emacs PTY
term.onData((data) => {
  window.emacsBridge.sendInput(data);
});

// Render Emacs PTY output in xterm.js
window.emacsBridge.onData((data) => {
  term.write(data);
});

// Handle keys intercepted before Chromium swallowed them (e.g., C-w, C-n, M-x)
window.emacsBridge.onKeyPassthrough((evt) => {
  const key: string = evt.key;
  if (key.length === 1) {
    let seq = key;
    if (evt.ctrlKey) {
      const code = key.toUpperCase().charCodeAt(0);
      if (code >= 64 && code <= 95) {
        seq = String.fromCharCode(code - 64);
      }
    }
    if (evt.altKey) {
      seq = `\x1b${seq}`;
    }
    window.emacsBridge.sendInput(seq);
  }
});

// Keep PTY dimensions synced with Electron window size
window.addEventListener('resize', () => {
  fitAddon.fit();
  window.emacsBridge.resize(term.cols, term.rows);
});

term.focus();
