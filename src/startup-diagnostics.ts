export type StartupFailureKind = 'missing-emacs' | 'pty-spawn' | 'emacs-exit' | 'renderer-load';

export function formatStartupFailure(
  kind: StartupFailureKind,
  details: string,
): { title: string; message: string } {
  switch (kind) {
    case 'missing-emacs':
      return {
        title: 'GNU Emacs was not found',
        message: [
          details,
          'Development launches require `emacs` on PATH. Packaged launches require the bundled Emacs executable and Lisp runtime.',
        ].join('\n\n'),
      };
    case 'pty-spawn':
      return {
        title: 'Could not start GNU Emacs',
        message: [
          'The app could not create a pseudo-terminal for GNU Emacs.',
          details,
          'Check the terminal runtime and permissions, then restart the app.',
        ].join('\n\n'),
      };
    case 'emacs-exit':
      return {
        title: 'GNU Emacs exited unexpectedly',
        message: [
          details,
          'Check your Emacs configuration and restart the app.',
        ].join('\n\n'),
      };
    case 'renderer-load':
      return {
        title: 'Could not load the app interface',
        message: [
          'Electron could not load the terminal interface.',
          details,
          'If running from source, run `npm run build`. Otherwise, reinstall the app.',
        ].join('\n\n'),
      };
  }
}
