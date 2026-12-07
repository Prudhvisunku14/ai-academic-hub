// Starts the full local stack for Playwright: MongoDB, RAG, API, web. Stays in the foreground.
import { startMongo, startRag, startApi, startWeb, waitPort, waitHttp, kill, PORTS } from './services.mjs';
const procs = [];
const shutdown = async () => { await Promise.all(procs.map(kill)); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
try {
  procs.push(startMongo());
  await waitPort(PORTS.mongo);
  procs.push(startRag());
  procs.push(startApi());
  await waitHttp(`http://127.0.0.1:${PORTS.rag}/ready`);
  await waitHttp(`http://127.0.0.1:${PORTS.api}/api/ready`);
  // The web server starts last so Playwright (which waits on it) only begins once the backend is ready.
  procs.push(startWeb());
  await waitHttp(`http://127.0.0.1:${PORTS.web}/`);
  console.log('stack ready');
} catch (err) {
  console.error('stack failed to start:', err.message);
  await Promise.all(procs.map(kill));
  process.exit(1);
}
setInterval(() => {}, 1 << 30);
