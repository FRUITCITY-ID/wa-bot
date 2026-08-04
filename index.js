/**
 * WhatsApp Debt Tracker Bot - Node.js Web App
 * Deploy target: Railway (atau host Node.js lain yang support persistent storage)
 */

require('dotenv').config({ quiet: true });

const express = require('express');
const path = require('path');
const { startBot, getBotState, shutdownBot } = require('./src/bot');
const adminRoutes = require('./src/adminRoutes');
const db = require('./src/database');

const app = express();
const PORT = process.env.PORT || 3000;

// ==================== MIDDLEWARE ====================
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ==================== ADMIN API ====================
app.use('/api/admin', adminRoutes);

// ==================== PUBLIC API ROUTES ====================

// Get bot status
app.get('/api/status', (req, res) => {
  const state = getBotState();
  res.json({
    status: state.status,
    user: state.user,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
});

// Get QR code as base64
app.get('/api/qr', async (req, res) => {
  const QRCode = require('qrcode');
  const state = getBotState();

  if (!state.currentQR) {
    return res.json({ available: false, status: state.status });
  }

  try {
    const qrDataUrl = await QRCode.toDataURL(state.currentQR, {
      width: 600,
      margin: 3,
      color: { dark: '#000000', light: '#FFFFFF' },
    });
    res.json({ available: true, qr: qrDataUrl, status: state.status });
  } catch (e) {
    res.status(500).json({ error: 'Failed to generate QR' });
  }
});

// Get QR as image
app.get('/api/qr.png', async (req, res) => {
  const QRCode = require('qrcode');
  const state = getBotState();

  if (!state.currentQR) {
    res.status(404).send('No QR available');
    return;
  }

  try {
    const buffer = await QRCode.toBuffer(state.currentQR, { width: 600, margin: 3 });
    res.set('Content-Type', 'image/png');
    res.send(buffer);
  } catch (e) {
    res.status(500).send('Error generating QR');
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Serve main dashboard (public)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve admin dashboard
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ==================== START SERVER ====================
// Bind ke 0.0.0.0 supaya bisa diakses dari luar container (Railway)
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🌐 Web server running on port ${PORT}`);
  console.log(`📱 Dashboard: http://localhost:${PORT}`);
  console.log(`🔧 Admin: http://localhost:${PORT}/admin`);
  console.log('');

  // Start the WhatsApp bot
  startBot().catch((err) => {
    console.error('Fatal bot error:', err);
  });
});

// ==================== SHUTDOWN ====================
// Railway kirim SIGTERM saat redeploy/stop. Tutup socket + database dulu
// supaya session WhatsApp dan data SQLite (WAL) tidak korup.
let shuttingDown = false;

function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n👋 ${signal} received, shutting down...`);

  server.close(() => console.log('🌐 Web server closed'));
  try { shutdownBot(); } catch (e) {}
  try { db.closeDB(); } catch (e) {}

  // Beri waktu sebentar untuk flush, lalu keluar
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('uncaughtException', (err) => console.error('Uncaught:', err));
process.on('unhandledRejection', (err) => console.error('Unhandled:', err));
