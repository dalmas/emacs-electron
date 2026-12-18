import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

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

interface KeyPassthroughEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

function encodeKeyPassthrough(evt: KeyPassthroughEvent): string | undefined {
  if (evt.key.length === 1) {
    let sequence = evt.key;
    if (evt.ctrlKey) {
      const code = evt.key.toUpperCase().charCodeAt(0);
      if (code >= 64 && code <= 126) {
        sequence = String.fromCharCode(code & 0x1f);
      } else if (evt.key === ' ') {
        sequence = '\x00';
      } else if (evt.key === '?') {
        sequence = '\x7f';
      }
    }
    return evt.altKey ? `\x1b${sequence}` : sequence;
  }

  if (evt.key === 'Enter') {
    return evt.altKey ? '\x1b\r' : '\r';
  }
  if (evt.key === 'Backspace') {
    const sequence = evt.ctrlKey ? '\x08' : '\x7f';
    return evt.altKey ? `\x1b${sequence}` : sequence;
  }
  if (evt.key === 'Escape') {
    return evt.altKey ? '\x1b\x1b' : '\x1b';
  }
  if (evt.key === 'Tab') {
    if (!evt.ctrlKey && !evt.altKey) {
      return evt.shiftKey ? '\x1b[Z' : '\t';
    }
    if (evt.altKey && !evt.ctrlKey && !evt.shiftKey) {
      return '\x1b\t';
    }
    const modifier = 1 + Number(evt.shiftKey) + 2 * Number(evt.altKey) + 4 * Number(evt.ctrlKey);
    return `\x1b[1;${modifier}I`;
  }

  const modifier = 1 + Number(evt.shiftKey) + 2 * Number(evt.altKey) + 4 * Number(evt.ctrlKey);
  const arrows: Record<string, string> = {
    ArrowUp: 'A',
    ArrowDown: 'B',
    ArrowRight: 'C',
    ArrowLeft: 'D',
    Home: 'H',
    End: 'F',
  };
  if (evt.key in arrows) {
    return `\x1b[1;${modifier}${arrows[evt.key]}`;
  }

  const tildeKeys: Record<string, string> = {
    Insert: '2',
    Delete: '3',
    PageUp: '5',
    PageDown: '6',
    F5: '15',
    F6: '17',
    F7: '18',
    F8: '19',
    F9: '20',
    F10: '21',
    F11: '23',
    F12: '24',
  };
  if (evt.key in tildeKeys) {
    return `\x1b[${tildeKeys[evt.key]};${modifier}~`;
  }

  const functionKeys: Record<string, string> = {
    F1: 'P',
    F2: 'Q',
    F3: 'R',
    F4: 'S',
  };
  if (evt.key in functionKeys) {
    return `\x1b[1;${modifier}${functionKeys[evt.key]}`;
  }

  return undefined;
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

term.parser.registerOscHandler(52, (data) => {
  const separator = data.indexOf(';');
  if (separator === -1) {
    return false;
  }

  const selection = data.slice(0, separator);
  const encoded = data.slice(separator + 1);
  if (!['c', 'p', 's', '0', '1', '2'].includes(selection)) {
    return false;
  }
  if (encoded === '?') {
    return true;
  }

  try {
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    window.emacsBridge?.writeClipboard(text);
    return true;
  } catch (error) {
    console.error('[renderer] Failed to decode OSC 52 clipboard data:', error);
    return false;
  }
});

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
  if (key === 'c') {
    const selection = term.getSelection();
    if (selection) {
      window.emacsBridge?.writeClipboard(selection);
    }
  } else {
    void window.emacsBridge?.readClipboard().then((text) => term.paste(text)).catch((error) => {
      console.error('[renderer] Failed to read system clipboard:', error);
    });
  }
});
