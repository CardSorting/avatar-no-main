import { spawn } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(rootDir, 'backend');
const nextDevLockPath = path.join(rootDir, '.next', 'dev', 'lock');

function loadEnvFile(filePath) {
  if (!fsSync.existsSync(filePath)) return;

  const content = fsSync.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex <= 0) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(rootDir, '.env'));

const requestedBackendPort = Number(process.env.PORT || '4000');
const requestedFrontendPort = Number(process.env.NEXT_PORT || process.env.PORT_FRONTEND || '3000');
const shouldPinBackendPort = Boolean(process.env.PORT);
const shouldPinFrontendPort = Boolean(process.env.NEXT_PORT || process.env.PORT_FRONTEND);
const shouldCleanPorts = process.env.DEV_CLEAN_PORTS !== '0';
const portShutdownWaitMs = Number(process.env.DEV_PORT_SHUTDOWN_WAIT_MS || '3000');

const children = new Map();
const managedPorts = new Map();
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

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      resolve({ code, signal, stdout, stderr });
    });
  });
}

async function getListeningPids(port) {
  if (process.platform === 'win32') {
    return [];
  }

  const result = await runCommand('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']);

  if (result.code !== 0 && !result.stdout.trim()) {
    return [];
  }

  return [
    ...new Set(
      result.stdout
        .trim()
        .split(/\s+/)
        .map((pid) => Number(pid))
        .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid)
    ),
  ];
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

async function waitForPortFree(port, timeoutMs = portShutdownWaitMs) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await isPortFree(port)) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  return isPortFree(port);
}

function killPid(pid, signal) {
  try {
    process.kill(pid, signal);
    return true;
  } catch (error) {
    return error?.code === 'ESRCH';
  }
}

function killProcessGroup(pid, signal) {
  if (process.platform === 'win32') {
    const args = ['/pid', String(pid), '/T'];

    if (signal === 'SIGKILL') {
      args.push('/F');
    }

    spawn('taskkill', args, { stdio: 'ignore' });
    return;
  }

  try {
    process.kill(-pid, signal);
  } catch {
    killPid(pid, signal);
  }
}

async function waitForProcessExit(pid, timeoutMs = portShutdownWaitMs) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (!isProcessAlive(pid)) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  return !isProcessAlive(pid);
}

async function readNextDevLock() {
  try {
    return JSON.parse(await fs.readFile(nextDevLockPath, 'utf8'));
  } catch {
    return null;
  }
}

async function cleanExistingNextDev() {
  if (!shouldCleanPorts) {
    return;
  }

  const lock = await readNextDevLock();
  const pid = Number(lock?.pid);

  if (!Number.isInteger(pid) || pid <= 0) {
    await fs.rm(nextDevLockPath, { force: true });
    return;
  }

  if (!isProcessAlive(pid)) {
    await fs.rm(nextDevLockPath, { force: true });
    return;
  }

  const port = Number(lock.port);
  const target = lock.appUrl || (Number.isInteger(port) ? `http://localhost:${port}` : `pid ${pid}`);

  process.stdout.write(`[dev] Releasing existing Next.js dev server at ${target} (pid ${pid}).\n`);
  killProcessGroup(pid, 'SIGTERM');

  if (!(await waitForProcessExit(pid))) {
    process.stdout.write(`[dev] Force releasing existing Next.js dev server pid ${pid}.\n`);
    killProcessGroup(pid, 'SIGKILL');
    await waitForProcessExit(pid);
  }

  if (Number.isInteger(port) && port > 0) {
    await waitForPortFree(port);
  }

  await fs.rm(nextDevLockPath, { force: true });
}

async function cleanPort(port, label) {
  if (!shouldCleanPorts) {
    return;
  }

  let pids;

  try {
    pids = await getListeningPids(port);
  } catch (error) {
    process.stderr.write(`[dev] Unable to inspect ${label} port ${port}: ${error.message}\n`);
    return;
  }

  if (pids.length === 0) {
    return;
  }

  process.stdout.write(`[dev] Releasing ${label} port ${port} from pid${pids.length === 1 ? '' : 's'} ${pids.join(', ')}.\n`);

  for (const pid of pids) {
    killPid(pid, 'SIGTERM');
  }

  if (await waitForPortFree(port)) {
    return;
  }

  const remainingPids = await getListeningPids(port);

  if (remainingPids.length === 0) {
    return;
  }

  process.stdout.write(`[dev] Force releasing ${label} port ${port} from pid${remainingPids.length === 1 ? '' : 's'} ${remainingPids.join(', ')}.\n`);

  for (const pid of remainingPids) {
    killPid(pid, 'SIGKILL');
  }

  await waitForPortFree(port);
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

  killProcessGroup(child.pid, 'SIGTERM');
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

  setTimeout(async () => {
    for (const child of children.values()) {
      if (child.exitCode === null && child.signalCode === null) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }
    }

    for (const [port, label] of managedPorts) {
      if (!(await waitForPortFree(port))) {
        await cleanPort(port, label);
      }
    }

    process.exit(exitCode);
  }, 2_000);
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
  await cleanExistingNextDev();
  await cleanPort(requestedBackendPort, 'backend');
  await cleanPort(requestedFrontendPort, 'frontend');

  backendPort = await findAvailablePort(requestedBackendPort, { pinned: shouldPinBackendPort });
  frontendPort = await findAvailablePort(requestedFrontendPort, { pinned: shouldPinFrontendPort });
  avatarApiUrl = process.env.NEXT_PUBLIC_AVATAR_API_URL || `http://localhost:${backendPort}/api/avatar`;
  managedPorts.set(backendPort, 'backend');
  managedPorts.set(frontendPort, 'frontend');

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
      FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN || `http://localhost:${frontendPort}`,
      FIREBASE_PROJECT_ID:
        process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      FIREBASE_API_KEY: process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    },
  });

  await waitForBackend();

  process.stdout.write(`[dev] Backend ready; starting Next.js frontend on http://localhost:${frontendPort}\n`);
  process.stdout.write(`[dev] Frontend API target: ${avatarApiUrl}\n`);
  const keys = Object.keys(process.env).filter(k => k.startsWith('NEXT_PUBLIC_'));
  process.stdout.write(`[dev] NEXT_PUBLIC_* env keys: ${JSON.stringify(keys)}\n`);

  const nextBin =
    process.platform === 'win32'
      ? path.join(rootDir, 'node_modules', '.bin', 'next.cmd')
      : path.join(rootDir, 'node_modules', '.bin', 'next');

  spawnService('frontend', nextBin, ['dev', '-p', String(frontendPort)], {
    env: {
      NEXT_PUBLIC_AVATAR_API_URL: avatarApiUrl,
    },
  });
} catch (error) {
  process.stderr.write(`[dev] ${error.message}\n`);
  shutdown(1);
}
