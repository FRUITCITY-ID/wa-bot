/**
 * Built-in Commands Registry
 * Supports editing response and enabling/disabling from admin dashboard
 * Overrides are stored in data/builtin-overrides.json
 */

const fs = require('fs');
const { dataFile, ensureDataDir } = require('./paths');

const OVERRIDES_FILE = dataFile('builtin-overrides.json');

// Default built-in commands definition
const DEFAULTS = [
  {
    id: 'builtin-help',
    trigger: '!help',
    aliases: ['!bantuan'],
    description: 'Tampilkan bantuan lengkap semua perintah',
    category: 'info',
    response: null, // null = uses hardcoded handler
  },
  {
    id: 'builtin-bayar',
    trigger: '!bayar',
    aliases: ['!beli', '!expense'],
    description: 'Catat pengeluaran dan bagi hutang ke orang yang di-tag',
    category: 'transaksi',
    response: null,
  },
  {
    id: 'builtin-transfer',
    trigger: '!transfer',
    aliases: ['!lunas', '!settle'],
    description: 'Bayar/lunasi hutang ke seseorang',
    category: 'transaksi',
    response: null,
  },
  {
    id: 'builtin-cek',
    trigger: '!cek',
    aliases: ['!hutang', '!status'],
    description: 'Lihat ringkasan semua hutang di group',
    category: 'info',
    response: null,
  },
  {
    id: 'builtin-saya',
    trigger: '!ceksaya',
    aliases: ['!saya', '!my'],
    description: 'Lihat hutang pribadi kamu',
    category: 'info',
    response: null,
  },
  {
    id: 'builtin-ringkas',
    trigger: '!ringkas',
    aliases: ['!simplify'],
    description: 'Hitung cara tercepat lunasi semua hutang (minimum transfer)',
    category: 'info',
    response: null,
  },
  {
    id: 'builtin-riwayat',
    trigger: '!riwayat',
    aliases: ['!history'],
    description: 'Lihat riwayat transaksi',
    category: 'info',
    response: null,
  },
  {
    id: 'builtin-hapus',
    trigger: '!hapus',
    aliases: ['!delete'],
    description: 'Hapus transaksi berdasarkan ID',
    category: 'admin',
    response: null,
  },
  {
    id: 'builtin-alias',
    trigger: '!alias',
    aliases: [],
    description: 'Buat alias/nama pendek untuk seseorang',
    category: 'member',
    response: null,
  },
  {
    id: 'builtin-daftaralias',
    trigger: '!daftaralias',
    aliases: ['!aliases'],
    description: 'Lihat semua alias yang terdaftar',
    category: 'member',
    response: null,
  },
  {
    id: 'builtin-daftar',
    trigger: '!daftar',
    aliases: ['!register'],
    description: 'Daftar nama kamu di group',
    category: 'member',
    response: null,
  },
  {
    id: 'builtin-daftarkan',
    trigger: '!daftarkan',
    aliases: [],
    description: 'Daftarkan orang lain dengan nama',
    category: 'member',
    response: null,
  },
  {
    id: 'builtin-daftarsemua',
    trigger: '!daftarsemua',
    aliases: ['!syncgroup'],
    description: 'Sync semua anggota group ke database',
    category: 'member',
    response: null,
  },
  {
    id: 'builtin-anggota',
    trigger: '!anggota',
    aliases: ['!members'],
    description: 'Lihat daftar anggota terdaftar',
    category: 'member',
    response: null,
  },
  {
    id: 'builtin-rank',
    trigger: '!rank',
    aliases: ['!ranking', '!peringkat'],
    description: 'Lihat ranking siapa yang hutang paling banyak',
    category: 'info',
    response: null,
  },
  {
    id: 'builtin-catathutang',
    trigger: '!catathutang',
    aliases: ['!tagih'],
    description: 'Catat hutang orang lain ke kamu',
    category: 'transaksi',
    response: null,
  },
  {
    id: 'builtin-hutangsaya',
    trigger: '!hutangsaya',
    aliases: ['!ngutang'],
    description: 'Catat hutang kamu ke orang lain',
    category: 'transaksi',
    response: null,
  },
  {
    id: 'builtin-nikahansappo',
    trigger: '!nikahansappo',
    aliases: [],
    description: 'Countdown nikahan Sappo',
    category: 'fun',
    response: null,
  },
  {
    id: 'builtin-sticker',
    trigger: '!sticker',
    aliases: ['!stiker'],
    description: 'Buat sticker dari gambar',
    category: 'fun',
    response: null,
  },
  {
    id: 'builtin-reset',
    trigger: '!reset',
    aliases: [],
    description: 'Reset semua data group',
    category: 'admin',
    response: null,
  },
];

// ==================== OVERRIDES PERSISTENCE ====================

function loadOverrides() {
  ensureDataDir();
  if (!fs.existsSync(OVERRIDES_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(OVERRIDES_FILE, 'utf-8'));
  } catch (e) { return {}; }
}

function saveOverrides(overrides) {
  ensureDataDir();
  fs.writeFileSync(OVERRIDES_FILE, JSON.stringify(overrides, null, 2));
}

// ==================== PUBLIC API ====================

/**
 * Get all built-in commands merged with overrides
 */
function getAll() {
  const overrides = loadOverrides();
  return DEFAULTS.map(cmd => {
    const override = overrides[cmd.id] || {};
    return {
      ...cmd,
      enabled: override.enabled !== undefined ? override.enabled : true,
      response: override.response !== undefined ? override.response : cmd.response,
      description: override.description !== undefined ? override.description : cmd.description,
      isOverridden: Object.keys(override).length > 0,
    };
  });
}

/**
 * Get a single built-in command by ID
 */
function getById(id) {
  const all = getAll();
  return all.find(c => c.id === id) || null;
}

/**
 * Check if a trigger is disabled
 */
function isDisabled(trigger) {
  const all = getAll();
  const cmd = all.find(c => c.trigger === trigger || c.aliases.includes(trigger));
  return cmd ? !cmd.enabled : false;
}

/**
 * Update a built-in command (override)
 * Can change: enabled, response, description
 */
function update(id, data) {
  const def = DEFAULTS.find(c => c.id === id);
  if (!def) return null;

  const overrides = loadOverrides();
  if (!overrides[id]) overrides[id] = {};

  if (data.enabled !== undefined) overrides[id].enabled = data.enabled;
  if (data.response !== undefined) overrides[id].response = data.response || null;
  if (data.description !== undefined) overrides[id].description = data.description;

  saveOverrides(overrides);
  return getById(id);
}

/**
 * Delete/disable a built-in command
 */
function disable(id) {
  return update(id, { enabled: false });
}

/**
 * Reset a built-in command to defaults (remove override)
 */
function resetToDefault(id) {
  const overrides = loadOverrides();
  delete overrides[id];
  saveOverrides(overrides);
  return getById(id);
}

function getCategories() {
  return ['transaksi', 'info', 'member', 'admin', 'fun'];
}

module.exports = { getAll, getById, isDisabled, update, disable, resetToDefault, getCategories };
