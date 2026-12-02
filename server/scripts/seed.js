'use strict';
/**
 * Runs every file in server/seeds/ in name order (10_* = M2, 20_* = M1, 30_* = M3).
 * Seed contract (docs/CONTRACTS.md): module.exports = { name, run(ctx) } where ctx is the app
 * context { db, eventBus, services, clock }. Seeds must be idempotent (safe to run twice).
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const fs = require('fs');
const path = require('path');
const { openDatabase, migrate } = require('../src/shared/db');
const { createApp } = require('../src/app');

async function main() {
  const db = openDatabase();
  migrate(db);
  const { ctx } = createApp({ db });
  const dir = path.join(__dirname, '..', 'seeds');
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .sort();
  for (const file of files) {
    const seed = require(path.join(dir, file));
    console.log(`\n[seed] ${file}`);
    await seed.run(ctx);
  }
  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
