import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('emacsBridge', {
  signalReady: () => ipcRenderer.send('emacs:ready'),
  sendInput: (data: string) => ipcRenderer.send('emacs:input', data),
  resize: (cols: number, rows: number) => ipcRenderer.send('emacs:resize', { cols, rows }),
  readClipboard: (): Promise<string> => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text: string) => ipcRenderer.send('clipboard:write', text),
  onData: (callback: (data: string) => void) => {
    ipcRenderer.on('emacs:data', (_event, data) => callback(data));
  },
  onKeyPassthrough: (callback: (evt: {
    key: string;
    code: string;
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
  }) => void) => {
    ipcRenderer.on('emacs:key-passthrough', (_event, evt) => callback(evt));
  },
  onClipboardShortcut: (callback: (key: 'c' | 'v') => void) => {
    ipcRenderer.on('emacs:clipboard-shortcut', (_event, key: 'c' | 'v') => callback(key));
  },
});
