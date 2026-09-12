import fs from 'fs';
import path from 'path';

const LOG_PATH = path.join(process.cwd(), '..', 'debug-7b936d.log');

export const debugLog = (payload) => {
  const line = JSON.stringify({
    sessionId: '7b936d',
    timestamp: Date.now(),
    ...payload,
  });

  // #region agent log
  fetch('http://127.0.0.1:7790/ingest/10658e44-ef05-44e7-8122-5ef67750e1e5', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '7b936d' },
    body: line,
  }).catch(() => {});

  try {
    fs.appendFileSync(LOG_PATH, `${line}\n`);
  } catch {
    // ignore file write errors during debug
  }
  // #endregion
};
