'use strict';
/**
 * Starts the API on a throw-away database for Playwright: deletes the DB file, migrates, seeds,
 * then listens. Used by playwright.config.ts (webServer). Not for production.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const dbFile = path.resolve(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'e2e.sqlite'));
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(dbFile + suffix, { force: true });
process.env.DB_FILE = dbFile;

execFileSync(process.execPath, [path.join(__dirname, 'seed.js')], { stdio: 'inherit', env: process.env });
require('../src/index');
