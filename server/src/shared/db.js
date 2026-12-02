'use strict';
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'migrations');
const DEFAULT_DB_FILE = path.join(__dirname, '..', '..', 'data', 'flood.sqlite');

/**
 * Opens the SQLite database. Pass ':memory:' for tests.
 * Migration ranges (docs/CONTRACTS.md): 1xx = M2 locations, 2xx = M1 intake, 3xx = M3 status.
 */
function openDatabase(file = process.env.DB_FILE || DEFAULT_DB_FILE) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  if (file !== ':memory:') db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

/**
 * Applies every *.sql file in migrations/ (sorted by name) that has not run yet.
 * @param {object} [opts]
 * @param {(file: string) => boolean} [opts.only] - filter, e.g. tests run only one module's range.
 * @returns {string[]} the migrations applied by this call
 */
function migrate(db, { dir = MIGRATIONS_DIR, only } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  const applied = new Set(
    db
      .prepare('SELECT name FROM schema_migrations')
      .all()
      .map((r) => r.name),
  );
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .filter((f) => !only || only(f))
    .sort();
  const ran = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(file);
    })();
    ran.push(file);
  }
  return ran;
}

module.exports = { openDatabase, migrate, MIGRATIONS_DIR };
