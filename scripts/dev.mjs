import { spawn } from 'node:child_process';
import fsSync from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(rootDir, 'backend');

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

const requestedPort = Number(process.env.PORT || '4000');
const shouldPinPort = Boolean(process.env.PORT);
const shouldCleanPorts = process.env.DEV_CLEAN_PORTS !== '0';
const portShutdownWaitMs = Number(process.env.DEV_PORT_SHUTDOWN_WAIT_MS || '3000');

let backendPort = requestedPort;
let child = null;
let shuttingDown = false;

function log(scope, message) {
  process.stdout.write(`[${scope}] ${message}`);
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code, signal) => {
      resolve({ code, signal, stdout, stderr });
    });
  });
}

async function getListeningPids(port) {
  if (process.platform === 'win32') return [];

  const result = await runCommand('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']);
  if (result.code !== 0 && !result.stdout.trim()) return [];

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
    if (await isPortFree(port)) return true;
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

async function cleanPort(port) {
  if (!shouldCleanPorts) return;

  const pids = await getListeningPids(port);
  if (pids.length === 0) return;

  process.stdout.write(`[dev] Releasing port ${port} from pid${pids.length === 1 ? '' : 's'} ${pids.join(', ')}.\n`);

  for (const pid of pids) {
    killPid(pid, 'SIGTERM');
  }

  if (!(await waitForPortFree(port))) {
    for (const pid of await getListeningPids(port)) {
      killPid(pid, 'SIGKILL');
    }
    await waitForPortFree(port);
  }
}

async function findAvailablePort(startPort, { pinned = false } = {}) {
  if (pinned) return startPort;

  for (let port = startPort; port < startPort + 20; port += 1) {
    if (await isPortFree(port)) return port;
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

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  process.stdout.write('\n[dev] Stopping backend...\n');

  if (child && child.exitCode === null && child.signalCode === null) {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        child.kill('SIGTERM');
      }
    }
  }

  setTimeout(() => process.exit(exitCode), 1_500);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

try {
  await cleanPort(requestedPort);
  backendPort = await findAvailablePort(requestedPort, { pinned: shouldPinPort });

  if (backendPort !== requestedPort) {
    process.stdout.write(`[dev] Port ${requestedPort} is busy; using ${backendPort}.\n`);
  }

  process.stdout.write(`[dev] Starting API + LiveView on http://localhost:${backendPort}\n`);

  child = spawn('mix', ['run', '--no-halt'], {
    cwd: backendDir,
    env: {
      ...process.env,
      PORT: String(backendPort),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });

  child.stdout.on('data', (chunk) => log('backend', chunk.toString()));
  child.stderr.on('data', (chunk) => log('backend', chunk.toString()));
  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      const reason = signal ? `signal ${signal}` : `code ${code}`;
      process.stderr.write(`\n[dev] backend exited with ${reason}\n`);
      shutdown(code || 1);
    }
  });

  await waitForBackend();
  process.stdout.write(`[dev] Ready. UI at http://localhost:${backendPort} — no auth required.\n`);
} catch (error) {
  process.stderr.write(`[dev] ${error.message}\n`);
  shutdown(1);
}
