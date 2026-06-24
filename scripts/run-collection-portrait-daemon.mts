/**
 * In-process portrait daemon with parallel workers (no per-portrait tsx cold start).
 * The Admin API backend queues and throttles — no client-side rate limiting.
 *
 * Env:
 *   PORTRAIT_DAEMON_CONCURRENCY=12  parallel Admin API jobs (default 12)
 *   PORTRAIT_DAEMON_DELAY=0         pause after success (seconds)
 *   PORTRAIT_DAEMON_ERROR_DELAY=2   pause after failure (seconds)
 */
import fs from "node:fs";
import path from "node:path";
import {
  claimCharacter,
  generatePortraitForCandidate,
  listMysteryCandidates,
  loadEnv,
  releaseClaim,
  root,
} from "./portrait-generation-lib.mts";

loadEnv();

const logDir = path.join(root, ".tmp/gacha/cron");
const logFile = path.join(logDir, "portrait-generation.log");

function log(line: string): void {
  fs.mkdirSync(logDir, { recursive: true });
  fs.appendFileSync(logFile, `${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")} ${line}\n`);
}

const concurrency = Math.max(1, Number(process.env.PORTRAIT_DAEMON_CONCURRENCY ?? 12) || 12);
const successDelayMs = Math.max(0, Number(process.env.PORTRAIT_DAEMON_DELAY ?? 0) || 0) * 1000;
const errorDelayMs = Math.max(0, Number(process.env.PORTRAIT_DAEMON_ERROR_DELAY ?? 2) || 0) * 1000;

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function worker(workerId: number): Promise<void> {
  for (;;) {
    const candidates = await listMysteryCandidates();
    if (!candidates.length) return;

    const target = candidates.find((c) => claimCharacter(c.characterId));
    if (!target) {
      await sleep(100);
      continue;
    }

    try {
      const result = await generatePortraitForCandidate(target, { log: false });
      if ("done" in result && result.done) return;

      if (result.ok) {
        log(
          `daemon ok: ${result.characterId} model=${result.modelId} elapsed=${result.elapsedSec.toFixed(0)}s (remaining=${result.remaining}, worker=${workerId})`,
        );
        if (successDelayMs > 0) await sleep(successDelayMs);
      } else {
        log(
          `daemon error: ${result.characterId ?? "?"} ${result.error} (remaining=${result.remaining}, worker=${workerId})`,
        );
        if (errorDelayMs > 0) await sleep(errorDelayMs);
      }
    } finally {
      releaseClaim(target.characterId);
    }
  }
}

async function main(): Promise<void> {
  log(`daemon start concurrency=${concurrency} successDelay=${successDelayMs}ms errorDelay=${errorDelayMs}ms`);
  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i + 1)));
  log("daemon done: backlog complete");
}

main().catch((err) => {
  log(`daemon fatal: ${String(err)}`);
  process.exit(1);
});
