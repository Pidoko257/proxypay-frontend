/**
 * Dev-only logger — Issue #1106.
 * Sensitive transaction data must not reach production DevTools, so every
 * level is a no-op unless running a Vite development build.
 */
const isDev = (): boolean =>
  typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV)

export const logger = {
  log: (...args: unknown[]): void => { if (isDev()) console.log(...args) },
  info: (...args: unknown[]): void => { if (isDev()) console.info(...args) },
  debug: (...args: unknown[]): void => { if (isDev()) console.debug(...args) },
  warn: (...args: unknown[]): void => { if (isDev()) console.warn(...args) },
  error: (...args: unknown[]): void => { if (isDev()) console.error(...args) },
}
