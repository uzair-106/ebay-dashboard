module.exports = {
  apps: [
    {
      name: 'ebay-dashboard-api',
      script: 'dist/server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        ENABLE_BACKGROUND_CRON: 'false',
      },
    },
    {
      name: 'ebay-dashboard-worker',
      script: 'dist/jobs/worker.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
