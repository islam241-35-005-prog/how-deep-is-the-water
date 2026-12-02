'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { createEventBus } = require('./shared/eventBus');
const { createServiceRegistry } = require('./shared/serviceRegistry');
const { createSystemClock } = require('./shared/clock');
const { errorMiddleware, notFound } = require('./shared/errors');

const MODULES_DIR = path.join(__dirname, 'modules');

/** Every folder in src/modules with an index.js is a module (docs/CONTRACTS.md, "Module contract"). */
function discoverModules() {
  return fs
    .readdirSync(MODULES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(MODULES_DIR, d.name, 'index.js')))
    .map((d) => d.name)
    .sort();
}

/**
 * Builds the express app. Nobody needs to edit this file to add a module.
 *
 * @param {object} opts
 * @param {import('better-sqlite3').Database} opts.db
 * @param {{now: () => Date}} [opts.clock]
 * @param {string[]} [opts.modules] - module folder names to load (default: all). Tests use a subset.
 * @param {Record<string, object>} [opts.services] - services to pre-register (tests register fakes here).
 */
function createApp({ db, clock = createSystemClock(), modules = discoverModules(), services: preset = {} } = {}) {
  if (!db) throw new Error('createApp requires a db');
  const eventBus = createEventBus();
  const services = createServiceRegistry();
  for (const [name, impl] of Object.entries(preset)) services.register(name, impl);

  const ctx = { db, eventBus, services, clock };
  const loaded = modules.map((name) => require(path.join(MODULES_DIR, name)));

  // 1. init: modules register services and subscribe to events
  for (const mod of loaded) if (typeof mod.init === 'function') mod.init(ctx);

  // 2. routes
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, modules: loaded.map((m) => m.name) }));
  for (const mod of loaded) if (typeof mod.createRouter === 'function') app.use('/api', mod.createRouter(ctx));
  app.use('/api', (_req, _res, next) => next(notFound('API route not found')));
  app.use(errorMiddleware);

  /** Starts background jobs (e.g. M3's periodic recompute). Returns a stop function. */
  function startJobs() {
    const stops = loaded.filter((m) => typeof m.start === 'function').map((m) => m.start(ctx));
    return () => stops.forEach((stop) => typeof stop === 'function' && stop());
  }

  return { app, ctx, startJobs };
}

module.exports = { createApp, discoverModules };
