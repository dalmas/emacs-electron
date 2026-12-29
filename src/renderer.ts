import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { handleClipboardShortcut, handleOsc52Clipboard } from './clipboard';
import { encodeKeyPassthrough, type KeyPassthroughEvent } from './keyboard';

declare global {
  interface Window {
    emacsBridge?: {
      signalReady: () => void;
      sendInput: (data: string) => void;
      resize: (cols: number, rows: number) => void;
      readClipboard: () => Promise<string>;
      writeClipboard: (text: string) => void;
      onData: (cb: (data: string) => void) => void;
      onKeyPassthrough: (cb: (evt: KeyPassthroughEvent) => void) => void;
      onClipboardShortcut: (cb: (key: 'c' | 'v') => void) => void;
    };
  }
}

const term = new Terminal({
  fontFamily: 'Consolas, Menlo, "DejaVu Sans Mono", "Liberation Mono", monospace',
  fontSize: 15,
  allowTransparency: true,
  theme: { background: 'rgba(0, 0, 0, 0)' },
  cursorBlink: true,
});

const fitAddon = new FitAddon();
term.loadAddon(fitAddon);

term.parser.registerOscHandler(52, (data) => handleOsc52Clipboard(
  data,
  (text) => window.emacsBridge?.writeClipboard(text),
  (error) => console.error('[renderer] Failed to decode OSC 52 clipboard data:', error),
));

const container = document.getElementById('terminal')!;

function initTerminal() {
  term.open(container);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      fitAddon.fit();

      if (term.cols < 10 || term.rows < 5) {
        term.resize(120, 40);
      }

      window.emacsBridge?.resize(term.cols, term.rows);
      window.emacsBridge?.signalReady();
      term.focus();
    });
  });
}

window.addEventListener('load', () => {
  document.fonts.ready.then(() => {
    initTerminal();
  });
});

window.addEventListener('resize', () => {
  fitAddon.fit();
  if (term.cols > 0 && term.rows > 0) {
    window.emacsBridge?.resize(term.cols, term.rows);
  }
});

term.onData((data) => {
  window.emacsBridge?.sendInput(data);
});

window.emacsBridge?.onData((data) => {
  term.write(data);
});

window.emacsBridge?.onKeyPassthrough((evt) => {
  const sequence = encodeKeyPassthrough(evt);
  if (sequence !== undefined) {
    window.emacsBridge?.sendInput(sequence);
  }
});

window.emacsBridge?.onClipboardShortcut((key) => {
  void handleClipboardShortcut(key, term, window.emacsBridge, (error) => {
    console.error('[renderer] Failed to read system clipboard:', error);
  });
});
