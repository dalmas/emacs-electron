export interface PtyLifecycleState<TProcess extends { kill(): void } = { kill(): void }> {
  process: TProcess | null;
  dataListener: { dispose(): void } | null;
}

export function stopPty<TProcess extends { kill(): void }>(state: PtyLifecycleState<TProcess>): void {
  state.dataListener?.dispose();
  state.dataListener = null;

  const process = state.process;
  state.process = null;
  process?.kill();
}

export function registerWindowClose(
  registerCloseListener: (listener: () => void) => unknown,
  clearWindow: () => void,
  stopPty: () => void,
): void {
  registerCloseListener(() => {
    clearWindow();
    stopPty();
  });
}
