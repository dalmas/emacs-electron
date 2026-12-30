import { app, BrowserWindow, clipboard, dialog, ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as pty from 'node-pty';
import { registerWindowClose, stopPty as stopPtySession } from './pty-lifecycle';
import type { PtyLifecycleState } from './pty-lifecycle';
import { formatStartupFailure } from './startup-diagnostics';

let mainWindow: BrowserWindow | null = null;
const ptyState: PtyLifecycleState<pty.IPty> = { process: null, dataListener: null };
let ptyShutdownRequested = false;
let rendererReady = false;
let startupBuffer: string[] = [];

class MissingEmacsError extends Error {}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function hasErrorCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function showStartupFailure(kind: Parameters<typeof formatStartupFailure>[0], details: string): void {
  const diagnostic = formatStartupFailure(kind, details);
  console.error(`[main] ${diagnostic.title}\n${diagnostic.message}`);
  dialog.showErrorBox(diagnostic.title, diagnostic.message);
}

function getBundledEmacs(): { command: string; env: NodeJS.ProcessEnv } | null {
  if (!app.isPackaged) {
    return null;
  }

  const emacsRoot = path.join(process.resourcesPath, 'emacs');
  const command = path.join(
    emacsRoot,
    'bin',
    process.platform === 'win32' ? 'emacs.exe' : 'emacs',
  );
  if (!fs.existsSync(command)) {
    throw new MissingEmacsError(`Bundled GNU Emacs executable not found: ${command}`);
  }

  const shareRoot = path.join(emacsRoot, 'share', 'emacs');
  if (!fs.existsSync(shareRoot)) {
    throw new MissingEmacsError(`Bundled GNU Emacs Lisp runtime not found: ${shareRoot}`);
  }
  const version = fs.readdirSync(shareRoot).find((entry) =>
    fs.existsSync(path.join(shareRoot, entry, 'lisp')),
  );
  if (!version) {
    throw new MissingEmacsError(`Bundled GNU Emacs Lisp runtime not found: ${shareRoot}`);
  }

  const emacsLibexec = path.join(emacsRoot, 'libexec', 'emacs', version);
  const execPaths = fs.existsSync(emacsLibexec)
    ? fs.readdirSync(emacsLibexec, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(emacsLibexec, entry.name))
    : [];
  const binPath = path.join(emacsRoot, 'bin');

  return {
    command,
    env: {
      EMACSLOADPATH: path.join(shareRoot, version, 'lisp'),
      EMACSDATA: path.join(shareRoot, version, 'etc'),
      EMACSDOC: path.join(shareRoot, version, 'etc'),
      ...(execPaths.length > 0 ? { EMACSPATH: execPaths.join(path.delimiter) } : {}),
      PATH: [binPath, process.env.PATH].filter(Boolean).join(path.delimiter),
    },
  };
}

function stopPty() {
  ptyShutdownRequested = true;
  stopPtySession(ptyState);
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

  registerWindowClose(
    (listener) => mainWindow?.on('close', listener),
    () => {
      mainWindow = null;
    },
    stopPty,
  );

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

  let rendererLoadFailureReported = false;
  const rendererPath = path.join(__dirname, '../dist-renderer/index.html');
  const reportRendererLoadFailure = (details: string) => {
    if (rendererLoadFailureReported || !mainWindow || mainWindow.isDestroyed()) {
      return;
    }
    rendererLoadFailureReported = true;
    showStartupFailure('renderer-load', `${rendererPath}\n${details}`);
    app.quit();
  };
  mainWindow.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (isMainFrame) {
        reportRendererLoadFailure(`${errorDescription} (${errorCode})\n${validatedURL}`);
      }
    },
  );
  void mainWindow.loadFile(rendererPath).catch((error: unknown) => {
    reportRendererLoadFailure(getErrorMessage(error));
  });

  try {
    const emacsArgs = ['-nw', '--eval', '(xterm-mouse-mode 1)'];
    const bundledEmacs = getBundledEmacs();
    const command = bundledEmacs?.command
      ?? (process.platform === 'win32' ? 'emacs' : '/usr/bin/env');
    const args = bundledEmacs || process.platform === 'win32'
      ? emacsArgs
      : ['emacs', ...emacsArgs];

    ptyState.process = pty.spawn(command, args, {
      name: 'xterm-256color',
      cols: 120,
      rows: 40,
      cwd: process.env.HOME || process.env.USERPROFILE || process.cwd(),
      env: {
        ...process.env,
        ...bundledEmacs?.env,
        TERM: 'xterm-256color',
        COLORTERM: 'truecolor',
      },
    });
    console.log('[main] PTY spawned PID:', ptyState.process.pid);
  } catch (error) {
    if (error instanceof MissingEmacsError || (!app.isPackaged && hasErrorCode(error, 'ENOENT'))) {
      showStartupFailure('missing-emacs', getErrorMessage(error));
    } else {
      showStartupFailure('pty-spawn', getErrorMessage(error));
    }
    app.quit();
    return;
  }

  ptyState.dataListener = ptyState.process?.onData((data) => {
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

  ptyState.process?.onExit(({ exitCode, signal }) => {
    console.log('[main] PTY exited:', exitCode, signal);
    ptyState.dataListener?.dispose();
    ptyState.dataListener = null;
    ptyState.process = null;
    if (!ptyShutdownRequested) {
      if (!app.isPackaged && exitCode === 127) {
        showStartupFailure(
          'missing-emacs',
          'The `emacs` command was not found on PATH. Install GNU Emacs or add its executable directory to PATH.',
        );
      } else if (exitCode !== 0 || signal) {
        const exitDetails = signal
          ? `GNU Emacs exited with code ${exitCode} after signal ${signal}.`
          : `GNU Emacs exited with code ${exitCode}.`;
        showStartupFailure('emacs-exit', exitDetails);
      }
    }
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
  ptyState.process?.write(data);
});

ipcMain.on('emacs:resize', (_event, { cols, rows }: { cols: number; rows: number }) => {
  if (cols > 0 && rows > 0) {
    ptyState.process?.resize(cols, rows);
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
