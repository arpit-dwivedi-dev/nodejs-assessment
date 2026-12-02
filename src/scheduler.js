'use strict';

const { DateTime } = require('luxon');
const { ScheduledMessage, Message } = require('./models');

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const CHECK_INTERVAL_MS = 1000;

// Converts the user-facing day/time fields into a UTC-backed DateTime.
function computeRunAt(day, time, timezone, now = DateTime.now()) {
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(time).trim());
  if (!t || Number(t[1]) > 23 || Number(t[2]) > 59 || Number(t[3] ?? 0) > 59) {
    throw new Error('"time" must be HH:mm or HH:mm:ss (24-hour)');
  }
  const clock = { hour: Number(t[1]), minute: Number(t[2]), second: Number(t[3] ?? 0), millisecond: 0 };

  const today = now.setZone(timezone);
  if (!today.isValid) throw new Error(`"${timezone}" is not a valid time zone`);
  const d = String(day).trim().toLowerCase();
  let runAt;

  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    runAt = DateTime.fromISO(d, { zone: timezone }).set(clock);
    if (!runAt.isValid) throw new Error(`"${day}" is not a valid date`);
  } else if (d === 'today' || d === 'tomorrow') {
    runAt = today.plus({ days: d === 'tomorrow' ? 1 : 0 }).set(clock);
  } else if (WEEKDAYS.includes(d)) {
    const daysAhead = (WEEKDAYS.indexOf(d) + 1 - today.weekday + 7) % 7;
    runAt = today.plus({ days: daysAhead }).set(clock);
    // A weekday whose time has passed means next week.
    if (runAt <= today) runAt = runAt.plus({ days: 7 });
  } else {
    throw new Error('"day" must be YYYY-MM-DD, a weekday name, "today" or "tomorrow"');
  }

  if (runAt <= today) throw new Error(`${runAt.toISO()} is in the past`);
  return runAt;
}

async function deliverDueMessages() {
  // Mark the job done before inserting the message. The update is atomic, so
  // two workers cannot claim the same pending job.
  for (;;) {
    const job = await ScheduledMessage.findOneAndUpdate(
      { status: 'pending', runAt: { $lte: new Date() } },
      { status: 'done' },
      { sort: { runAt: 1 } }
    );
    if (!job) return;
    // A failure here leaves the job done. Safe retries need a transaction
    // or an idempotent message insert tied to the job ID.
    await Message.create({ message: job.message, scheduledFor: job.runAt });
  }
}

function startScheduler() {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await deliverDueMessages();
    } catch (err) {
      console.error('scheduler:', err.message);
    } finally {
      running = false;
    }
  }, CHECK_INTERVAL_MS);
  return () => clearInterval(timer);
}

module.exports = { computeRunAt, startScheduler };
