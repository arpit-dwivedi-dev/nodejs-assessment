'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PORT = 41000 + Math.floor(Math.random() * 2000);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
  env: { ...process.env, PORT: String(PORT), ENABLE_LOAD_TEST: 'true' },
  stdio: 'ignore',
});
after(() => child.kill('SIGTERM'));

async function serverPid() {
  try {
    const res = await fetch(`${BASE}/api/cpu`, { signal: AbortSignal.timeout(1000) });
    return (await res.json()).pid;
  } catch {
    return null;
  }
}

async function waitFor(check, timeoutMs) {
  for (const deadline = Date.now() + timeoutMs; Date.now() < deadline; await sleep(200)) {
    const value = await check();
    if (value) return value;
  }
  throw new Error('timed out');
}

test('server restarts at 70% CPU without failing any request', { timeout: 40000 }, async () => {
  const firstPid = await waitFor(serverPid, 10000);

  let polling = true;
  let ok = 0;
  const failures = [];
  const pids = new Set();
  const poller = (async () => {
    while (polling) {
      try {
        const res = await fetch(`${BASE}/api/cpu`, { signal: AbortSignal.timeout(5000) });
        pids.add((await res.json()).pid);
        ok++;
      } catch (err) {
        failures.push(err.message);
      }
      await sleep(100);
    }
  })();

  await fetch(`${BASE}/api/cpu/load`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ seconds: 8 }),
  });
  const newPid = await waitFor(async () => {
    const pid = await serverPid();
    return pid && pid !== firstPid ? pid : null;
  }, 20000);
  await sleep(10000);
  polling = false;
  await poller;

  assert.notEqual(newPid, firstPid);
  assert.deepEqual(failures, [], 'no request failed during the restart');
  assert.ok(ok > 20, `requests answered: ${ok}`);
  assert.equal(await serverPid(), newPid, 'the new server keeps serving');
});
