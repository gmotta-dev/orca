export const ESLINT_WORKER_RESPONSE_PREFIX = '\x1eORCA_ESLINT:'

export const ESLINT_WORKER_SCRIPT = `
const { createRequire } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const eslintPkgDir = process.env.ORCA_ESLINT_PKG_DIR || '';
const configDir = process.env.ORCA_ESLINT_CONFIG_DIR || process.cwd();
const configPath = process.env.ORCA_ESLINT_CONFIG_PATH || '';
const configType = process.env.ORCA_ESLINT_CONFIG_TYPE || 'flat';
const PREFIX = ${JSON.stringify(ESLINT_WORKER_RESPONSE_PREFIX)};

let EslintCtor = null;
let eslintInstance = null;
let loadedConfigMtimeMs = -1;

function send(payload) {
  process.stdout.write(PREFIX + JSON.stringify(payload) + '\\n');
}

function fileKey(filePath) {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

async function loadEslintCtor() {
  const req = createRequire(path.join(eslintPkgDir, 'package.json'));
  let mod;
  try {
    mod = req('eslint');
  } catch {
    mod = await import(pathToFileURL(req.resolve('eslint')).href);
  }
  if (typeof mod.loadESLint === 'function') {
    try {
      return await mod.loadESLint({ useFlatConfig: configType === 'flat' });
    } catch {
      return await mod.loadESLint();
    }
  }
  return mod.ESLint || (mod.default && mod.default.ESLint) || null;
}

async function getEslint() {
  let mtimeMs = -1;
  try {
    mtimeMs = fs.statSync(configPath).mtimeMs;
  } catch {
    eslintInstance = null;
    loadedConfigMtimeMs = -1;
    return null;
  }
  if (eslintInstance && mtimeMs === loadedConfigMtimeMs) {
    return eslintInstance;
  }
  if (!EslintCtor) {
    EslintCtor = await loadEslintCtor();
  }
  if (!EslintCtor) {
    return null;
  }
  eslintInstance = new EslintCtor({ cwd: configDir });
  loadedConfigMtimeMs = mtimeMs;
  return eslintInstance;
}

const queue = [];
let processing = false;

function enqueue(req) {
  const key = fileKey(req.filePath);
  for (let i = queue.length - 1; i >= 0; i -= 1) {
    if (fileKey(queue[i].filePath) === key) {
      const superseded = queue.splice(i, 1)[0];
      send({ id: superseded.id, messages: [] });
    }
  }
  queue.push(req);
  void drain();
}

function cancelQueued(filePath) {
  const key = fileKey(filePath);
  for (let i = queue.length - 1; i >= 0; i -= 1) {
    if (fileKey(queue[i].filePath) === key) {
      const cancelled = queue.splice(i, 1)[0];
      send({ id: cancelled.id, messages: [] });
    }
  }
}

async function drain() {
  if (processing) {
    return;
  }
  processing = true;
  try {
    while (queue.length > 0) {
      const req = queue.shift();
      try {
        const eslint = await getEslint();
        if (!eslint) {
          send({ id: req.id, messages: [] });
          continue;
        }
        if (typeof eslint.isPathIgnored === 'function' && (await eslint.isPathIgnored(req.filePath))) {
          send({ id: req.id, messages: [] });
          continue;
        }
        const results = await eslint.lintText(req.content, { filePath: req.filePath });
        const messages = Array.isArray(results) && results[0] && Array.isArray(results[0].messages)
          ? results[0].messages
          : [];
        send({ id: req.id, messages });
      } catch {
        send({ id: req.id, messages: [] });
      }
    }
  } finally {
    processing = false;
  }
}

let stdinBuf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  stdinBuf += chunk;
  let newlineIdx = stdinBuf.indexOf('\\n');
  while (newlineIdx !== -1) {
    const line = stdinBuf.slice(0, newlineIdx).trim();
    stdinBuf = stdinBuf.slice(newlineIdx + 1);
    if (line) {
      try {
        const msg = JSON.parse(line);
        if (msg && msg.type === 'cancel' && typeof msg.filePath === 'string') {
          cancelQueued(msg.filePath);
        } else if (msg && typeof msg.id === 'number' && typeof msg.filePath === 'string') {
          enqueue({ id: msg.id, filePath: msg.filePath, content: typeof msg.content === 'string' ? msg.content : '' });
        }
      } catch {
        // Ignore malformed messages.
      }
    }
    newlineIdx = stdinBuf.indexOf('\\n');
  }
});
process.stdin.on('end', () => process.exit(0));
`
