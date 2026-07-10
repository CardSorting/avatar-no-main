/**
 * Global portrait decode queue. A small pool avoids both browser overload and
 * the visible one-card-at-a-time waterfall caused by serial loading.
 */

const MAX_CONCURRENT = 4;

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
