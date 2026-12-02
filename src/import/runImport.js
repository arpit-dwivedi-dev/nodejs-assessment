'use strict';

const path = require('node:path');
const { Worker } = require('node:worker_threads');
const config = require('../config');

let activeImports = 0;

function runImport(filePath, fileType) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'import.worker.js'), {
      workerData: { filePath, fileType, mongoUri: config.mongoUri },
    });
    activeImports += 1;
    worker.once('message', (msg) => (msg.ok ? resolve({ ...msg.summary, workerThreadId: worker.threadId }) : reject(new Error(msg.error))));
    worker.once('error', reject);
    worker.once('exit', (code) => {
      activeImports -= 1;
      reject(new Error(`Import worker exited with code ${code}`));
    });
  });
}

module.exports = { runImport, isImportRunning: () => activeImports > 0 };
