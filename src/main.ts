import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import * as pty from 'node-pty';

let mainWindow: BrowserWindow | null = null;
let ptyProcess: pty.IPty | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Prevent Chromium from intercepting standard Emacs keybindings (C-w, C-n, M-f, etc.)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown') {
      // Allow DevTools toggle with Ctrl+Shift+I
      if (input.control && input.shift && input.key.toLowerCase() === 'i') {
        return;
      }
      // Forward all other Ctrl/Alt combinations straight to xterm.js -> Emacs
      if (input.control || input.alt) {
        event.preventDefault();
        mainWindow?.webContents.send('emacs:key-passthrough', {
          key: input.key,
          code: input.code,
          ctrlKey: input.control,
          altKey: input.alt,
          shiftKey: input.shift,
        });
      }
    }
  });

  mainWindow.loadFile(path.join(__dirname, '../dist-renderer/index.html'));

  // Spawn GNU Emacs in terminal mode (-nw)
  const env = {
    ...process.env,
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
  };

  ptyProcess = pty.spawn('emacs', ['-nw'], {
    name: 'xterm-256color',
    cols: 120,
    rows: 40,
    cwd: process.env.HOME || process.cwd(),
    env,
  });

  ptyProcess.onData((data) => {
    mainWindow?.webContents.send('emacs:data', data);
  });

  ptyProcess.onExit(() => {
    app.quit();
  });
}

ipcMain.on('emacs:input', (_event, data: string) => {
  ptyProcess?.write(data);
});

ipcMain.on('emacs:resize', (_event, { cols, rows }: { cols: number; rows: number }) => {
  if (cols > 0 && rows > 0) {
    ptyProcess?.resize(cols, rows);
  }
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  ptyProcess?.kill();
  app.quit();
});
