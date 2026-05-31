import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(rootDir, 'backend');
const requestedBackendPort = Number(process.env.PORT || '4000');
const requestedFrontendPort = Number(process.env.NEXT_PORT || process.env.PORT_FRONTEND || '3000');
const shouldPinBackendPort = Boolean(process.env.PORT);
const shouldPinFrontendPort = Boolean(process.env.NEXT_PORT || process.env.PORT_FRONTEND);

const children = new Map();
let shuttingDown = false;
let backendPort = requestedBackendPort;
let frontendPort = requestedFrontendPort;
let avatarApiUrl = process.env.NEXT_PUBLIC_AVATAR_API_URL || `http://localhost:${backendPort}/api/avatar`;

function log(scope, message) {
  process.stdout.write(`[${scope}] ${message}`);
}

function spawnService(name, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: options.cwd || rootDir,
    env: {
      ...process.env,
      ...options.env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });

  children.set(name, child);

  child.stdout.on('data', (chunk) => log(name, chunk.toString()));
  child.stderr.on('data', (chunk) => log(name, chunk.toString()));

  child.on('exit', (code, signal) => {
    children.delete(name);

    if (!shuttingDown) {
      const reason = signal ? `signal ${signal}` : `code ${code}`;
      process.stderr.write(`\n[dev] ${name} exited with ${reason}; stopping remaining services.\n`);
      shutdown(code || 1);
    }
  });

  child.on('error', (error) => {
    children.delete(name);

    if (!shuttingDown) {
      process.stderr.write(`\n[dev] Failed to start ${name}: ${error.message}\n`);
      shutdown(1);
    }
  });

  return child;
}

async function readExistingNextDev() {
  const lockPath = path.join(rootDir, '.next', 'dev', 'lock');

  try {
    const raw = await fs.readFile(lockPath, 'utf8');
    const lock = JSON.parse(raw);

    if (!lock.pid || !isProcessAlive(lock.pid)) {
      await fs.rm(lockPath, { force: true });
      return null;
    }

    return lock;
  } catch {
    return null;
  }
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port);
  });
}

async function findAvailablePort(startPort, { pinned = false } = {}) {
  if (pinned) {
    return startPort;
  }

  for (let port = startPort; port < startPort + 20; port += 1) {
    if (await isPortFree(port)) {
      return port;
    }
  }

  throw new Error(`no available port found from ${startPort} to ${startPort + 19}`);
}

function waitForBackend(timeoutMs = 30_000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    const check = () => {
      const request = http.get(`http://127.0.0.1:${backendPort}/health`, (response) => {
        response.resume();

        if (response.statusCode && response.statusCode >= 200 && response.statusCode < 300) {
          resolve();
          return;
        }

        retry();
      });

      request.on('error', retry);
      request.setTimeout(1_000, () => {
        request.destroy();
        retry();
      });
    };

    const retry = () => {
      if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error(`backend health check timed out on port ${backendPort}`));
        return;
      }

      setTimeout(check, 500);
    };

    check();
  });
}

function terminateChild(child) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    return;
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  process.stdout.write('\n[dev] Stopping services...\n');

  for (const child of children.values()) {
    terminateChild(child);
  }

  setTimeout(() => {
    for (const child of children.values()) {
      if (child.exitCode === null && child.signalCode === null) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }
    }

    process.exit(exitCode);
  }, 2_000).unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('SIGHUP', () => shutdown(0));
process.on('uncaughtException', (error) => {
  process.stderr.write(`\n[dev] ${error.stack || error.message}\n`);
  shutdown(1);
});
process.on('unhandledRejection', (error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  process.stderr.write(`\n[dev] ${message}\n`);
  shutdown(1);
});

try {
  backendPort = await findAvailablePort(requestedBackendPort, { pinned: shouldPinBackendPort });
  const existingNextDev = await readExistingNextDev();
  frontendPort = existingNextDev
    ? Number(existingNextDev.port || requestedFrontendPort)
    : await findAvailablePort(requestedFrontendPort, { pinned: shouldPinFrontendPort });
  avatarApiUrl = process.env.NEXT_PUBLIC_AVATAR_API_URL || `http://localhost:${backendPort}/api/avatar`;

  if (backendPort !== requestedBackendPort) {
    process.stdout.write(`[dev] Backend port ${requestedBackendPort} is busy; using ${backendPort}.\n`);
  }

  if (frontendPort !== requestedFrontendPort) {
    process.stdout.write(`[dev] Frontend port ${requestedFrontendPort} is busy; using ${frontendPort}.\n`);
  }

  process.stdout.write(`[dev] Starting Elixir backend on http://localhost:${backendPort}\n`);
  spawnService('backend', 'mix', ['run', '--no-halt'], {
    cwd: backendDir,
    env: {
      PORT: String(backendPort),
    },
  });

  await waitForBackend();

  if (existingNextDev) {
    process.stdout.write(
      `[dev] Next.js is already running for this repo at ${existingNextDev.appUrl || `http://localhost:${frontendPort}`} (pid ${existingNextDev.pid}); reusing it.\n`
    );
    process.stdout.write('[dev] Press Ctrl-C here to stop the backend started by this command.\n');
  } else {
    process.stdout.write(`[dev] Backend ready; starting Next.js frontend on http://localhost:${frontendPort}\n`);
    process.stdout.write(`[dev] Frontend API target: ${avatarApiUrl}\n`);

    const nextBin =
      process.platform === 'win32'
        ? path.join(rootDir, 'node_modules', '.bin', 'next.cmd')
        : path.join(rootDir, 'node_modules', '.bin', 'next');

    spawnService('frontend', nextBin, ['dev', '-p', String(frontendPort)], {
      env: {
        NEXT_PUBLIC_AVATAR_API_URL: avatarApiUrl,
      },
    });
  }
} catch (error) {
  process.stderr.write(`[dev] ${error.message}\n`);
  shutdown(1);
}
