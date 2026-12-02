'use strict';

const { ScheduledMessage, Message } = require('../models');
const { computeRunAt } = require('../scheduler');

const DEFAULT_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

// POST /api/scheduled-messages: saves the message to be inserted at the given day and time.
async function scheduleMessage(req, res) {
  const { message, day, time, timezone = DEFAULT_TIMEZONE } = req.body ?? {};
  if (!message || !day || !time) {
    return res.status(400).json({ error: '"message", "day" and "time" are required' });
  }

  let runAt;
  try {
    runAt = computeRunAt(day, time, timezone);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const job = await ScheduledMessage.create({ message, runAt: runAt.toJSDate() });
  res.status(201).json({ id: job._id, message, runAt: job.runAt, runAtLocal: runAt.toISO(), status: job.status });
}

//  GET /api/scheduled-messages
async function listScheduled(req, res) {
  res.json(await ScheduledMessage.find().sort({ runAt: -1 }).limit(100).lean());
}

// GET /api/messages: messages already inserted by the scheduler.
async function listMessages(req, res) {
  res.json(await Message.find().sort({ createdAt: -1 }).limit(100).lean());
}

module.exports = { scheduleMessage, listScheduled, listMessages };
