/**
 * Global portrait decode queue — only one collection portrait loads at a time
 * so landing/forge grids with 1000+ characters do not crash the browser.
 */

const MAX_CONCURRENT = 1;

let active = 0;
const waiters: Array<() => void> = [];

export function acquirePortraitLoadSlot(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waiters.push(() => {
      active += 1;
      resolve();
    });
  });
}

export function releasePortraitLoadSlot(): void {
  active = Math.max(0, active - 1);
  const next = waiters.shift();
  if (next) next();
}
