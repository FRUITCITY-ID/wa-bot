/**
 * Admin API Routes
 * Handles all admin dashboard operations
 */

const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('./database');
const { getBotState, restartBot, disconnectBot, getBotConfig, updateBotConfig } = require('./bot');
const customCommands = require('./customCommands');
const builtinCommands = require('./builtinCommands');

// ==================== AUTH MIDDLEWARE ====================
// Simple token-based auth for admin.
// Dashboard-nya publik di internet, jadi token default "admin123" HANYA
// dipakai saat development lokal. Di hosting (Railway) token wajib di-set;
// kalau lupa, server generate token acak dan menampilkannya di log.
const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  !!process.env.RAILWAY_ENVIRONMENT ||
  !!process.env.RAILWAY_ENVIRONMENT_NAME;

const ADMIN_TOKEN = resolveAdminToken();

function resolveAdminToken() {
  if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN;

  if (IS_PRODUCTION) {
    const generated = crypto.randomBytes(24).toString('hex');
    console.warn('⚠️  ADMIN_TOKEN belum di-set! Token sementara: ' + generated);
    console.warn('⚠️  Token ini berubah tiap restart. Set ADMIN_TOKEN di Variables.');
    return generated;
  }

  console.warn('⚠️  ADMIN_TOKEN belum di-set, pakai "admin123" (development only)');
  return 'admin123';
}

function adminAuth(req, res, next) {
  const token = req.headers['x-admin-token'] || req.query.token;

  if (token !== ADMIN_TOKEN) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

router.use(adminAuth);

// ==================== BOT STATUS & CONTROL ====================

router.get('/bot/status', (req, res) => {
  const state = getBotState();
  res.json({
    status: state.status,
    user: state.user,
    isReady: state.isReady,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    config: getBotConfig(),
  });
});

router.post('/bot/restart', async (req, res) => {
  try {
    await restartBot();
    res.json({ success: true, message: 'Bot restarting...' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/bot/disconnect', async (req, res) => {
  try {
    await disconnectBot();
    res.json({ success: true, message: 'Bot disconnected' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.put('/bot/config', (req, res) => {
  try {
    const config = updateBotConfig(req.body);
    res.json({ success: true, config });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== CUSTOM COMMANDS ====================

// ==================== ALL COMMANDS ====================

router.get('/commands', (req, res) => {
  const custom = customCommands.getAll();
  const builtin = builtinCommands.getAll();
  res.json({ builtin, custom });
});

// ==================== BUILT-IN COMMANDS (edit/disable) ====================

router.get('/commands/builtin/:id', (req, res) => {
  const cmd = builtinCommands.getById(req.params.id);
  if (!cmd) return res.status(404).json({ error: 'Command not found' });
  res.json(cmd);
});

router.put('/commands/builtin/:id', (req, res) => {
  try {
    const cmd = builtinCommands.update(req.params.id, req.body);
    if (!cmd) return res.status(404).json({ error: 'Command not found' });
    res.json(cmd);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.delete('/commands/builtin/:id', (req, res) => {
  const cmd = builtinCommands.disable(req.params.id);
  if (!cmd) return res.status(404).json({ error: 'Command not found' });
  res.json({ success: true, command: cmd });
});

router.post('/commands/builtin/:id/reset', (req, res) => {
  const cmd = builtinCommands.resetToDefault(req.params.id);
  if (!cmd) return res.status(404).json({ error: 'Command not found' });
  res.json(cmd);
});

// ==================== CUSTOM COMMANDS ====================

router.get('/commands/custom', (req, res) => {
  res.json(customCommands.getAll());
});

router.get('/commands/custom/:id', (req, res) => {
  const cmd = customCommands.getById(req.params.id);
  if (!cmd) return res.status(404).json({ error: 'Command not found' });
  res.json(cmd);
});

router.post('/commands/custom', (req, res) => {
  try {
    const cmd = customCommands.create(req.body);
    res.status(201).json(cmd);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.put('/commands/custom/:id', (req, res) => {
  try {
    const cmd = customCommands.update(req.params.id, req.body);
    if (!cmd) return res.status(404).json({ error: 'Command not found' });
    res.json(cmd);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.delete('/commands/custom/:id', (req, res) => {
  const deleted = customCommands.remove(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Command not found' });
  res.json({ success: true });
});

// ==================== DATA MANAGEMENT ====================

// Get all groups
router.get('/groups', (req, res) => {
  const groups = db.getAllGroups();
  res.json(groups);
});

// Get transactions for a group
router.get('/groups/:groupId/transactions', (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  const transactions = db.getTransactionHistory(req.params.groupId, limit);
  res.json(transactions);
});

// Get members for a group
router.get('/groups/:groupId/members', (req, res) => {
  const members = db.getGroupMembers(req.params.groupId);
  res.json(members);
});

// Get debts summary for a group
router.get('/groups/:groupId/debts', (req, res) => {
  const debts = db.getSimplifiedDebts(req.params.groupId);
  res.json(debts);
});

// Delete a transaction
router.delete('/transactions/:groupId/:txId', (req, res) => {
  const deleted = db.deleteTransaction(req.params.groupId, parseInt(req.params.txId));
  if (!deleted) return res.status(404).json({ error: 'Transaction not found' });
  res.json({ success: true, deleted });
});

// Reset group data
router.delete('/groups/:groupId/reset', (req, res) => {
  db.resetGroup(req.params.groupId);
  res.json({ success: true, message: 'Group data reset' });
});

// Get settlements for a group
router.get('/groups/:groupId/settlements', (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  const settlements = db.getSettlementHistory(req.params.groupId, limit);
  res.json(settlements);
});

// ==================== ALIASES ====================

router.get('/groups/:groupId/aliases', (req, res) => {
  const aliases = db.getAliases(req.params.groupId);
  res.json(aliases);
});

// ==================== BROADCAST MESSAGE ====================

router.post('/broadcast', async (req, res) => {
  const { groupId, message } = req.body;
  if (!groupId || !message) {
    return res.status(400).json({ error: 'groupId and message required' });
  }

  try {
    const { sendBotMessage } = require('./bot');
    await sendBotMessage(groupId, message);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
