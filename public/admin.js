/**
 * Admin Dashboard JavaScript
 */

const ADMIN_TOKEN = localStorage.getItem('adminToken') || 'admin123';

// ==================== API HELPER ====================
async function api(method, path, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Admin-Token': ADMIN_TOKEN },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch('/api/admin' + path, opts);
  if (res.status === 401) {
    promptLogin();
    throw new Error('Unauthorized');
  }
  return res.json();
}

function promptLogin() {
  const token = prompt('Masukkan Admin Token:');
  if (token) {
    localStorage.setItem('adminToken', token);
    location.reload();
  }
}

// ==================== STYLES ====================
const style = document.createElement('style');
style.textContent = `
nav#sidebar {
  width: 220px; background: #1e293b; border-right: 1px solid #334155;
  padding: 16px 0; flex-shrink: 0;
}
nav#sidebar a {
  display: flex; align-items: center; gap: 10px;
  padding: 12px 20px; color: #94a3b8; text-decoration: none;
  font-size: 14px; transition: all .15s;
}
nav#sidebar a:hover, nav#sidebar a.active {
  background: #334155; color: #f1f5f9;
}
main#content { flex: 1; padding: 24px; overflow-y: auto; max-height: calc(100vh - 57px); }
.card {
  background: #1e293b; border: 1px solid #334155; border-radius: 12px;
  padding: 20px; margin-bottom: 16px;
}
.card h2 { font-size: 16px; margin-bottom: 16px; color: #f1f5f9; }
.card h3 { font-size: 14px; margin-bottom: 12px; color: #cbd5e1; }
.btn {
  padding: 8px 16px; border-radius: 8px; border: none; cursor: pointer;
  font-size: 13px; font-weight: 600; transition: all .15s;
}
.btn-primary { background: #6366f1; color: #fff; }
.btn-primary:hover { background: #4f46e5; }
.btn-danger { background: #dc2626; color: #fff; }
.btn-danger:hover { background: #b91c1c; }
.btn-success { background: #059669; color: #fff; }
.btn-success:hover { background: #047857; }
.btn-warning { background: #d97706; color: #fff; }
.btn-warning:hover { background: #b45309; }
.btn-sm { padding: 5px 10px; font-size: 12px; }
input, textarea, select {
  width: 100%; padding: 10px 12px; border-radius: 8px;
  border: 1px solid #475569; background: #0f172a; color: #e2e8f0;
  font-size: 14px; margin-bottom: 12px; font-family: inherit;
}
input:focus, textarea:focus, select:focus { outline: none; border-color: #6366f1; }
textarea { min-height: 80px; resize: vertical; }
label { display: block; font-size: 13px; color: #94a3b8; margin-bottom: 4px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.table { width: 100%; border-collapse: collapse; font-size: 13px; }
.table th, .table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #334155; }
.table th { color: #94a3b8; font-weight: 600; }
.badge {
  display: inline-block; padding: 3px 8px; border-radius: 4px;
  font-size: 11px; font-weight: 600;
}
.badge-green { background: #064e3b; color: #6ee7b7; }
.badge-red { background: #450a0a; color: #fca5a5; }
.badge-yellow { background: #78350f; color: #fcd34d; }
.empty { text-align: center; color: #64748b; padding: 40px; }
.toast {
  position: fixed; bottom: 20px; right: 20px; padding: 12px 20px;
  background: #065f46; color: #d1fae5; border-radius: 8px;
  font-size: 14px; z-index: 9999; animation: fadeIn .3s;
}
.toast.error { background: #7f1d1d; color: #fca5a5; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
.switch { position: relative; display: inline-block; width: 40px; height: 22px; }
.switch input { opacity: 0; width: 0; height: 0; }
.slider { position: absolute; cursor: pointer; inset: 0; background: #475569; border-radius: 22px; transition: .3s; }
.slider:before { content: ""; position: absolute; height: 16px; width: 16px; left: 3px; bottom: 3px; background: #fff; border-radius: 50%; transition: .3s; }
input:checked + .slider { background: #6366f1; }
input:checked + .slider:before { transform: translateX(18px); }
@media (max-width: 768px) {
  .layout { flex-direction: column; }
  nav#sidebar { width: 100%; display: flex; overflow-x: auto; padding: 0; }
  nav#sidebar a { padding: 12px 16px; white-space: nowrap; }
  .grid-2 { grid-template-columns: 1fr; }
}
`;
document.head.appendChild(style);

// ==================== SIDEBAR ====================
const sidebar = document.getElementById('sidebar');
sidebar.innerHTML = `
  <a href="#" data-page="overview" class="active">📊 Overview</a>
  <a href="#" data-page="commands">⚡ Commands</a>
  <a href="#" data-page="groups">👥 Groups</a>
  <a href="#" data-page="broadcast">📢 Broadcast</a>
  <a href="#" data-page="settings">⚙️ Settings</a>
`;

sidebar.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-page]');
  if (!link) return;
  e.preventDefault();
  sidebar.querySelectorAll('a').forEach(a => a.classList.remove('active'));
  link.classList.add('active');
  loadPage(link.dataset.page);
});

// ==================== TOAST ====================
function toast(msg, isError) {
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ==================== PAGES ====================
const content = document.getElementById('content');

async function loadPage(page) {
  switch (page) {
    case 'overview': return renderOverview();
    case 'commands': return renderCommands();
    case 'groups': return renderGroups();
    case 'broadcast': return renderBroadcast();
    case 'settings': return renderSettings();
  }
}

// ==================== OVERVIEW ====================
async function renderOverview() {
  content.innerHTML = '<div class="card"><p>Loading...</p></div>';
  try {
    const data = await api('GET', '/bot/status');
    const statusMap = {
      ready: ['🟢 Bot Aktif', 'badge-green'],
      connected: ['⏳ Connecting', 'badge-yellow'],
      waiting_scan: ['📱 Scan QR', 'badge-yellow'],
      disconnected: ['🔴 Disconnected', 'badge-red'],
      reconnecting: ['🔄 Reconnecting', 'badge-yellow'],
      starting: ['⏳ Starting', 'badge-yellow'],
    };
    const [statusLabel, statusClass] = statusMap[data.status] || ['❓ Unknown', 'badge-yellow'];

    // Update header
    const dot = document.getElementById('headerDot');
    dot.className = 'status-dot' + (data.status === 'ready' ? ' ready' : data.status === 'waiting_scan' ? ' waiting' : '');
    document.getElementById('headerStatus').textContent = statusLabel;

    const upH = Math.floor(data.uptime / 3600);
    const upM = Math.floor((data.uptime % 3600) / 60);
    const mem = (data.memory.rss / 1024 / 1024).toFixed(1);

    content.innerHTML = `
      <div class="card">
        <h2>Bot Status</h2>
        <div class="grid-2">
          <div><label>Status</label><span class="badge ${statusClass}">${statusLabel}</span></div>
          <div><label>Akun</label><p>${data.user || '-'}</p></div>
          <div><label>Uptime</label><p>${upH}h ${upM}m</p></div>
          <div><label>Memory</label><p>${mem} MB</p></div>
        </div>
        <div style="margin-top:16px;display:flex;gap:8px">
          <button class="btn btn-warning" onclick="botRestart()">🔄 Restart</button>
          <button class="btn btn-danger" onclick="botDisconnect()">🔌 Disconnect & Reset</button>
        </div>
      </div>
      <div class="card">
        <h2>Config</h2>
        <div class="grid-2">
          <div><label>Prefix</label><p>${data.config.prefix}</p></div>
          <div><label>Group Only</label><p>${data.config.groupOnly ? 'Ya' : 'Tidak'}</p></div>
          <div><label>Bot Name</label><p>${data.config.botName}</p></div>
          <div><label>Max Reconnect</label><p>${data.config.maxReconnectAttempts}x</p></div>
        </div>
      </div>
    `;
  } catch (e) {
    content.innerHTML = '<div class="card"><p class="empty">Gagal memuat data</p></div>';
  }
}

async function botRestart() {
  if (!confirm('Restart bot?')) return;
  try {
    await api('POST', '/bot/restart');
    toast('Bot restarting...');
    setTimeout(renderOverview, 3000);
  } catch (e) { toast('Error: ' + e.message, true); }
}

async function botDisconnect() {
  if (!confirm('Disconnect bot dan hapus session? Kamu harus scan QR lagi.')) return;
  try {
    await api('POST', '/bot/disconnect');
    toast('Bot disconnected');
    setTimeout(renderOverview, 2000);
  } catch (e) { toast('Error: ' + e.message, true); }
}

// ==================== COMMANDS PAGE ====================
async function renderCommands() {
  content.innerHTML = '<div class="card"><p>Loading...</p></div>';
  try {
    const data = await api('GET', '/commands');
    const { builtin, custom } = data;

    // Built-in commands table
    const categoryColors = {
      transaksi: 'badge-green', info: 'badge-yellow', member: 'badge-green',
      admin: 'badge-red', fun: 'badge-yellow'
    };

    let builtinRows = '';
    for (const cmd of builtin) {
      const aliases = cmd.aliases.length > 0 ? cmd.aliases.join(', ') : '-';
      const catClass = categoryColors[cmd.category] || 'badge-yellow';
      const statusBadge = cmd.enabled
        ? '<span class="badge badge-green">Aktif</span>'
        : '<span class="badge badge-red">Nonaktif</span>';
      const overrideMark = cmd.isOverridden ? ' ✏️' : '';

      builtinRows += `<tr>
        <td><code>${cmd.trigger}</code>${overrideMark}</td>
        <td style="font-size:11px;color:#94a3b8">${aliases}</td>
        <td>${cmd.description}</td>
        <td><span class="badge ${catClass}">${cmd.category}</span></td>
        <td>${statusBadge}</td>
        <td>
          <button class="btn btn-primary btn-sm" onclick="editBuiltin('${cmd.id}')">Edit</button>
          ${cmd.enabled
            ? `<button class="btn btn-danger btn-sm" onclick="disableBuiltin('${cmd.id}')">Disable</button>`
            : `<button class="btn btn-success btn-sm" onclick="enableBuiltin('${cmd.id}')">Enable</button>`
          }
          ${cmd.isOverridden ? `<button class="btn btn-sm" style="background:#475569;color:#fff" onclick="resetBuiltin('${cmd.id}')">Reset</button>` : ''}
        </td>
      </tr>`;
    }

    // Custom commands table
    let customRows = '';
    if (custom.length === 0) {
      customRows = '<tr><td colspan="5" class="empty">Belum ada custom command. Klik "+ Tambah" untuk buat baru.</td></tr>';
    } else {
      for (const cmd of custom) {
        customRows += `<tr>
          <td><code>${cmd.trigger}</code></td>
          <td>${cmd.description || '-'}</td>
          <td><span class="badge ${cmd.enabled ? 'badge-green' : 'badge-red'}">${cmd.enabled ? 'Aktif' : 'Off'}</span></td>
          <td>${cmd.type}</td>
          <td>
            <button class="btn btn-primary btn-sm" onclick="editCommand('${cmd.id}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteCommand('${cmd.id}')">Hapus</button>
          </td>
        </tr>`;
      }
    }

    content.innerHTML = `
      <div class="card">
        <h2>📋 Built-in Commands (${builtin.length})</h2>
        <p style="font-size:13px;color:#94a3b8;margin-bottom:12px">Perintah bawaan bot — bisa di-edit response-nya atau di-disable</p>
        <table class="table">
          <thead><tr><th>Trigger</th><th>Aliases</th><th>Deskripsi</th><th>Kategori</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>${builtinRows}</tbody>
        </table>
      </div>
      <div id="builtinForm" style="display:none"></div>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
          <h2>⚡ Custom Commands (${custom.length})</h2>
          <button class="btn btn-primary" onclick="showCommandForm()">+ Tambah Command</button>
        </div>
        <p style="font-size:13px;color:#94a3b8;margin-bottom:12px">Perintah tambahan yang kamu buat sendiri</p>
        <table class="table">
          <thead><tr><th>Trigger</th><th>Deskripsi</th><th>Status</th><th>Type</th><th>Aksi</th></tr></thead>
          <tbody>${customRows}</tbody>
        </table>
      </div>
      <div id="commandForm" style="display:none"></div>
    `;
  } catch (e) {
    content.innerHTML = '<div class="card"><p class="empty">Gagal memuat commands</p></div>';
  }
}

// ==================== BUILT-IN COMMAND ACTIONS ====================
async function editBuiltin(id) {
  try {
    const cmd = await api('GET', '/commands/builtin/' + id);
    const form = document.getElementById('builtinForm');
    form.style.display = 'block';
    form.innerHTML = `
      <div class="card">
        <h2>Edit Built-in: <code>${cmd.trigger}</code></h2>
        <p style="font-size:13px;color:#94a3b8;margin-bottom:16px">
          Ubah deskripsi atau tambah custom response. Jika response diisi, bot akan membalas dengan teks ini alih-alih logic bawaan.
        </p>
        <label>Deskripsi</label>
        <input id="biDesc" value="${cmd.description}">
        <label>Custom Response (kosongkan untuk pakai logic bawaan)</label>
        <textarea id="biResponse" placeholder="Kosongkan jika ingin pakai handler bawaan...">${cmd.response || ''}</textarea>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
          <label class="switch">
            <input type="checkbox" id="biEnabled" ${cmd.enabled ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
          <span style="font-size:13px">Aktif</span>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-success" onclick="saveBuiltin('${cmd.id}')">💾 Simpan</button>
          <button class="btn btn-sm" onclick="document.getElementById('builtinForm').style.display='none'" style="background:#475569;color:#fff">Batal</button>
        </div>
      </div>
    `;
    form.scrollIntoView({ behavior: 'smooth' });
  } catch (e) { toast('Error loading command', true); }
}

async function saveBuiltin(id) {
  const data = {
    description: document.getElementById('biDesc').value,
    response: document.getElementById('biResponse').value || null,
    enabled: document.getElementById('biEnabled').checked,
  };
  try {
    await api('PUT', '/commands/builtin/' + id, data);
    toast('Command updated!');
    document.getElementById('builtinForm').style.display = 'none';
    renderCommands();
  } catch (e) { toast('Error: ' + e.message, true); }
}

async function disableBuiltin(id) {
  if (!confirm('Disable command ini? Bot tidak akan merespon perintah ini.')) return;
  try {
    await api('DELETE', '/commands/builtin/' + id);
    toast('Command disabled');
    renderCommands();
  } catch (e) { toast('Error: ' + e.message, true); }
}

async function enableBuiltin(id) {
  try {
    await api('PUT', '/commands/builtin/' + id, { enabled: true });
    toast('Command enabled');
    renderCommands();
  } catch (e) { toast('Error: ' + e.message, true); }
}

async function resetBuiltin(id) {
  if (!confirm('Reset command ini ke default?')) return;
  try {
    await api('POST', '/commands/builtin/' + id + '/reset');
    toast('Command reset to default');
    renderCommands();
  } catch (e) { toast('Error: ' + e.message, true); }
}

function showCommandForm(editData) {
  const form = document.getElementById('commandForm');
  form.style.display = 'block';
  form.innerHTML = `
    <div class="card">
      <h2>${editData ? 'Edit' : 'Tambah'} Command</h2>
      <div class="grid-2">
        <div>
          <label>Trigger (contoh: !info)</label>
          <input id="cmdTrigger" value="${editData ? editData.trigger : ''}" placeholder="!perintah">
        </div>
        <div>
          <label>Type</label>
          <select id="cmdType">
            <option value="text" ${editData?.type === 'text' ? 'selected' : ''}>Text (statis)</option>
            <option value="template" ${editData?.type === 'template' ? 'selected' : ''}>Template (variabel)</option>
          </select>
        </div>
      </div>
      <label>Deskripsi</label>
      <input id="cmdDesc" value="${editData ? editData.description : ''}" placeholder="Deskripsi singkat">
      <label>Response</label>
      <textarea id="cmdResponse" placeholder="Isi pesan balasan...">${editData ? editData.response : ''}</textarea>
      <p style="font-size:12px;color:#64748b;margin-bottom:12px">
        Template variables: {sender}, {date}, {time}, {day}, {group}
      </p>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <label class="switch">
          <input type="checkbox" id="cmdEnabled" ${!editData || editData.enabled ? 'checked' : ''}>
          <span class="slider"></span>
        </label>
        <span style="font-size:13px">Aktif</span>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-success" onclick="saveCommand('${editData ? editData.id : ''}')">💾 Simpan</button>
        <button class="btn btn-sm" onclick="document.getElementById('commandForm').style.display='none'" style="background:#475569;color:#fff">Batal</button>
      </div>
    </div>
  `;
  form.scrollIntoView({ behavior: 'smooth' });
}

async function editCommand(id) {
  try {
    const cmd = await api('GET', '/commands/custom/' + id);
    showCommandForm(cmd);
  } catch (e) { toast('Error loading command', true); }
}

async function saveCommand(id) {
  const data = {
    trigger: document.getElementById('cmdTrigger').value,
    response: document.getElementById('cmdResponse').value,
    description: document.getElementById('cmdDesc').value,
    type: document.getElementById('cmdType').value,
    enabled: document.getElementById('cmdEnabled').checked,
  };

  try {
    if (id) {
      await api('PUT', '/commands/custom/' + id, data);
      toast('Command updated!');
    } else {
      await api('POST', '/commands/custom', data);
      toast('Command created!');
    }
    renderCommands();
  } catch (e) { toast('Error: ' + e.message, true); }
}

async function deleteCommand(id) {
  if (!confirm('Hapus command ini?')) return;
  try {
    await api('DELETE', '/commands/custom/' + id);
    toast('Command deleted');
    renderCommands();
  } catch (e) { toast('Error: ' + e.message, true); }
}

// ==================== GROUPS PAGE ====================
async function renderGroups() {
  content.innerHTML = '<div class="card"><p>Loading...</p></div>';
  try {
    const groups = await api('GET', '/groups');
    if (groups.length === 0) {
      content.innerHTML = '<div class="card"><p class="empty">Belum ada data group</p></div>';
      return;
    }

    let html = '<div class="card"><h2>Groups</h2><table class="table"><thead><tr><th>Group ID</th><th>Members</th><th>Transactions</th><th>Aksi</th></tr></thead><tbody>';
    for (const g of groups) {
      const shortId = g.group_id.length > 30 ? g.group_id.substring(0, 30) + '...' : g.group_id;
      html += `<tr>
        <td title="${g.group_id}"><code style="font-size:11px">${shortId}</code></td>
        <td>${g.member_count}</td>
        <td>${g.transaction_count}</td>
        <td>
          <button class="btn btn-primary btn-sm" onclick="viewGroup('${g.group_id}')">Detail</button>
          <button class="btn btn-danger btn-sm" onclick="resetGroup('${g.group_id}')">Reset</button>
        </td>
      </tr>`;
    }
    html += '</tbody></table></div><div id="groupDetail"></div>';
    content.innerHTML = html;
  } catch (e) {
    content.innerHTML = '<div class="card"><p class="empty">Gagal memuat groups</p></div>';
  }
}

async function viewGroup(groupId) {
  const detail = document.getElementById('groupDetail');
  try {
    const [members, transactions, debts] = await Promise.all([
      api('GET', '/groups/' + encodeURIComponent(groupId) + '/members'),
      api('GET', '/groups/' + encodeURIComponent(groupId) + '/transactions?limit=20'),
      api('GET', '/groups/' + encodeURIComponent(groupId) + '/debts'),
    ]);

    let html = '<div class="card"><h2>Members</h2>';
    if (members.length > 0) {
      html += '<table class="table"><thead><tr><th>#</th><th>Nama</th><th>Phone</th></tr></thead><tbody>';
      members.forEach((m, i) => {
        html += `<tr><td>${i+1}</td><td>${m.name}</td><td><code style="font-size:11px">${m.phone}</code></td></tr>`;
      });
      html += '</tbody></table>';
    } else { html += '<p class="empty">Tidak ada member</p>'; }
    html += '</div>';

    if (debts.length > 0) {
      html += '<div class="card"><h2>Hutang Aktif</h2><table class="table"><thead><tr><th>Dari</th><th>Ke</th><th>Jumlah</th></tr></thead><tbody>';
      for (const d of debts) {
        const fromName = members.find(m => m.phone === d.from)?.name || d.from;
        const toName = members.find(m => m.phone === d.to)?.name || d.to;
        html += `<tr><td>${fromName}</td><td>${toName}</td><td>Rp ${d.amount.toLocaleString('id-ID')}</td></tr>`;
      }
      html += '</tbody></table></div>';
    }

    if (transactions.length > 0) {
      html += '<div class="card"><h2>Transaksi Terakhir</h2><table class="table"><thead><tr><th>ID</th><th>Payer</th><th>Desc</th><th>Amount</th><th>Date</th><th>Aksi</th></tr></thead><tbody>';
      for (const tx of transactions) {
        const payerName = members.find(m => m.phone === tx.payer_phone)?.name || tx.payer_phone.split('@')[0];
        const date = new Date(tx.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
        html += `<tr>
          <td>#${tx.id}</td><td>${payerName}</td><td>${tx.description}</td>
          <td>Rp ${tx.total_amount.toLocaleString('id-ID')}</td><td>${date}</td>
          <td><button class="btn btn-danger btn-sm" onclick="deleteTx('${groupId}',${tx.id})">🗑️</button></td>
        </tr>`;
      }
      html += '</tbody></table></div>';
    }

    detail.innerHTML = html;
    detail.scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    detail.innerHTML = '<div class="card"><p class="empty">Error loading group detail</p></div>';
  }
}

async function resetGroup(groupId) {
  if (!confirm('Reset SEMUA data group ini? Tidak bisa di-undo!')) return;
  try {
    await api('DELETE', '/groups/' + encodeURIComponent(groupId) + '/reset');
    toast('Group data reset');
    renderGroups();
  } catch (e) { toast('Error: ' + e.message, true); }
}

async function deleteTx(groupId, txId) {
  if (!confirm('Hapus transaksi #' + txId + '?')) return;
  try {
    await api('DELETE', '/transactions/' + encodeURIComponent(groupId) + '/' + txId);
    toast('Transaksi dihapus');
    viewGroup(groupId);
  } catch (e) { toast('Error: ' + e.message, true); }
}

// ==================== BROADCAST PAGE ====================
async function renderBroadcast() {
  let groupOptions = '<option value="">Pilih group...</option>';
  try {
    const groups = await api('GET', '/groups');
    for (const g of groups) {
      const label = g.group_id.length > 40 ? g.group_id.substring(0, 40) + '...' : g.group_id;
      groupOptions += `<option value="${g.group_id}">${label} (${g.member_count} members)</option>`;
    }
  } catch (e) {}

  content.innerHTML = `
    <div class="card">
      <h2>📢 Broadcast Message</h2>
      <p style="font-size:13px;color:#94a3b8;margin-bottom:16px">Kirim pesan ke group melalui bot</p>
      <label>Group</label>
      <select id="bcGroup">${groupOptions}</select>
      <label>Pesan</label>
      <textarea id="bcMessage" placeholder="Tulis pesan yang ingin dikirim..."></textarea>
      <button class="btn btn-success" onclick="sendBroadcast()">📤 Kirim</button>
    </div>
  `;
}

async function sendBroadcast() {
  const groupId = document.getElementById('bcGroup').value;
  const message = document.getElementById('bcMessage').value;
  if (!groupId || !message) return toast('Pilih group dan tulis pesan', true);

  try {
    await api('POST', '/broadcast', { groupId, message });
    toast('Pesan terkirim!');
    document.getElementById('bcMessage').value = '';
  } catch (e) { toast('Error: ' + e.message, true); }
}

// ==================== SETTINGS PAGE ====================
async function renderSettings() {
  content.innerHTML = '<div class="card"><p>Loading...</p></div>';
  try {
    const data = await api('GET', '/bot/status');
    const cfg = data.config;

    content.innerHTML = `
      <div class="card">
        <h2>⚙️ Bot Settings</h2>
        <div class="grid-2">
          <div>
            <label>Bot Name</label>
            <input id="cfgBotName" value="${cfg.botName}">
          </div>
          <div>
            <label>Command Prefix</label>
            <input id="cfgPrefix" value="${cfg.prefix}" maxlength="3">
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
          <label class="switch">
            <input type="checkbox" id="cfgGroupOnly" ${cfg.groupOnly ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
          <span style="font-size:13px">Group Only (abaikan chat pribadi)</span>
        </div>
        <div class="grid-2">
          <div>
            <label>Max Reconnect Attempts</label>
            <input id="cfgMaxReconnect" type="number" value="${cfg.maxReconnectAttempts}">
          </div>
          <div>
            <label>Reconnect Interval (ms)</label>
            <input id="cfgReconnectInterval" type="number" value="${cfg.reconnectInterval}">
          </div>
        </div>
        <button class="btn btn-success" onclick="saveSettings()">💾 Simpan Settings</button>
      </div>
      <div class="card">
        <h2>🔐 Admin Token</h2>
        <p style="font-size:13px;color:#94a3b8;margin-bottom:12px">
          Token saat ini disimpan di browser. Set environment variable ADMIN_TOKEN di Railway (tab Variables) untuk keamanan.
        </p>
        <label>Token</label>
        <input id="cfgToken" type="password" value="${ADMIN_TOKEN}">
        <button class="btn btn-primary" onclick="updateToken()">Update Token (browser)</button>
      </div>
    `;
  } catch (e) {
    content.innerHTML = '<div class="card"><p class="empty">Gagal memuat settings</p></div>';
  }
}

async function saveSettings() {
  const data = {
    botName: document.getElementById('cfgBotName').value,
    prefix: document.getElementById('cfgPrefix').value,
    groupOnly: document.getElementById('cfgGroupOnly').checked,
    maxReconnectAttempts: parseInt(document.getElementById('cfgMaxReconnect').value),
    reconnectInterval: parseInt(document.getElementById('cfgReconnectInterval').value),
  };
  try {
    await api('PUT', '/bot/config', data);
    toast('Settings saved!');
  } catch (e) { toast('Error: ' + e.message, true); }
}

function updateToken() {
  const token = document.getElementById('cfgToken').value;
  if (token) {
    localStorage.setItem('adminToken', token);
    toast('Token updated di browser');
    location.reload();
  }
}

// ==================== INIT ====================
loadPage('overview');
setInterval(() => {
  const activePage = sidebar.querySelector('a.active');
  if (activePage && activePage.dataset.page === 'overview') {
    renderOverview();
  }
}, 10000);
