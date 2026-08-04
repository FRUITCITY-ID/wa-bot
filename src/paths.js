/**
 * Storage paths
 *
 * Local dev: data/ dan session/ ada di dalam folder project.
 * Railway (atau host lain dengan filesystem ephemeral): set DATA_DIR ke
 * mount point volume (contoh: DATA_DIR=/data) supaya database + session
 * WhatsApp tidak hilang setiap kali redeploy.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');

// DATA_DIR: database SQLite + file konfigurasi JSON
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');

// SESSION_DIR: kredensial Baileys (multi file auth state).
// Kalau DATA_DIR di-set tapi SESSION_DIR tidak, session ikut masuk ke volume.
const SESSION_DIR = process.env.SESSION_DIR
  ? path.resolve(process.env.SESSION_DIR)
  : process.env.DATA_DIR
    ? path.join(DATA_DIR, 'session')
    : path.join(ROOT_DIR, 'session');

const DB_PATH = path.join(DATA_DIR, 'hutang.db');

/**
 * Create a directory (and parents) if it does not exist yet
 */
function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function ensureDataDir() {
  return ensureDir(DATA_DIR);
}

function ensureSessionDir() {
  return ensureDir(SESSION_DIR);
}

/**
 * Path to a file inside DATA_DIR
 */
function dataFile(name) {
  return path.join(DATA_DIR, name);
}

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  SESSION_DIR,
  DB_PATH,
  ensureDir,
  ensureDataDir,
  ensureSessionDir,
  dataFile,
};
