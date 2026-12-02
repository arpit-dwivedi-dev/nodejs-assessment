'use strict';

const cluster = require('node:cluster');

if (cluster.isPrimary) {
  let stopping = false;
  let restarting = false;

  const start = () => {
    const worker = cluster.fork();
    worker.on('message', (msg) => {
      if (msg?.type !== 'restart-me' || restarting || stopping) return;
      restarting = true;
      console.log(`server pid=${worker.process.pid} asked for a restart; starting a new one`);
      const fresh = start();
      fresh.once('listening', () => {
        worker.retired = true;
        worker.disconnect();
        restarting = false;
      });
    });
    return worker;
  };

  cluster.on('exit', (worker, code) => {
    if (worker.retired) {
      console.log(`old server pid=${worker.process.pid} stopped`);
      return;
    }
    if (stopping) return;
    console.log(`server pid=${worker.process.pid} exited (code ${code}); restarting`);
    start();
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      stopping = true;
      for (const worker of Object.values(cluster.workers)) worker.kill();
      process.exit(0);
    });
  }

  start();
} else {
  require('./server').startServer();
}
