import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(rootDir, 'backend');

const PROJECT_ID = process.env.GCP_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || 'shopmore-1e34b';
const REGION = process.env.GCP_REGION || 'us-central1';
const SERVICE = process.env.CLOUD_RUN_SERVICE || 'galx-backend';
const PHX_HOST = process.env.PHX_HOST || 'galx.ai';
const CUSTOM_DOMAINS = (process.env.CLOUD_RUN_DOMAINS || `${PHX_HOST},www.${PHX_HOST}`)
  .split(',')
  .map((domain) => domain.trim())
  .filter(Boolean);
const CLOUD_RUN_RESERVED_ENV = new Set(['PORT', 'K_SERVICE', 'K_REVISION', 'K_CONFIGURATION']);

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, 'utf8');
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

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: options.stdio || 'inherit',
    cwd: options.cwd || rootDir,
    env: { ...process.env, ...options.env },
    encoding: options.encoding,
  });

  if (result.status !== 0 && !options.allowFailure) {
    process.exit(result.status ?? 1);
  }

  return result;
}

function requireEnv(name, hint) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    if (hint) {
      console.error(hint);
    }
    console.error('Set it in .env before running npm run deploy:firebase');
    process.exit(1);
  }

  return value;
}

function cloudRunEnvVars() {
  const firebaseProjectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    PROJECT_ID;

  const entries = {
    MIX_ENV: 'prod',
    PHX_HOST,
    FIREBASE_PROJECT_ID: firebaseProjectId,
    OPENROUTER_API_KEY: requireEnv('OPENROUTER_API_KEY'),
    SECRET_KEY_BASE: requireEnv(
      'SECRET_KEY_BASE',
      'Generate one with: cd backend && mix phx.gen.secret'
    ),
    NEXT_PUBLIC_FIREBASE_API_KEY: requireEnv('NEXT_PUBLIC_FIREBASE_API_KEY'),
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: requireEnv('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'),
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: requireEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID'),
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: requireEnv('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'),
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: requireEnv('NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'),
    NEXT_PUBLIC_FIREBASE_APP_ID: requireEnv('NEXT_PUBLIC_FIREBASE_APP_ID'),
    VERIFY_FIREBASE_SIGNATURE: process.env.VERIFY_FIREBASE_SIGNATURE || 'true',
    GACHA_DATA_DIR: '/tmp/gacha',
    LEDGER_DATA_DIR: '/tmp/ledger',
  };

  const optionalKeys = [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
    'STRIPE_CHECKOUT_SUCCESS_URL',
    'STRIPE_CHECKOUT_CANCEL_URL',
    'OPENROUTER_HTTP_REFERER',
    'B2_ENDPOINT',
    'B2_REGION',
    'B2_BUCKET',
    'B2_KEY_ID',
    'B2_APP_KEY',
    'B2_PUBLIC_URL',
  ];

  for (const key of optionalKeys) {
    if (process.env[key] && !CLOUD_RUN_RESERVED_ENV.has(key)) {
      entries[key] = process.env[key];
    }
  }

  for (const key of CLOUD_RUN_RESERVED_ENV) {
    delete entries[key];
  }

  return entries;
}

function writeEnvVarsFile(entries) {
  const lines = Object.entries(entries).map(([key, value]) => `${key}: ${JSON.stringify(String(value))}`);
  const filePath = path.join(os.tmpdir(), `galx-cloud-run-env-${Date.now()}.yaml`);
  fs.writeFileSync(filePath, `${lines.join('\n')}\n`);
  return filePath;
}

function listDomainMappings() {
  const result = run(
    'gcloud',
    ['beta', 'run', 'domain-mappings', 'list', '--project', PROJECT_ID, '--region', REGION, '--format', 'json'],
    { stdio: 'pipe', encoding: 'utf8', allowFailure: true }
  );

  if (result.status !== 0) {
    return [];
  }

  try {
    return JSON.parse(result.stdout || '[]');
  } catch {
    return [];
  }
}

function ensureDomainMapping(domain) {
  const existing = listDomainMappings();
  const mapped = existing.some((entry) => entry.metadata?.name === domain);

  if (mapped) {
    console.log(`Domain mapping already exists for ${domain}`);
    return true;
  }

  console.log(`Creating Cloud Run domain mapping for ${domain}...`);
  const result = run(
    'gcloud',
    [
      'beta',
      'run',
      'domain-mappings',
      'create',
      '--service',
      SERVICE,
      '--domain',
      domain,
      '--project',
      PROJECT_ID,
      '--region',
      REGION,
      '--quiet',
    ],
    { allowFailure: true }
  );

  if (result.status !== 0) {
    console.error(`Could not map ${domain} yet. Verify domain ownership in Google Cloud first:`);
    console.error(`  https://console.cloud.google.com/run/domains?project=${PROJECT_ID}`);
    console.error('Add the TXT verification record at your DNS provider, then re-run deploy.');
    return false;
  }

  return true;
}

function describeDomainMapping(domain) {
  const result = run(
    'gcloud',
    [
      'beta',
      'run',
      'domain-mappings',
      'describe',
      '--domain',
      domain,
      '--project',
      PROJECT_ID,
      '--region',
      REGION,
      '--format',
      'json',
    ],
    { stdio: 'pipe', encoding: 'utf8', allowFailure: true }
  );

  if (result.status !== 0) {
    return null;
  }

  try {
    return JSON.parse(result.stdout || '{}');
  } catch {
    return null;
  }
}

function printDnsInstructions() {
  console.log('');
  console.log('DNS setup for Cloud Run custom domains:');

  for (const domain of CUSTOM_DOMAINS) {
    const mapping = describeDomainMapping(domain);

    if (!mapping?.status?.resourceRecords?.length) {
      console.log(`- ${domain}: mapping pending or unavailable yet. Re-run:`);
      console.log(
        `  gcloud beta run domain-mappings describe --domain ${domain} --region ${REGION} --project ${PROJECT_ID}`
      );
      continue;
    }

    console.log(`- ${domain}:`);
    for (const record of mapping.status.resourceRecords) {
      console.log(`    ${record.type} ${record.name} -> ${record.rrdata}`);
    }
  }

  console.log('');
  console.log('Point galx.ai at Cloud Run (not Firebase Hosting).');
  console.log('If you use Cloudflare, set SSL mode to Full and keep WebSockets enabled.');
  console.log('Remove any Firebase Hosting A/CNAME records for this domain.');
}

loadEnvFile(path.join(rootDir, '.env'));

console.log(`Deploying ${SERVICE} to Cloud Run (${PROJECT_ID}/${REGION})...`);

const envVarsFile = writeEnvVarsFile(cloudRunEnvVars());

run('gcloud', [
  'run',
  'deploy',
  SERVICE,
  '--source',
  backendDir,
  '--project',
  PROJECT_ID,
  '--region',
  REGION,
  '--platform',
  'managed',
  '--allow-unauthenticated',
  '--quiet',
  '--port',
  '8080',
  '--memory',
  '1Gi',
  '--cpu',
  '1',
  '--min-instances',
  '1',
  '--max-instances',
  '10',
  '--timeout',
  '3600',
  '--session-affinity',
  '--env-vars-file',
  envVarsFile,
]);

fs.unlinkSync(envVarsFile);

for (const domain of CUSTOM_DOMAINS) {
  ensureDomainMapping(domain);
}

console.log('Deploying Firestore rules and indexes...');
run('firebase', ['deploy', '--only', 'firestore', '--project', PROJECT_ID]);

const serviceUrl = run(
  'gcloud',
  [
    'run',
    'services',
    'describe',
    SERVICE,
    '--project',
    PROJECT_ID,
    '--region',
    REGION,
    '--format',
    'value(status.url)',
  ],
  { stdio: 'pipe', encoding: 'utf8' }
).stdout.trim();

console.log('');
console.log('Deploy complete.');
console.log(`Primary domain: https://${PHX_HOST}`);
console.log(`Cloud Run URL: ${serviceUrl}`);
printDnsInstructions();
console.log('');
console.log('If Firestore writes fail, grant the Cloud Run service account the Cloud Datastore User role.');
