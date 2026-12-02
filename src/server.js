'use strict';

const mongoose = require('mongoose');
const config = require('./config');
const { createApp } = require('./app');
const { startCpuMonitor } = require('./cpuMonitor');
const { startScheduler } = require('./scheduler');
const { isImportRunning } = require('./import/runImport');

const SHUTDOWN_TIMEOUT_MS = 10000;

async function startServer() {
  const server = createApp().listen(config.port, () => {
    console.log(`pid=${process.pid} listening on http://localhost:${config.port}`);
  });
  let stopScheduler = () => {};
  let shuttingDown = false;

  // Stop accepting requests first so an in-flight import/request can finish.
  function shutdown(reason) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`pid=${process.pid} shutting down (${reason}); finishing open requests`);
    stopScheduler();
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    server.close(() => mongoose.disconnect().finally(() => process.exit(0)));
  }

  startCpuMonitor(
    config.cpuThresholdPercent,
    (percent) => {
      console.warn(`pid=${process.pid} CPU ${percent}% >= ${config.cpuThresholdPercent}%; restarting server`);
      stopScheduler();
      if (process.send) process.send({ type: 'restart-me' });
      else shutdown('CPU threshold');
    },
    isImportRunning
  );

  process.on('disconnect', () => shutdown('replaced by a new server'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  try {
    await mongoose.connect(config.mongoUri);
    console.log('MongoDB connected');
    if (!shuttingDown) stopScheduler = startScheduler();
  } catch (err) {
    console.error(`MongoDB connection failed: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { startServer };
