'use strict';

const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

module.exports = {
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/insurance_policies',
  cpuThresholdPercent: Number(process.env.CPU_THRESHOLD_PERCENT) || 70,
  enableLoadTest: process.env.ENABLE_LOAD_TEST === 'true',
};
