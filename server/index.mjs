import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const localEnvironment=fileURLToPath(new URL('../.env',import.meta.url));
if(existsSync(localEnvironment))process.loadEnvFile(localEnvironment);
import { createApp } from './app.mjs';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.');
const app = createApp({ host, port });
app.server.on('error', async error => { console.error(error.code === 'EADDRINUSE' ? 'The configured local port is already in use.' : 'Unable to start the local server.'); await app.close(); process.exitCode = 1; });
app.server.listen(port, host, () => {
  console.log(`GROWZA local server: http://${host}:${port}/`);
  console.log(`Administration: http://${host}:${port}/admin`);
  console.log(`Private local data directory: ${app.dataDir}`);
  console.log('Admin access key is in admin-token.txt inside that directory, unless configured through GROWZA_ADMIN_TOKEN.');
  console.log('ERP connection is inactive. No payment processing is configured.');
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await app.close(); process.exitCode = 0; });
