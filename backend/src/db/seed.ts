import fs from 'fs';
import path from 'path';
import { pool } from '../config/db';

async function runSeed() {
  const seedPath = path.join(__dirname, 'migrations', 'seed.sql');
  const sql = fs.readFileSync(seedPath, 'utf-8');

  console.log('Seeding sample eBay accounts...');
  await pool.query(sql);
  console.log('Seed completed successfully.');
}

runSeed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
