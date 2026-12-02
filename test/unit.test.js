'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DateTime } = require('luxon');
const { mapRow } = require('../src/import/mapRow');
const { computeRunAt } = require('../src/scheduler');

test('mapRow maps a sample row to the six collections', () => {
  const row = mapRow({
    agent: 'Alex Watson',
    userType: 'Active Client',
    policy_number: 'YEEX9MOIBU7X',
    company_name: 'Integon Gen Ins Corp',
    category_name: 'Commercial Auto',
    policy_start_date: '2018-11-02',
    policy_end_date: '2019-11-02',
    account_name: 'Lura Lucca & Owen Dodson',
    email: 'Madler@Yahoo.ca',
    gender: '',
    firstname: 'Lura Lucca',
    phone: '8677356559',
    address: '170 MATTHIAS CT',
    state: 'NC',
    zip: '27028-____',
    dob: '1960-02-11',
  });

  assert.equal(row.agentName, 'Alex Watson');
  assert.equal(row.accountName, 'Lura Lucca & Owen Dodson');
  assert.equal(row.categoryName, 'Commercial Auto');
  assert.equal(row.companyName, 'Integon Gen Ins Corp');
  assert.deepEqual(row.policy, {
    policyNumber: 'YEEX9MOIBU7X',
    policyStartDate: new Date('2018-11-02T00:00:00Z'),
    policyEndDate: new Date('2019-11-02T00:00:00Z'),
  });
  assert.equal(row.user.email, 'madler@yahoo.ca');
  assert.equal(row.user.zipCode, '27028');
  assert.equal(row.user.gender, undefined);
  assert.deepEqual(row.user.dob, new Date('1960-02-11T00:00:00Z'));
});

test('mapRow rejects rows without required values or with bad dates', () => {
  assert.throws(() => mapRow({ firstname: 'A', category_name: 'B', company_name: 'C' }), /policy_number/);
  assert.throws(
    () => mapRow({ policy_number: '1', firstname: 'A', category_name: 'B', company_name: 'C', dob: 'not a date' }),
    /invalid date/
  );
});

const now = DateTime.fromISO('2026-12-01T10:00:00', { zone: 'Asia/Kolkata' });
const runAt = (day, time) => computeRunAt(day, time, 'Asia/Kolkata', now).toUTC().toISO();

test('computeRunAt resolves dates, weekdays, today and tomorrow', () => {
  assert.equal(runAt('2026-12-05', '09:30'), '2026-12-05T04:00:00.000Z');
  assert.equal(runAt('today', '11:00'), '2026-12-01T05:30:00.000Z');
  assert.equal(runAt('tomorrow', '10:00'), '2026-12-02T04:30:00.000Z');
  assert.equal(runAt('Friday', '08:00'), '2026-12-04T02:30:00.000Z');
  assert.equal(runAt('tuesday', '09:00'), '2026-12-08T03:30:00.000Z');
});

test('computeRunAt rejects invalid or past values', () => {
  assert.throws(() => runAt('today', '09:00'), /past/);
  assert.throws(() => runAt('someday', '10:00'), /day/);
  assert.throws(() => runAt('2026-02-30', '10:00'), /valid date/);
  assert.throws(() => runAt('tomorrow', '25:00'), /time/);
  assert.throws(() => computeRunAt('tomorrow', '10:00', 'Mars/Base', now), /time zone/);
});

test('cpu monitor ignores high CPU while paused (an import is running)', { timeout: 15000 }, async () => {
  const { startCpuMonitor } = require('../src/cpuMonitor');
  const busy = (ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end);
  };
  const burn = async (ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setImmediate(r))) busy(50);
  };

  let paused = true;
  let fired = 0;
  const stop = startCpuMonitor(70, () => fired++, () => paused);
  await burn(4500);
  assert.equal(fired, 0, 'no restart while paused');

  paused = false;
  await burn(4500);
  stop();
  assert.equal(fired, 1, 'restart once CPU stays high after the import');
});
