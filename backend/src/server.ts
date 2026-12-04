import { createApp } from './app';
import { env } from './config/env';
import { startSyncScheduler } from './jobs/syncScheduler';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`eBay Dashboard API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  startSyncScheduler();
});
