'use strict';

const { parentPort, workerData } = require('node:worker_threads');
const mongoose = require('mongoose');
const { Agent, User, Account, LOB, Carrier, Policy } = require('../models');
const { readRows } = require('./readRows');
const { mapRow, REQUIRED } = require('./mapRow');

const BATCH_SIZE = 1000;

// Email alone isn't unique in the sample sheet; include the person's name.
const userKey = (u) => `${u.firstName}|${u.email ?? ''}`;

async function upsertNames(Model, field, names) {
  const unique = [...new Set(names.filter(Boolean))];
  if (!unique.length) return new Map();
  await Model.bulkWrite(
    unique.map((name) => ({ updateOne: { filter: { [field]: name }, update: { $setOnInsert: { [field]: name } }, upsert: true } })),
    { ordered: false }
  );
  const docs = await Model.find({ [field]: { $in: unique } }, { [field]: 1 }).lean();
  return new Map(docs.map((doc) => [doc[field], doc._id]));
}

async function upsertUsers(users) {
  const unique = [...new Map(users.map((u) => [userKey(u), u])).values()];
  const keyOf = (u) => ({ firstName: u.firstName, email: u.email ?? null });
  await User.bulkWrite(
    unique.map((u) => ({ updateOne: { filter: keyOf(u), update: { $set: u }, upsert: true } })),
    { ordered: false }
  );
  const docs = await User.find({ $or: unique.map(keyOf) }, { firstName: 1, email: 1 }).lean();
  return new Map(docs.map((doc) => [userKey(doc), doc._id]));
}

async function writeBatch(rows) {
  // Policies need the referenced IDs, so save these entities first.
  const [agentIds, lobIds, carrierIds, userIds] = await Promise.all([
    upsertNames(Agent, 'agentName', rows.map((r) => r.agentName)),
    upsertNames(LOB, 'categoryName', rows.map((r) => r.categoryName)),
    upsertNames(Carrier, 'companyName', rows.map((r) => r.companyName)),
    upsertUsers(rows.map((r) => r.user)),
  ]);

  const accountOps = rows
    .filter((r) => r.accountName)
    .map((r) => {
      const account = { accountName: r.accountName, userId: userIds.get(userKey(r.user)) };
      return { updateOne: { filter: account, update: { $setOnInsert: account }, upsert: true } };
    });

  const policyOps = rows.map((r) => ({
    updateOne: {
      filter: { policyNumber: r.policy.policyNumber },
      update: {
        $set: {
          ...r.policy,
          policyCategoryId: lobIds.get(r.categoryName),
          companyId: carrierIds.get(r.companyName),
          userId: userIds.get(userKey(r.user)),
          agentId: agentIds.get(r.agentName),
        },
      },
      upsert: true,
    },
  }));

  await Promise.all([
    accountOps.length && Account.bulkWrite(accountOps, { ordered: false }),
    Policy.bulkWrite(policyOps, { ordered: false }),
  ]);
}

async function run({ filePath, fileType, mongoUri }) {
  await mongoose.connect(mongoUri);
  try {
    await Promise.all([Agent, User, Account, LOB, Carrier, Policy].map((Model) => Model.init()));

    const summary = { rowsRead: 0, rowsImported: 0, rowsSkipped: 0, errors: [] };
    let batch = [];
    let line = 1;

    for await (const raw of readRows(filePath, fileType)) {
      line += 1;
      if (summary.rowsRead === 0 && REQUIRED.some((key) => !(key in raw))) {
        throw new Error(`Missing required column(s): ${REQUIRED.filter((key) => !(key in raw)).join(', ')}`);
      }
      summary.rowsRead += 1;
      try {
        batch.push(mapRow(raw));
      } catch (err) {
        summary.rowsSkipped += 1;
        // Keep the response manageable when a file contains many invalid rows.
        if (summary.errors.length < 50) summary.errors.push({ line, error: err.message });
        continue;
      }
      if (batch.length === BATCH_SIZE) {
        await writeBatch(batch);
        summary.rowsImported += batch.length;
        batch = [];
      }
    }
    if (batch.length) {
      await writeBatch(batch);
      summary.rowsImported += batch.length;
    }
    return summary;
  } finally {
    await mongoose.disconnect();
  }
}

run(workerData)
  .then((summary) => parentPort.postMessage({ ok: true, summary }))
  .catch((err) => parentPort.postMessage({ ok: false, error: err.message }));
