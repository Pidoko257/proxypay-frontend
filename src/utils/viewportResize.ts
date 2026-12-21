export type DashboardViewportTier = 'mobile' | 'tablet' | 'desktop';

export function classifyDashboardViewport(widthPx: number): DashboardViewportTier {
  if (!Number.isFinite(widthPx) || widthPx < 640) {
    return 'mobile';
  }
  if (widthPx < 1024) {
    return 'tablet';
  }
  return 'desktop';
}

export function createResizeDebouncer(
  callback: (widthPx: number) => void,
  delayMs: number = 150,
): { notify: (widthPx: number) => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    notify(widthPx: number) {
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        callback(widthPx);
      }, delayMs);
    },
    cancel() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
