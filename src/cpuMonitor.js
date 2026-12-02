'use strict';

const SAMPLE_INTERVAL_MS = 1000;
const SAMPLES_ABOVE_THRESHOLD = 3;

let latest = 0;

// Three consecutive samples are required before asking the cluster to replace the worker.
// Imports pause this check because they are expected to use a lot of CPU.
function startCpuMonitor(thresholdPercent, onThreshold, isPaused = () => false) {
  let prevUsage = process.cpuUsage();
  let prevTime = process.hrtime.bigint();
  let above = 0;

  const timer = setInterval(() => {
    const usage = process.cpuUsage(prevUsage);
    const now = process.hrtime.bigint();
    const elapsedMicros = Number(now - prevTime) / 1000;
    prevUsage = process.cpuUsage();
    prevTime = now;

    latest = Math.round(((usage.user + usage.system) / elapsedMicros) * 1000) / 10;
    above = latest >= thresholdPercent && !isPaused() ? above + 1 : 0;
    if (above === SAMPLES_ABOVE_THRESHOLD) onThreshold(latest);
  }, SAMPLE_INTERVAL_MS);

  return () => clearInterval(timer);
}

const currentCpuPercent = () => latest;

module.exports = { startCpuMonitor, currentCpuPercent };
