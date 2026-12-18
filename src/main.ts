import { app, BrowserWindow, clipboard, ipcMain } from 'electron';
import * as path from 'path';
import * as pty from 'node-pty';

let mainWindow: BrowserWindow | null = null;
let ptyProcess: pty.IPty | null = null;
let ptyDataListener: pty.IDisposable | null = null;
let rendererReady = false;
let startupBuffer: string[] = [];

function stopPty() {
  ptyDataListener?.dispose();
  ptyDataListener = null;

  const process = ptyProcess;
  ptyProcess = null;
  process?.kill();
}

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
      sandbox: false,
    },
  });

  mainWindow.on('close', () => {
    mainWindow = null;
    stopPty();
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown') {
      if (input.control && input.shift && ['c', 'v'].includes(input.key.toLowerCase())) {
        event.preventDefault();
        mainWindow?.webContents.send('emacs:clipboard-shortcut', input.key.toLowerCase());
        return;
      }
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

  try {
    const emacsArgs = ['-nw', '--eval', '(xterm-mouse-mode 1)'];
    const command = process.platform === 'win32' ? 'emacs' : '/usr/bin/env';
    const args = process.platform === 'win32' ? emacsArgs : ['emacs', ...emacsArgs];

    ptyProcess = pty.spawn(command, args, {
      name: 'xterm-256color',
      cols: 120,
      rows: 40,
      cwd: process.env.HOME || process.env.USERPROFILE || process.cwd(),
      env: {
        ...process.env,
        TERM: 'xterm-256color',
        COLORTERM: 'truecolor',
      },
    });
    console.log('[main] PTY spawned PID:', ptyProcess.pid);
  } catch (err) {
    console.error('[main] Failed to spawn emacs:', err);
  }

  ptyDataListener = ptyProcess?.onData((data) => {
    const window = mainWindow;
    if (!window || window.isDestroyed() || window.webContents.isDestroyed()) {
      return;
    }

    if (!rendererReady) {
      startupBuffer.push(data);
    } else {
      window.webContents.send('emacs:data', data);
    }
  }) ?? null;

  ptyProcess?.onExit(({ exitCode, signal }) => {
    console.log('[main] PTY exited:', exitCode, signal);
    ptyDataListener?.dispose();
    ptyDataListener = null;
    ptyProcess = null;
    app.quit();
  });
}

ipcMain.on('emacs:ready', () => {
  console.log('[main] Renderer ready, flushing', startupBuffer.length, 'chunks');
  rendererReady = true;
  for (const chunk of startupBuffer) {
    mainWindow?.webContents.send('emacs:data', chunk);
  }
  startupBuffer = [];
});

ipcMain.on('emacs:input', (_event, data: string) => {
  ptyProcess?.write(data);
});

ipcMain.on('emacs:resize', (_event, { cols, rows }: { cols: number; rows: number }) => {
  if (cols > 0 && rows > 0) {
    ptyProcess?.resize(cols, rows);
  }
});

ipcMain.handle('clipboard:read', () => clipboard.readText());

ipcMain.on('clipboard:write', (_event, text: unknown) => {
  if (typeof text !== 'string') {
    console.error('[main] Ignoring clipboard write with non-string data');
    return;
  }
  clipboard.writeText(text);
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  stopPty();
  app.quit();
});
