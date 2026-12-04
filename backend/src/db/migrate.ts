import fs from 'fs';
import path from 'path';
import { pool } from '../config/db';

async function runMigrations() {
  const migrationsDir = path.join(__dirname, 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => /^\d+.*\.sql$/.test(file))
    .sort();

  console.log(`Running ${files.length} migration(s) against PostgreSQL...`);

  for (const file of files) {
    const filePath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(filePath, 'utf-8');
    console.log(`Applying ${file}...`);
    await pool.query(sql);
    console.log(`Applied ${file}.`);
  }

  console.log('All migrations completed successfully.');
}

runMigrations()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
