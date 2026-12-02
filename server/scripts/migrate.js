'use strict';
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const { openDatabase, migrate } = require('../src/shared/db');

const db = openDatabase();
const ran = migrate(db);
console.log(ran.length ? `Applied: ${ran.join(', ')}` : 'Database is up to date.');
db.close();
