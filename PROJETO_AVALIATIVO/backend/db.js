const Database = require('better-sqlite3');
const path = require('path');
require('dotenv').config();

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'database.db');

const db = new Database(DB_PATH);

// Integridade referencial (obrigatório no SQLite)
db.pragma('foreign_keys = ON');
// Melhor performance em concorrência
db.pragma('journal_mode = WAL');

module.exports = db;