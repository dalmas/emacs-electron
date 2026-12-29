export interface ClipboardTerminal {
  getSelection(): string;
  paste(text: string): void;
}

export interface ClipboardBridge {
  readClipboard(): Promise<string>;
  writeClipboard(text: string): void;
}

export async function handleClipboardShortcut(
  key: 'c' | 'v',
  terminal: ClipboardTerminal,
  bridge: ClipboardBridge | undefined,
  onReadError: (error: unknown) => void,
): Promise<void> {
  if (!bridge) {
    return;
  }

  if (key === 'c') {
    const selection = terminal.getSelection();
    if (selection) {
      bridge.writeClipboard(selection);
    }
    return;
  }

  try {
    terminal.paste(await bridge.readClipboard());
  } catch (error) {
    onReadError(error);
  }
}

export function handleOsc52Clipboard(
  data: string,
  writeClipboard: (text: string) => void,
  onDecodeError: (error: unknown) => void,
): boolean {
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
    writeClipboard(text);
    return true;
  } catch (error) {
    onDecodeError(error);
    return false;
  }
}
