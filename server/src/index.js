'use strict';
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const { openDatabase, migrate } = require('./shared/db');
const { createApp } = require('./app');

const port = Number(process.env.PORT) || 3000;
const db = openDatabase();
const applied = migrate(db);
if (applied.length) console.log(`[db] applied migrations: ${applied.join(', ')}`);

const { app, startJobs } = createApp({ db });
const stopJobs = startJobs();

const server = app.listen(port, () => console.log(`[server] listening on http://localhost:${port}`));

function shutdown() {
  stopJobs();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
