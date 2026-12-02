'use strict';

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SAMPLE = path.join(__dirname, '..', 'sample-data', 'data-sheet');

let request;
let app;
let mongoose;
let models;
let stopScheduler;
let memoryServer;
let skipReason;

before(async () => {
  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    try {
      const { MongoMemoryServer } = require('mongodb-memory-server-core');
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
    } catch (err) {
      skipReason = `no MongoDB available: ${err.message}`;
      return;
    }
  }
  process.env.MONGODB_URI = uri.replace(/\/(\?|$)/, `/nodejs_assessment_test$1`);

  request = require('supertest');
  mongoose = require('mongoose');
  models = require('../src/models');
  app = require('../src/app').createApp();

  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  stopScheduler = require('../src/scheduler').startScheduler();
});

after(async () => {
  stopScheduler?.();
  if (mongoose?.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
  await memoryServer?.stop();
});

describe('Task 1', () => {
  test('CSV upload fills the six collections', async (t) => {
    if (skipReason) return t.skip(skipReason);
    const res = await request(app).post('/api/upload').attach('file', `${SAMPLE}.csv`).expect(200);
    assert.equal(res.body.rowsImported, 1198);
    assert.equal(res.body.rowsSkipped, 0);
    assert.ok(res.body.workerThreadId > 0);

    const { Agent, User, Account, LOB, Carrier, Policy } = models;
    const counts = await Promise.all([Agent, User, Account, LOB, Carrier, Policy].map((M) => M.countDocuments()));
    assert.deepEqual(counts, [3, 1198, 1198, 19, 46, 1198]);
  });

  test('uploading the same data as XLSX creates no duplicates', async (t) => {
    if (skipReason) return t.skip(skipReason);
    await request(app).post('/api/upload').attach('file', `${SAMPLE}.xlsx`).expect(200);
    assert.equal(await models.Policy.countDocuments(), 1198);
    assert.equal(await models.User.countDocuments(), 1198);
  });

  test('search finds policies by username', async (t) => {
    if (skipReason) return t.skip(skipReason);
    const res = await request(app).get('/api/policies/search').query({ username: 'lura lucca' }).expect(200);
    assert.equal(res.body.total, 1);
    const [policy] = res.body.policies;
    assert.equal(policy.policyNumber, 'YEEX9MOIBU7X');
    assert.equal(policy.policyStartDate, '2018-11-02T00:00:00.000Z');
    assert.deepEqual(Object.keys(policy).sort(), ['companyId', 'policyCategoryId', 'policyEndDate', 'policyNumber', 'policyStartDate', 'userId']);

    await request(app).get('/api/policies/search').expect(400);
  });

  test('aggregate groups policies per user', async (t) => {
    if (skipReason) return t.skip(skipReason);
    const res = await request(app).get('/api/policies/aggregate').query({ limit: 5 }).expect(200);
    assert.equal(res.body.totalUsers, 1198);
    assert.equal(res.body.users.length, 5);
    for (const entry of res.body.users) {
      assert.deepEqual(Object.keys(entry), ['user', 'accountName', 'policies']);
      assert.equal(typeof entry.user.firstName, 'string');
      assert.ok(entry.accountName);
      assert.ok(entry.policies.every((p) => p.policyNumber && p.categoryName && p.companyName && p.agentName && p.userId));
    }
  });

  test('upload rejects missing files, wrong types and missing columns', async (t) => {
    if (skipReason) return t.skip(skipReason);
    await request(app).post('/api/upload').expect(400);
    await request(app).post('/api/upload').attach('file', Buffer.from('x'), 'notes.txt').expect(415);
    const res = await request(app).post('/api/upload').attach('file', Buffer.from('agent,firstname\nA,B\n'), 'bad.csv').expect(422);
    assert.match(res.body.error, /policy_number/);
  });
});

describe('Task 2', () => {
  test('a scheduled message is inserted at its day and time', async (t) => {
    if (skipReason) return t.skip(skipReason);
    const due = new Date(Date.now() + 2500);
    const day = due.toISOString().slice(0, 10);
    const time = due.toISOString().slice(11, 19);

    const created = await request(app)
      .post('/api/scheduled-messages')
      .send({ message: 'Hello from the future', day, time, timezone: 'UTC' })
      .expect(201);

    let inserted;
    for (let i = 0; i < 30 && !inserted; i++) {
      await new Promise((r) => setTimeout(r, 250));
      inserted = (await request(app).get('/api/messages')).body.find((m) => m.message === 'Hello from the future');
    }
    assert.ok(inserted, 'message inserted');
    assert.ok(new Date(inserted.createdAt) >= new Date(created.body.runAt), 'not inserted early');
  });

  test('rejects missing or invalid input', async (t) => {
    if (skipReason) return t.skip(skipReason);
    await request(app).post('/api/scheduled-messages').send({ day: 'tomorrow', time: '10:00' }).expect(400);
    await request(app).post('/api/scheduled-messages').send({ message: 'x', day: '2020-01-01', time: '10:00' }).expect(400);
  });
});
