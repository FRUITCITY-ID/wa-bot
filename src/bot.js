/**
 * WhatsApp Bot Module
 * Handles connection, QR generation, and message processing
 */

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} = require('baileys');
const pino = require('pino');
const fs = require('fs');
const { handleCommand } = require('./commandHandler');
const customCommands = require('./customCommands');
const db = require('./database');
const { SESSION_DIR, dataFile, ensureDataDir, ensureSessionDir } = require('./paths');

// ==================== CONFIG ====================
const CONFIG_FILE = dataFile('bot-config.json');

const DEFAULT_CONFIG = {
  sessionDir: SESSION_DIR,
  logLevel: 'silent',
  prefix: '!',
  groupOnly: false,
  allowedGroups: [],
  maxReconnectAttempts: 10,
  reconnectInterval: 5000,
  autoReadMessages: false,
  botName: 'WA Debt Bot',
};

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      return { ...DEFAULT_CONFIG, ...saved, sessionDir: DEFAULT_CONFIG.sessionDir };
    }
  } catch (e) {}
  return { ...DEFAULT_CONFIG };
}

function saveConfig(config) {
  ensureDataDir();
  const toSave = { ...config };
  delete toSave.sessionDir;
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(toSave, null, 2));
}

let CONFIG = loadConfig();
const logger = pino({ level: CONFIG.logLevel });

// ==================== BOT STATE ====================
let reconnectAttempts = 0;
let sock = null;
let isReady = false;
let currentQR = null;
let botStatus = 'starting';
let botUser = null;
let isConnecting = false;

function getBotState() {
  return { status: botStatus, currentQR, user: botUser, isReady };
}

function getBotConfig() {
  return {
    prefix: CONFIG.prefix,
    groupOnly: CONFIG.groupOnly,
    allowedGroups: CONFIG.allowedGroups,
    maxReconnectAttempts: CONFIG.maxReconnectAttempts,
    reconnectInterval: CONFIG.reconnectInterval,
    autoReadMessages: CONFIG.autoReadMessages,
    botName: CONFIG.botName,
  };
}

function updateBotConfig(newConfig) {
  if (newConfig.prefix !== undefined) CONFIG.prefix = newConfig.prefix;
  if (newConfig.groupOnly !== undefined) CONFIG.groupOnly = newConfig.groupOnly;
  if (newConfig.allowedGroups !== undefined) CONFIG.allowedGroups = newConfig.allowedGroups;
  if (newConfig.maxReconnectAttempts !== undefined) CONFIG.maxReconnectAttempts = newConfig.maxReconnectAttempts;
  if (newConfig.reconnectInterval !== undefined) CONFIG.reconnectInterval = newConfig.reconnectInterval;
  if (newConfig.autoReadMessages !== undefined) CONFIG.autoReadMessages = newConfig.autoReadMessages;
  if (newConfig.botName !== undefined) CONFIG.botName = newConfig.botName;
  saveConfig(CONFIG);
  return getBotConfig();
}

// ==================== MAIN ====================
async function startBot() {
  db.initDB();
  console.log('✅ Database initialized');
  ensureSessionDir();
  console.log('🔐 Session: ' + CONFIG.sessionDir);
  connectWhatsApp();
}

async function restartBot() {
  console.log('🔄 Restarting bot...');
  isReady = false;
  currentQR = null;
  botStatus = 'starting';
  reconnectAttempts = 0;
  isConnecting = false;
  if (sock) {
    try { sock.end(undefined); } catch (e) {}
    sock = null;
  }
  // Small delay to let socket fully close
  await new Promise(r => setTimeout(r, 2000));
  connectWhatsApp();
}

async function disconnectBot() {
  console.log('🔌 Disconnecting bot...');
  isReady = false;
  currentQR = null;
  botUser = null;
  isConnecting = false;
  if (sock) {
    try { await sock.logout(); } catch (e) {}
    try { sock.end(undefined); } catch (e) {}
    sock = null;
  }
  // Clear session files
  try {
    fs.rmSync(CONFIG.sessionDir, { recursive: true, force: true });
    fs.mkdirSync(CONFIG.sessionDir, { recursive: true });
  } catch (e) {}
  botStatus = 'disconnected';
  // Reconnect after delay so QR shows up
  setTimeout(() => connectWhatsApp(), 4000);
}

async function sendBotMessage(jid, text) {
  if (!sock || !isReady) throw new Error('Bot is not connected');
  await sock.sendMessage(jid, { text });
}

/**
 * Close the socket without logging out (session files stay intact).
 * Dipakai saat container di-stop/redeploy oleh Railway (SIGTERM).
 */
function shutdownBot() {
  isReady = false;
  isConnecting = false;
  botStatus = 'stopped';
  if (sock) {
    try { sock.end(undefined); } catch (e) {}
    sock = null;
  }
}

// ==================== CONNECT ====================
async function connectWhatsApp() {
  if (isConnecting) {
    console.log('⚠️ Already connecting, skip...');
    return;
  }
  isConnecting = true;

  try {
    const { state, saveCreds } = await useMultiFileAuthState(CONFIG.sessionDir);
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log('📱 WA v' + version.join('.') + ' (latest: ' + isLatest + ')');

    sock = makeWASocket({
      version,
      logger,
      printQRInTerminal: false,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, logger),
      },
      generateHighQualityLinkPreview: false,
      syncFullHistory: false,
      getMessage: async () => ({ conversation: '' }),
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        currentQR = qr;
        botStatus = 'waiting_scan';
        console.log('📱 QR Code ready - scan from dashboard');
      }

      if (connection === 'open') {
        isConnecting = false;
        reconnectAttempts = 0;
        currentQR = null;
        botStatus = 'connected';
        botUser = sock.user?.name || sock.user?.id || 'Unknown';
        console.log('✅ BOT CONNECTED! User: ' + botUser);

        isReady = true;
        botStatus = 'ready';
        console.log('🟢 Bot READY!');
      }

      if (connection === 'close') {
        isReady = false;
        isConnecting = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const reason = lastDisconnect?.error?.message || 'unknown';
        console.log('⚠️ Disconnected (code: ' + statusCode + ', reason: ' + reason + ')');

        if (statusCode === DisconnectReason.loggedOut) {
          botStatus = 'logged_out';
          console.log('🔑 Logged out - need new QR scan');
          try {
            fs.rmSync(CONFIG.sessionDir, { recursive: true, force: true });
            fs.mkdirSync(CONFIG.sessionDir, { recursive: true });
          } catch (e) {}
          sock = null;
          setTimeout(() => connectWhatsApp(), 5000);
        } else if (statusCode === DisconnectReason.restartRequired) {
          // Restart required - reconnect immediately
          console.log('🔄 Restart required by server');
          sock = null;
          botStatus = 'reconnecting';
          setTimeout(() => connectWhatsApp(), 2000);
        } else if (reconnectAttempts < CONFIG.maxReconnectAttempts) {
          reconnectAttempts++;
          botStatus = 'reconnecting';
          const delay = Math.min(5000 * reconnectAttempts, 30000);
          console.log('🔄 Reconnect ' + reconnectAttempts + '/' + CONFIG.maxReconnectAttempts + ' in ' + (delay/1000) + 's');
          sock = null;
          setTimeout(() => connectWhatsApp(), delay);
        } else {
          botStatus = 'failed';
          sock = null;
          console.log('❌ Max reconnect reached. Use dashboard to restart.');
        }
      }
    });

    // ==================== MESSAGE HANDLER ====================
    sock.ev.on('messages.upsert', async (upsert) => {
      const { messages, type } = upsert;
      if (type !== 'notify') return;

      for (const msg of messages) {
        try {
          if (!isReady) {
            console.log('⏳ Skip (not ready)');
            continue;
          }
          if (msg.key.fromMe) continue;
          await processMessage(msg);
        } catch (error) {
          console.error('❌ Error:', error.message);
        }
      }
    });

  } catch (e) {
    console.error('❌ Connect error:', e.message);
    isConnecting = false;
    botStatus = 'error';
    if (reconnectAttempts < CONFIG.maxReconnectAttempts) {
      reconnectAttempts++;
      setTimeout(() => connectWhatsApp(), 10000);
    }
  }
}

// ==================== PROCESS MESSAGE ====================
async function processMessage(msg) {
  if (msg.key.remoteJid === 'status@broadcast') return;

  const text = extractMessageText(msg);
  if (!text) return;
  if (!text.startsWith(CONFIG.prefix)) return;

  const isGroup = msg.key.remoteJid.endsWith('@g.us');
  const chatId = msg.key.remoteJid;

  if (CONFIG.groupOnly && !isGroup) return;
  if (CONFIG.allowedGroups.length > 0 && isGroup && !CONFIG.allowedGroups.includes(chatId)) return;

  const senderPhone = isGroup
    ? msg.key.participant || msg.key.remoteJid
    : msg.key.remoteJid;
  const senderName = msg.pushName || senderPhone.split('@')[0];
  console.log('📩 ' + senderName + ': ' + text);

  // Check custom commands first
  const commandTrigger = text.trim().split(/\s+/)[0].toLowerCase();
  const customResponse = customCommands.processCommand(commandTrigger, senderName, chatId);
  if (customResponse) {
    try {
      await sock.sendMessage(chatId, { text: customResponse });
      console.log('✅ Custom cmd OK');
    } catch (e) { console.error('❌ Custom cmd error:', e.message); }
    return;
  }

  // Check if built-in command is disabled
  const builtinCommands = require('./builtinCommands');
  if (builtinCommands.isDisabled(commandTrigger)) {
    console.log('⛔ Disabled: ' + commandTrigger);
    return;
  }

  // Execute built-in command
  try {
    await handleCommand(sock, msg, chatId, senderPhone, text);
    console.log('✅ OK');
  } catch (err) {
    console.error('❌ ' + err.message);
    try {
      await sock.sendMessage(chatId, { text: '❌ Error: ' + err.message });
    } catch (e) {}
  }
}

// ==================== TEXT EXTRACTION ====================
function extractMessageText(msg) {
  const m = msg.message;
  if (!m) return null;
  if (m.conversation) return m.conversation;
  if (m.extendedTextMessage) return m.extendedTextMessage.text;
  if (m.imageMessage) return m.imageMessage.caption;
  if (m.videoMessage) return m.videoMessage.caption;
  if (m.ephemeralMessage && m.ephemeralMessage.message) {
    const inner = m.ephemeralMessage.message;
    if (inner.conversation) return inner.conversation;
    if (inner.extendedTextMessage) return inner.extendedTextMessage.text;
  }
  return null;
}

module.exports = { startBot, getBotState, restartBot, disconnectBot, shutdownBot, sendBotMessage, getBotConfig, updateBotConfig };
