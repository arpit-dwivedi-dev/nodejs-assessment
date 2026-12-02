'use strict';

const express = require('express');
const swaggerUi = require('swagger-ui-express');
const config = require('./config');
const openapi = require('./openapi');
const { currentCpuPercent } = require('./cpuMonitor');
const { upload, uploadFile } = require('./controllers/upload.controller');
const { searchByUsername, aggregateByUser } = require('./controllers/policy.controller');
const { scheduleMessage, listScheduled, listMessages } = require('./controllers/message.controller');

// Used only by the optional CPU restart demo endpoint.
function burnCpu(seconds) {
  const end = Date.now() + seconds * 1000;
  const slice = () => {
    const sliceEnd = Date.now() + 50;
    while (Date.now() < sliceEnd);
    if (Date.now() < end) setImmediate(slice);
  };
  slice();
}

function createApp() {
  const app = express();
  app.use(express.json());

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  app.get('/', (req, res) => res.redirect('/api/docs'));

  app.post('/api/upload', upload, uploadFile);
  app.get('/api/policies/search', searchByUsername);
  app.get('/api/policies/aggregate', aggregateByUser);

  app.post('/api/scheduled-messages', scheduleMessage);
  app.get('/api/scheduled-messages', listScheduled);
  app.get('/api/messages', listMessages);

  app.get('/api/cpu', (req, res) => {
    res.json({ pid: process.pid, cpuPercent: currentCpuPercent(), thresholdPercent: config.cpuThresholdPercent });
  });
  app.post('/api/cpu/load', (req, res) => {
    if (!config.enableLoadTest) return res.status(404).json({ error: 'Set ENABLE_LOAD_TEST=true to use this endpoint' });
    const seconds = Math.min(60, Number(req.body?.seconds) || 10);
    burnCpu(seconds);
    res.status(202).json({ pid: process.pid, message: `Keeping CPU busy for ${seconds} s` });
  });

  app.use((err, req, res, next) => {
    const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
    if (status === 500) console.error(err);
    res.status(status).json({ error: err.message });
  });

  return app;
}

module.exports = { createApp };
