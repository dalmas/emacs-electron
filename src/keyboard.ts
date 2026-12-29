export interface KeyPassthroughEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export function encodeKeyPassthrough(evt: KeyPassthroughEvent): string | undefined {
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
