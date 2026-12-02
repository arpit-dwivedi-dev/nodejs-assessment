'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const multer = require('multer');
const { runImport } = require('../import/runImport');

const upload = multer({ dest: os.tmpdir(), limits: { fileSize: 25 * 1024 * 1024 } }).single('file');

// POST /api/upload: checks the file, then imports it in a worker thread.
async function uploadFile(req, res) {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Attach a .csv or .xlsx file in the "file" field' });

  const fileType = path.extname(file.originalname).toLowerCase().slice(1);
  if (!['csv', 'xlsx'].includes(fileType)) {
    fs.rm(file.path, () => {});
    return res.status(415).json({ error: 'Only .csv and .xlsx files are supported' });
  }

  try {
    const summary = await runImport(file.path, fileType);
    res.json({ file: file.originalname, ...summary });
  } catch (err) {
    res.status(422).json({ error: err.message });
  } finally {
    // The worker has finished reading, so the temporary upload can be removed.
    fs.rm(file.path, () => {});
  }
}

module.exports = { upload, uploadFile };
