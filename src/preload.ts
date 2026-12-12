import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('emacsBridge', {
  sendInput: (data: string) => ipcRenderer.send('emacs:input', data),
  resize: (cols: number, rows: number) => ipcRenderer.send('emacs:resize', { cols, rows }),
  onData: (callback: (data: string) => void) => {
    ipcRenderer.on('emacs:data', (_event, data) => callback(data));
  },
  onKeyPassthrough: (callback: (evt: any) => void) => {
    ipcRenderer.on('emacs:key-passthrough', (_event, evt) => callback(evt));
  },
});
