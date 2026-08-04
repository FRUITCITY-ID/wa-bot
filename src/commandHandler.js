/**
 * Command Handler for WhatsApp Debt Tracker Bot
 * Parses and processes user commands from WhatsApp messages
 */

const db = require('./database');
const { downloadMediaMessage } = require('baileys');
const { Sticker, StickerTypes } = require('wa-sticker-formatter');

// Format currency (Indonesian Rupiah)
function formatCurrency(amount) {
  return 'Rp ' + amount.toLocaleString('id-ID', { maximumFractionDigits: 0 });
}

// Format phone number for display
function formatPhone(groupId, phone) {
  return db.getMemberName(groupId, phone);
}

// Parse amount from string (supports k/rb/jt shortcuts)
function parseAmount(str) {
  if (!str) return NaN;
  str = str.toLowerCase().replace(/[.,]/g, '').replace(/rp/g, '').trim();

  if (str.endsWith('jt') || str.endsWith('juta')) {
    return parseFloat(str) * 1000000;
  }
  if (str.endsWith('rb') || str.endsWith('ribu') || str.endsWith('k')) {
    return parseFloat(str) * 1000;
  }
  return parseFloat(str);
}

// Parse mentioned users from message
function parseMentions(message, groupId) {
  const mentions = [];

  // Parse @mentions (WhatsApp format: @628xxx)
  if (message.mentionedJid && message.mentionedJid.length > 0) {
    for (const jid of message.mentionedJid) {
      mentions.push(jid);
    }
  }

  return mentions;
}

// Resolve a name/alias/mention to phone number
function resolveUser(groupId, text) {
  text = text.trim();

  // If it's a @mention format
  if (text.startsWith('@')) {
    const phoneNum = text.replace('@', '');
    if (phoneNum.match(/^\d+$/)) {
      return phoneNum + '@s.whatsapp.net';
    }
    // Try as alias
    return db.resolveAlias(groupId, phoneNum);
  }

  // Try as alias
  const resolved = db.resolveAlias(groupId, text);
  if (resolved) return resolved;

  // Try finding by name
  const members = db.getGroupMembers(groupId);
  const match = members.find(m =>
    m.name.toLowerCase() === text.toLowerCase()
  );
  if (match) return match.phone;

  return null;
}

/**
 * Main command processor
 * @param {object} sock - Baileys socket
 * @param {object} msg - Message object
 * @param {string} groupId - Group JID
 * @param {string} senderPhone - Sender phone JID
 * @param {string} text - Message text
 */
async function handleCommand(sock, msg, groupId, senderPhone, text) {
  const parts = text.trim().split(/\s+/);
  const command = parts[0].toLowerCase();

  // Auto-register sender implicitly
  const pushName = msg.pushName || senderPhone.split('@')[0];
  db.ensureMemberExists(groupId, senderPhone, pushName);

  try {
    switch (command) {
      case '!help':
      case '!bantuan':
        return await sendHelp(sock, groupId);

      case '!bayar':
      case '!beli':
      case '!expense':
        return await handleExpense(sock, msg, groupId, senderPhone, parts.slice(1), text);

      case '!transfer':
      case '!lunas':
      case '!settle':
        return await handleSettlement(sock, msg, groupId, senderPhone, parts.slice(1), text);

      case '!cek':
      case '!hutang':
      case '!status':
        return await handleCheckAll(sock, groupId);

      case '!ceksaya':
      case '!saya':
      case '!my':
        return await handleCheckPersonal(sock, groupId, senderPhone);

      case '!ringkas':
      case '!simplify':
        return await handleSimplify(sock, groupId);

      case '!riwayat':
      case '!history':
        return await handleHistory(sock, groupId, parts[1]);

      case '!hapus':
      case '!delete':
        return await handleDelete(sock, groupId, parts[1]);

      case '!alias':
        return await handleAlias(sock, msg, groupId, parts.slice(1), text);

      case '!daftaralias':
      case '!aliases':
        return await handleListAliases(sock, groupId);

      case '!daftar':
      case '!register':
        return await handleRegister(sock, msg, groupId, senderPhone, parts.slice(1));

      case '!daftarkan':
        return await handleRegisterOther(sock, msg, groupId, parts.slice(1));

      case '!daftarsemua':
      case '!syncgroup':
        return await handleSyncGroup(sock, groupId);

      case '!anggota':
      case '!members':
        return await handleListMembers(sock, groupId);

      case '!rank':
      case '!ranking':
      case '!peringkat':
        return await handleRank(sock, groupId);

      case '!catathutang':
      case '!tagih':
        return await handleRecordDebt(sock, msg, groupId, senderPhone, parts.slice(1));

      case '!hutangsaya':
      case '!ngutang':
        return await handleRecordMyDebt(sock, msg, groupId, senderPhone, parts.slice(1));

      case '!nikahansappo':
        return await handleNikahan(sock, groupId);

      case '!sticker':
      case '!stiker':
        return await handleSticker(sock, msg, groupId);

      case '!reset':
        return await handleReset(sock, groupId, senderPhone);

      default:
        return null;
    }
  } catch (error) {
    console.error('Command error:', error);
    await sendMessage(sock, groupId, `❌ *Error:* ${error.message}`);
  }
}

// ==================== COMMAND HANDLERS ====================

async function sendHelp(sock, groupId) {
  const helpText = `╔══════════════════════╗
║  💰 *BOT HUTANG*  💰  ║
╚══════════════════════╝

📝 *CATAT PENGELUARAN*
\`!bayar [jumlah] [deskripsi] @orang1 @orang2\`
Contoh: \`!bayar 100k pizza @Adi @Budi @Cici\`
→ Kamu bayar 100rb untuk pizza, dibagi rata ke yang di-tag

📝 *CATAT DENGAN NOMINAL BERBEDA*
\`!bayar [deskripsi] @orang1 [jumlah1] @orang2 [jumlah2]\`
Contoh: \`!bayar makan @Adi 25k @Budi 30k\`
→ Adi hutang 25rb, Budi hutang 30rb ke kamu

💸 *BAYAR/LUNASI HUTANG*
\`!transfer [jumlah] @orang\`
Contoh: \`!transfer 50k @Adi\`

\`!lunas @orang\`
→ Otomatis melunasi selisih seluruh hutang kamu ke orang tersebut (atau sebaliknya)

📊 *CEK SEMUA HUTANG*
\`!cek\` → Lihat ringkasan hutang semua orang

📊 *CEK HUTANG PRIBADI*
\`!saya\` → Lihat hutang kamu saja

🔄 *RINGKASAN SIMPEL*
\`!ringkas\` → Cara tercepat lunasi semua hutang

📜 *RIWAYAT*
\`!riwayat [jumlah]\` → Lihat riwayat transaksi

🏷️ *ALIAS (NAMA PENDEK)*
\`!alias [nama] @orang\` → Buat alias
\`!daftaralias\` → Lihat semua alias

✍️ *CATAT HUTANG MANUAL*
\`!catathutang [jumlah] @orang [ket]\`
→ Catat hutang orang lain ke kamu
Contoh: \`!catathutang 25k @Rafli beli siomay\`

\`!hutangsaya [jumlah] @orang [ket]\`
→ Catat hutang kamu ke orang lain
Contoh: \`!hutangsaya 25k @Rafli beli minum\`

🏆 *RANKING*
\`!rank\` → Lihat siapa yang hutang paling banyak

🎨 *TOOLS*
\`!sticker\` → Kirim/reply gambar dengan tulisan !sticker untuk membuat stiker

👥 *ANGGOTA*
\`!daftar [nama]\` → Daftar dengan nama
\`!daftarsemua\` → Sync semua anggota group
\`!anggota\` → Lihat anggota terdaftar

🗑️ *HAPUS & RESET*
\`!hapus [id]\` → Hapus transaksi
\`!reset\` → Reset semua data group

💡 *TIPS:*
• Gunakan k/rb untuk ribuan (50k = 50rb = 50000)
• Gunakan jt untuk jutaan (1jt = 1000000)
• Bisa tag langsung pakai @mention
• Bisa pakai alias yang sudah didaftarkan`;

  await sendMessage(sock, groupId, helpText);
}

async function handleExpense(sock, msg, groupId, senderPhone, args, fullText) {
  if (args.length < 2) {
    return await sendMessage(sock, groupId,
      `❌ Format salah!\n\nGunakan:\n\`!bayar [jumlah] [deskripsi] @orang1 @orang2\`\n\nContoh: \`!bayar 100k pizza @Adi @Budi\``
    );
  }

  // Strategy 1: !bayar [amount] [desc] @person1 @person2 (split equally)
  // Strategy 2: !bayar [desc] @person1 [amount1] @person2 [amount2] (custom amounts)

  const firstAmount = parseAmount(args[0]);

  if (!isNaN(firstAmount)) {
    // Strategy 1: Equal split
    return await handleEqualSplit(sock, msg, groupId, senderPhone, firstAmount, args.slice(1), fullText);
  } else {
    // Strategy 2: Custom amounts
    return await handleCustomSplit(sock, msg, groupId, senderPhone, args, fullText);
  }
}

async function handleEqualSplit(sock, msg, groupId, senderPhone, totalAmount, args, fullText) {
  // Extract description and participants
  const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  let description = '';
  const participantNames = [];

  // Everything that's not a @mention is description
  for (const arg of args) {
    if (arg.startsWith('@')) {
      participantNames.push(arg);
    } else {
      // Check if it's an alias
      const resolved = resolveUser(groupId, arg);
      if (resolved && args.indexOf(arg) > 0) {
        participantNames.push(arg);
      } else {
        description += (description ? ' ' : '') + arg;
      }
    }
  }

  // Resolve all participants
  let participants = [];

  // From WhatsApp mentions
  for (const jid of mentionedJids) {
    if (!participants.includes(jid)) {
      participants.push(jid);
      // Auto-register mentioned users
      db.ensureMemberExists(groupId, jid, jid.split('@')[0]);
    }
  }

  // From text aliases/names
  for (const name of participantNames) {
    const resolved = resolveUser(groupId, name);
    if (resolved && !participants.includes(resolved)) {
      participants.push(resolved);
      db.ensureMemberExists(groupId, resolved, resolved.split('@')[0]);
    }
  }

  if (participants.length === 0) {
    return await sendMessage(sock, groupId,
      `❌ Tidak ada peserta yang ditag!\n\nTag orang yang ikut: \`!bayar 100k pizza @Adi @Budi\``
    );
  }

  // Calculate share per person
  const sharePerPerson = totalAmount / participants.length;

  const participantData = participants.map(phone => ({
    phone,
    amount: Math.round(sharePerPerson * 100) / 100
  }));

  const txId = db.addExpense(groupId, senderPhone, description || 'Pengeluaran', totalAmount, participantData);

  // Build confirmation message
  const payerName = formatPhone(groupId, senderPhone);
  let confirmMsg = `✅ *Transaksi #${txId} Tercatat!*\n\n`;
  confirmMsg += `💰 *${payerName}* bayar *${formatCurrency(totalAmount)}*\n`;
  confirmMsg += `📝 Untuk: *${description || 'Pengeluaran'}*\n`;
  confirmMsg += `👥 Dibagi ${participants.length} orang:\n\n`;

  for (const p of participantData) {
    const pName = formatPhone(groupId, p.phone);
    const emoji = p.phone === senderPhone ? '👤' : '👤';
    confirmMsg += `  ${emoji} ${pName}: *${formatCurrency(p.amount)}*\n`;
  }

  confirmMsg += `\n💡 Ketik \`!cek\` untuk lihat ringkasan hutang`;

  await sendMessage(sock, groupId, confirmMsg);
}

async function handleCustomSplit(sock, msg, groupId, senderPhone, args, fullText) {
  const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  let description = '';
  const customSplits = [];
  let currentPerson = null;

  for (const arg of args) {
    if (arg.startsWith('@')) {
      // Check if there's a mentioned JID for this
      const phoneNum = arg.replace('@', '');
      let resolved = null;

      // Try from WhatsApp mentions
      for (const jid of mentionedJids) {
        if (jid.startsWith(phoneNum)) {
          resolved = jid;
          break;
        }
      }

      // Try as alias
      if (!resolved) {
        resolved = resolveUser(groupId, arg);
      }

      if (resolved) {
        currentPerson = resolved;
        db.ensureMemberExists(groupId, resolved, resolved.split('@')[0]);
      }
    } else {
      const amount = parseAmount(arg);
      if (!isNaN(amount) && currentPerson) {
        customSplits.push({ phone: currentPerson, amount });
        currentPerson = null;
      } else if (isNaN(amount)) {
        description += (description ? ' ' : '') + arg;
      }
    }
  }

  if (customSplits.length === 0) {
    return await sendMessage(sock, groupId,
      `❌ Format salah!\n\nGunakan:\n\`!bayar [deskripsi] @Adi 25k @Budi 30k\``
    );
  }

  const totalAmount = customSplits.reduce((sum, s) => sum + s.amount, 0);
  const txId = db.addExpense(groupId, senderPhone, description || 'Pengeluaran', totalAmount, customSplits);

  const payerName = formatPhone(groupId, senderPhone);
  let confirmMsg = `✅ *Transaksi #${txId} Tercatat!*\n\n`;
  confirmMsg += `💰 *${payerName}* bayar *${formatCurrency(totalAmount)}*\n`;
  confirmMsg += `📝 Untuk: *${description || 'Pengeluaran'}*\n`;
  confirmMsg += `👥 Detail:\n\n`;

  for (const s of customSplits) {
    const pName = formatPhone(groupId, s.phone);
    confirmMsg += `  👤 ${pName}: *${formatCurrency(s.amount)}*\n`;
  }

  confirmMsg += `\n💡 Ketik \`!cek\` untuk lihat ringkasan hutang`;

  await sendMessage(sock, groupId, confirmMsg);
}

async function handleSettlement(sock, msg, groupId, senderPhone, args, fullText) {
  if (args.length === 0) {
    return await sendMessage(sock, groupId,
      `❌ Format salah!\n\nGunakan: \`!lunas @orang\` atau \`!transfer [jumlah] @orang\``
    );
  }

  // Find if they provided an amount
  let amount = parseAmount(args[0]);
  let isFullSettle = isNaN(amount); // If no amount is provided, it's a full settle (!lunas @nama)

  // Resolve recipients
  const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  let recipientPhones = new Set();

  if (mentionedJids.length > 0) {
    for (const jid of mentionedJids) {
      recipientPhones.add(jid);
    }
  }

  for (let i = isFullSettle ? 0 : 1; i < args.length; i++) {
    if (args[i].startsWith('@')) {
      const alias = args[i].replace('@', '');
      const jid = db.resolveAlias(groupId, alias);
      if (jid) recipientPhones.add(jid);
    }
  }

  const recipients = Array.from(recipientPhones);

  if (recipients.length === 0) {
    if (isFullSettle) {
      return await sendMessage(sock, groupId, `❌ Format salah! Gunakan: \`!lunas @orang\``);
    } else {
      return await sendMessage(sock, groupId, `❌ Tag orangnya! Contoh: \`!transfer 50k @Adi\``);
    }
  }

  let confirmMsg = `✅ *Pembayaran Tercatat!*\n\n`;
  const senderName = formatPhone(groupId, senderPhone);
  
  if (isFullSettle) {
    // Process full settlement for each target using current net balance
    for (const recipient of recipients) {
      const { owes, owed } = db.getPersonalDebts(groupId, senderPhone);
      
      let amountToSettle = 0;
      let isSenderPaying = true;
      
      // Does sender owe target?
      const oweToTarget = owes.find(o => o.phone === recipient);
      if (oweToTarget) {
        amountToSettle = oweToTarget.amount;
        isSenderPaying = true;
      } else {
        // Does target owe sender?
        const targetOwed = owed.find(o => o.phone === recipient);
        if (targetOwed) {
          amountToSettle = targetOwed.amount;
          isSenderPaying = false;
        }
      }

      const recipientName = formatPhone(groupId, recipient);

      if (amountToSettle === 0) {
        confirmMsg += `ℹ️ Tidak ada hutang antara *${senderName}* dengan *${recipientName}*\n\n`;
      } else {
        if (isSenderPaying) {
          db.addSettlement(groupId, senderPhone, recipient, amountToSettle);
          confirmMsg += `💸 *${senderName}* melunasi hutang ke *${recipientName}* sebesar *${formatCurrency(amountToSettle)}*\n\n`;
        } else {
          db.addSettlement(groupId, recipient, senderPhone, amountToSettle);
          confirmMsg += `💸 *${recipientName}* melunasi hutang ke *${senderName}* sebesar *${formatCurrency(amountToSettle)}*\n\n`;
        }
      }
    }
  } else {
    // Process specific amount transfer (it assumes sender is paying the target, and split evenly or just paid to each)
    for (const recipient of recipients) {
      db.addSettlement(groupId, senderPhone, recipient, amount);
      const recipientName = formatPhone(groupId, recipient);
      confirmMsg += `💸 *${senderName}* → *${recipientName}* : *${formatCurrency(amount)}*\n`;
    }
  }

  confirmMsg += `💡 Ketik \`!cek\` untuk lihat sisa hutang`;
  await sendMessage(sock, groupId, confirmMsg);
}

async function handleCheckAll(sock, groupId) {
  const transactions = db.getTransactionHistory(groupId, 50);

  if (transactions.length === 0) {
    return await sendMessage(sock, groupId,
      `✨ *Tidak ada hutang!*\n\nSemua sudah lunas 🎉`
    );
  }

  let msg = `╔══════════════════════╗\n`;
  msg += `║  📊 *RINGKASAN HUTANG*  ║\n`;
  msg += `╚══════════════════════╝\n\n`;

  for (const tx of transactions) {
    const payerName = formatPhone(groupId, tx.payer_phone);
    const date = new Date(tx.created_at).toLocaleDateString('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: 'Asia/Jakarta'
    });

    msg += `📝 *#${tx.id} - ${tx.description}*\n`;
    msg += `   💰 *${payerName}* bayar *${formatCurrency(tx.total_amount)}*\n`;
    msg += `   📅 ${date} WIB\n`;

    if (tx.participants) {
      const parts = tx.participants.split(',');
      for (const p of parts) {
        const [phone, amount] = p.split(':');
        const pName = formatPhone(groupId, phone);
        msg += `   → *${pName}* hutang *${formatCurrency(parseFloat(amount))}*\n`;
      }
    }
    msg += `\n`;
  }

  const simplified = db.getSimplifiedDebts(groupId);
  if (simplified.length > 0) {
    msg += `━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `💳 *SISA HUTANG:*\n\n`;
    for (const t of simplified) {
      const fromName = formatPhone(groupId, t.from);
      const toName = formatPhone(groupId, t.to);
      msg += `  🔴 *${fromName}* hutang *${formatCurrency(t.amount)}* ke *${toName}*\n`;
    }
  }

  msg += `\n💡 Ketik \`!saya\` untuk lihat hutang pribadi`;
  msg += `\n💡 Ketik \`!ringkas\` untuk cara tercepat lunasi`;

  await sendMessage(sock, groupId, msg);
}

async function handleCheckPersonal(sock, groupId, phone) {
  const { owes, owed } = db.getPersonalDebts(groupId, phone);
  const name = formatPhone(groupId, phone);

  let msg = `📊 *Data Hutang - ${name}*\n\n`;

  if (owes.length === 0 && owed.length === 0) {
    msg += `✨ Tidak punya hutang! Semua bersih 🎉`;
    return await sendMessage(sock, groupId, msg);
  }

  if (owed.length > 0) {
    msg += `🟢 *HUTANG ORANG KE SAYA:*\n`;
    let totalOwed = 0;
    for (const o of owed) {
      const oName = formatPhone(groupId, o.phone);
      msg += `  → *${oName}* hutang *${formatCurrency(o.amount)}* ke kamu\n`;
      totalOwed += o.amount;
    }
    msg += `  📌 Total piutang: *${formatCurrency(totalOwed)}*\n\n`;
  }

  if (owes.length > 0) {
    msg += `🔴 *HUTANG SAYA KE ORANG:*\n`;
    let totalOwes = 0;
    for (const o of owes) {
      const oName = formatPhone(groupId, o.phone);
      msg += `  → Kamu hutang *${formatCurrency(o.amount)}* ke *${oName}*\n`;
      totalOwes += o.amount;
    }
    msg += `  📌 Total hutang: *${formatCurrency(totalOwes)}*\n`;
  }

  msg += `\n*(Catatan: Semua nominal di atas sudah otomatis dihitung/dikurangi jika terdapat hutang timbal balik)*`;

  await sendMessage(sock, groupId, msg);
}

async function handleSimplify(sock, groupId) {
  const transfers = db.getSimplifiedDebts(groupId);

  if (transfers.length === 0) {
    return await sendMessage(sock, groupId,
      `✨ *Tidak ada hutang!* Semua sudah lunas 🎉`
    );
  }

  let msg = `╔══════════════════════╗\n`;
  msg += `║  🔄 *RINGKASAN SIMPEL*  ║\n`;
  msg += `╚══════════════════════╝\n\n`;
  msg += `Cara tercepat lunasi semua hutang:\n\n`;

  for (let i = 0; i < transfers.length; i++) {
    const t = transfers[i];
    const fromName = formatPhone(groupId, t.from);
    const toName = formatPhone(groupId, t.to);
    msg += `  ${i + 1}. *${fromName}* transfer *${formatCurrency(t.amount)}* ke *${toName}*\n`;
  }

  msg += `\n📌 Hanya butuh *${transfers.length} transaksi* untuk lunasi semua!\n`;
  msg += `\n💡 Setelah transfer, catat dengan:\n\`!transfer [jumlah] @orang\``;

  await sendMessage(sock, groupId, msg);
}

async function handleHistory(sock, groupId, limitStr) {
  const limit = parseInt(limitStr) || 10;
  const transactions = db.getTransactionHistory(groupId, limit);
  const settlements = db.getSettlementHistory(groupId, limit);

  if (transactions.length === 0 && settlements.length === 0) {
    return await sendMessage(sock, groupId,
      `📜 Belum ada riwayat transaksi.`
    );
  }

  let msg = `╔══════════════════════╗\n`;
  msg += `║  📜 *RIWAYAT TRANSAKSI*  ║\n`;
  msg += `╚══════════════════════╝\n\n`;

  if (transactions.length > 0) {
    msg += `💳 *Pengeluaran:*\n`;
    for (const tx of transactions) {
      const payerName = formatPhone(groupId, tx.payer_phone);
      const date = new Date(tx.created_at).toLocaleDateString('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
        timeZone: 'Asia/Jakarta'
      });
      msg += `\n  #${tx.id} | ${date}\n`;
      msg += `  💰 *${payerName}* bayar *${formatCurrency(tx.total_amount)}*\n`;
      msg += `  📝 ${tx.description}\n`;

      if (tx.participants) {
        const parts = tx.participants.split(',');
        for (const p of parts) {
          const [phone, amount] = p.split(':');
          const pName = formatPhone(groupId, phone);
          msg += `    → ${pName}: ${formatCurrency(parseFloat(amount))}\n`;
        }
      }
    }
  }

  if (settlements.length > 0) {
    msg += `\n💸 *Pembayaran:*\n`;
    for (const s of settlements) {
      const fromName = formatPhone(groupId, s.from_phone);
      const toName = formatPhone(groupId, s.to_phone);
      const date = new Date(s.created_at).toLocaleDateString('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
        timeZone: 'Asia/Jakarta'
      });
      msg += `  ${date} | ${fromName} → ${toName}: ${formatCurrency(s.amount)}\n`;
    }
  }

  await sendMessage(sock, groupId, msg);
}

async function handleDelete(sock, groupId, txIdStr) {
  const txId = parseInt(txIdStr);
  if (isNaN(txId)) {
    return await sendMessage(sock, groupId,
      `❌ Format salah! Gunakan: \`!hapus [id_transaksi]\`\n\nCek ID di \`!riwayat\``
    );
  }

  const deleted = db.deleteTransaction(groupId, txId);
  if (!deleted) {
    return await sendMessage(sock, groupId, `❌ Transaksi #${txId} tidak ditemukan.`);
  }

  await sendMessage(sock, groupId,
    `🗑️ Transaksi #${txId} (*${deleted.description}* - ${formatCurrency(deleted.total_amount)}) telah dihapus.`
  );
}

async function handleAlias(sock, msg, groupId, args, fullText) {
  if (args.length < 2) {
    return await sendMessage(sock, groupId,
      `❌ Format salah!\n\nGunakan: \`!alias [nama_pendek] @orang\`\nContoh: \`!alias adi @628123456789\``
    );
  }

  const aliasName = args[0];
  const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];

  let targetPhone;
  if (mentionedJids.length > 0) {
    targetPhone = mentionedJids[0];
  } else {
    targetPhone = resolveUser(groupId, args.slice(1).join(' '));
  }

  if (!targetPhone) {
    return await sendMessage(sock, groupId, `❌ Tag orang yang ingin diberi alias.`);
  }

  db.setAlias(groupId, aliasName, targetPhone);
  const personName = formatPhone(groupId, targetPhone);

  await sendMessage(sock, groupId,
    `✅ Alias "*${aliasName}*" berhasil dibuat untuk *${personName}*\n\nSekarang bisa pakai "${aliasName}" sebagai pengganti @mention`
  );
}

async function handleListAliases(sock, groupId) {
  const aliases = db.getAliases(groupId);

  if (aliases.length === 0) {
    return await sendMessage(sock, groupId,
      `📝 Belum ada alias.\n\nBuat dengan: \`!alias [nama] @orang\``
    );
  }

  let msg = `🏷️ *Daftar Alias:*\n\n`;
  for (const a of aliases) {
    const name = formatPhone(groupId, a.phone);
    msg += `  • *${a.alias}* → ${name}\n`;
  }

  await sendMessage(sock, groupId, msg);
}

// ==================== REGISTER HANDLERS ====================

async function handleRegister(sock, msg, groupId, senderPhone, args) {
  const name = args.join(' ').trim();

  if (!name) {
    return await sendMessage(sock, groupId,
      `❌ Format: \`!daftar [nama kamu]\`\n\nContoh: \`!daftar Adi\``
    );
  }

  db.registerMember(groupId, senderPhone, name);

  // Also auto-create alias from the name
  db.setAlias(groupId, name.toLowerCase(), senderPhone);

  await sendMessage(sock, groupId,
    `✅ *${name}* berhasil terdaftar!\n\nSekarang orang lain bisa pakai nama "${name}" saat mencatat hutang.\n\n💡 Ajak teman lain daftar juga: \`!daftar [nama]\``
  );
}

async function handleRegisterOther(sock, msg, groupId, args) {
  if (args.length < 2) {
    return await sendMessage(sock, groupId,
      `❌ Format: \`!daftarkan [nama] @orang\`\n\nContoh: \`!daftarkan Budi @628123456789\``
    );
  }

  const name = args[0];
  const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];

  let targetPhone;
  if (mentionedJids.length > 0) {
    targetPhone = mentionedJids[0];
  } else {
    // Try to resolve from text
    const phoneText = args.slice(1).join(' ').replace('@', '');
    if (phoneText.match(/^\d+$/)) {
      targetPhone = phoneText + '@s.whatsapp.net';
    }
  }

  if (!targetPhone) {
    return await sendMessage(sock, groupId,
      `❌ Tag orangnya! Contoh: \`!daftarkan Budi @628123456789\``
    );
  }

  db.registerMember(groupId, targetPhone, name);
  db.setAlias(groupId, name.toLowerCase(), targetPhone);

  await sendMessage(sock, groupId,
    `✅ *${name}* terdaftar!\nAlias "${name.toLowerCase()}" bisa dipakai untuk mencatat hutang.`
  );
}

async function handleSyncGroup(sock, groupId) {
  try {
    const metadata = await sock.groupMetadata(groupId);
    let count = 0;

    for (const p of metadata.participants) {
      const name = p.notify || p.id.split('@')[0];
      db.registerMember(groupId, p.id, name);
      count++;
    }

    await sendMessage(sock, groupId,
      `✅ *${count} anggota* berhasil di-sync dari group!\n\n💡 Ketik \`!anggota\` untuk lihat daftar.\n💡 Ganti nama dengan: \`!daftar [nama kamu]\``
    );
  } catch (err) {
    await sendMessage(sock, groupId,
      `❌ Gagal sync: ${err.message}\n\nAnggota bisa daftar manual: \`!daftar [nama]\``
    );
  }
}

async function handleListMembers(sock, groupId) {
  const members = db.getGroupMembers(groupId);

  if (members.length === 0) {
    return await sendMessage(sock, groupId,
      `👥 Belum ada anggota terdaftar.\n\n💡 Cara daftar:\n• Ketik \`!daftar [nama]\` untuk daftar sendiri\n• Ketik \`!daftarsemua\` untuk sync semua anggota group`
    );
  }

  let msg = `👥 *Anggota Terdaftar (${members.length}):*\n\n`;
  for (let i = 0; i < members.length; i++) {
    msg += `  ${i + 1}. *${members[i].name}*\n`;
  }

  msg += `\n💡 Ganti nama: \`!daftar [nama baru]\``;
  msg += `\n💡 Sync group: \`!daftarsemua\``;

  await sendMessage(sock, groupId, msg);
}

async function handleReset(sock, groupId, senderPhone) {
  db.resetGroup(groupId);
  const name = formatPhone(groupId, senderPhone);

  await sendMessage(sock, groupId,
    `🔄 *Data group telah direset oleh ${name}!*\n\nSemua transaksi dan hutang telah dihapus.`
  );
}

// ==================== RANK HANDLER ====================

async function handleRank(sock, groupId) {
  const ranking = db.getDebtRanking(groupId);

  if (ranking.length === 0) {
    return await sendMessage(sock, groupId, `✨ Tidak ada hutang! Semua bersih 🎉`);
  }

  let msg = `╔═══════════════════════════╗\n`;
  msg += `║  🏆 *RANKING HUTANG*  🏆  ║\n`;
  msg += `╚═══════════════════════════╝\n\n`;

  const medals = ['🥇', '🥈', '🥉'];

  for (let i = 0; i < ranking.length; i++) {
    const r = ranking[i];
    const name = formatPhone(groupId, r.phone);
    const medal = i < 3 ? medals[i] : `${i + 1}.`;

    msg += `${medal} *${name}*\n`;
    if (r.totalOwes > 0) {
      msg += `   🔴 Hutang: *${formatCurrency(r.totalOwes)}*\n`;
    }
    if (r.totalOwed > 0) {
      msg += `   🟢 Piutang: *${formatCurrency(r.totalOwed)}*\n`;
    }
    msg += `\n`;
  }

  msg += `💡 Ketik \`!saya\` untuk detail hutang pribadi`;

  await sendMessage(sock, groupId, msg);
}

// ==================== CATAT HUTANG HANDLERS ====================

// !catathutang 25k @rafli beli siomay
// = Rafli hutang ke sender sebesar 25k untuk "beli siomay"
async function handleRecordDebt(sock, msg, groupId, senderPhone, args) {
  if (args.length < 2) {
    return await sendMessage(sock, groupId,
      `❌ Format: \`!catathutang [jumlah] @orang [keterangan]\`\n\nContoh: \`!catathutang 25k @Rafli beli siomay\``
    );
  }

  const amount = parseAmount(args[0]);
  if (isNaN(amount) || amount <= 0) {
    return await sendMessage(sock, groupId, `❌ Jumlah tidak valid: ${args[0]}`);
  }

  // Resolve target persons
  const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  let targetPhones = new Set();

  if (mentionedJids.length > 0) {
    for (const jid of mentionedJids) {
      targetPhones.add(jid);
    }
  }

  let descParts = [];
  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith('@')) {
      const alias = args[i].replace('@', '');
      const jid = db.resolveAlias(groupId, alias);
      if (jid) targetPhones.add(jid);
    } else {
      descParts.push(args[i]);
    }
  }

  const targets = Array.from(targetPhones);

  if (targets.length === 0) {
    return await sendMessage(sock, groupId, `❌ Tag orang yang punya hutang! Contoh: \`!catathutang 25k @Rafli @Adi beli siomay\``);
  }

  const description = descParts.join(' ') || 'Hutang';

  // Check duplicate (based on first target)
  const duplicate = db.checkDuplicateTransaction(groupId, description, senderPhone, targets[0]);
  if (duplicate) {
    return await sendMessage(sock, groupId,
      `⚠️ *Hutang sudah pernah dicatat!*\n\nTransaksi "${description}" dengan orang ini sudah ada (ID #${duplicate.id}).\nGunakan deskripsi berbeda atau hapus yang lama: \`!hapus ${duplicate.id}\``
    );
  }

  // Register targets if needed
  for (const t of targets) {
    db.ensureMemberExists(groupId, t, t.split('@')[0]);
  }

  // Record: sender paid, targets owe (each owes 'amount')
  const participantsParams = targets.map(t => ({ phone: t, amount: amount }));
  const totalAmount = amount * targets.length;

  const txId = db.addExpense(groupId, senderPhone, description, totalAmount, participantsParams);

  const senderName = formatPhone(groupId, senderPhone);
  const targetNames = targets.map(t => formatPhone(groupId, t)).join(', ');
  const now = new Date();
  const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
  const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';

  let confirmMsg = `✅ *Hutang Tercatat! (ID #${txId})*\n\n`;
  confirmMsg += `👤 *${targetNames}* hutang ke *${senderName}*\n`;
  if (targets.length > 1) {
    confirmMsg += `💰 Jumlah: *${formatCurrency(amount)}* (masing-masing)\n`;
  } else {
    confirmMsg += `💰 Jumlah: *${formatCurrency(amount)}*\n`;
  }
  confirmMsg += `📝 Keterangan: *${description}*\n`;
  confirmMsg += `📅 Tanggal: ${dateStr}\n`;
  confirmMsg += `🕐 Waktu: ${timeStr}\n`;
  confirmMsg += `\n💡 Ketik \`!cek\` untuk lihat semua hutang`;

  await sendMessage(sock, groupId, confirmMsg);
}

// !hutangsaya 25k @rafli beli minum
// = Sender hutang ke Rafli sebesar 25k untuk "beli minum"
async function handleRecordMyDebt(sock, msg, groupId, senderPhone, args) {
  if (args.length < 2) {
    return await sendMessage(sock, groupId,
      `❌ Format: \`!hutangsaya [jumlah] @orang [keterangan]\`\n\nContoh: \`!hutangsaya 25k @Rafli beli minum\`\n(Artinya: Kamu hutang 25k ke Rafli)`
    );
  }

  const amount = parseAmount(args[0]);
  if (isNaN(amount) || amount <= 0) {
    return await sendMessage(sock, groupId, `❌ Jumlah tidak valid: ${args[0]}`);
  }

  // Resolve target persons
  const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  let creditorPhones = new Set();

  if (mentionedJids.length > 0) {
    for (const jid of mentionedJids) {
      creditorPhones.add(jid);
    }
  }

  let descParts = [];
  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith('@')) {
      const alias = args[i].replace('@', '');
      const jid = db.resolveAlias(groupId, alias);
      if (jid) creditorPhones.add(jid);
    } else {
      descParts.push(args[i]);
    }
  }

  const creditors = Array.from(creditorPhones);

  if (creditors.length === 0) {
    return await sendMessage(sock, groupId, `❌ Tag orang tempat kamu berhutang! Contoh: \`!hutangsaya 25k @Rafli beli minum\``);
  }

  const description = descParts.join(' ') || 'Hutang';

  // Check duplicate
  const duplicate = db.checkDuplicateTransaction(groupId, description, creditors[0], senderPhone);
  if (duplicate) {
    return await sendMessage(sock, groupId,
      `⚠️ *Hutang sudah pernah dicatat!*\n\nTransaksi "${description}" dengan orang ini sudah ada (ID #${duplicate.id}).\nGunakan deskripsi berbeda atau hapus yang lama: \`!hapus ${duplicate.id}\``
    );
  }

  // Register creditors if needed
  for (const c of creditors) {
    db.ensureMemberExists(groupId, c, c.split('@')[0]);
  }

  // Record: you owe EACH creditor the amount specified
  // (We handle this by creating multiple distinct transactions since there are multiple payers/creditors)
  let confirmMsg = '';
  const now = new Date();
  const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
  const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';

  for (let i = 0; i < creditors.length; i++) {
    const creditor = creditors[i];
    const txId = db.addExpense(groupId, creditor, description, amount, [
      { phone: senderPhone, amount: amount }
    ]);

    const senderName = formatPhone(groupId, senderPhone);
    const creditorName = formatPhone(groupId, creditor);

    if (i === 0) {
      confirmMsg += `✅ *Hutang Tercatat!*\n\n`;
    }
    confirmMsg += `👤 *${senderName}* hutang ke *${creditorName}*\n`;
    confirmMsg += `💰 Jumlah: *${formatCurrency(amount)}*\n`;
    confirmMsg += `📝 ID: #${txId} | Keterangan: *${description}*\n\n`;
  }

  confirmMsg += `📅 Tanggal: ${dateStr}\n`;
  confirmMsg += `🕐 Waktu: ${timeStr}\n`;
  confirmMsg += `\n💡 Ketik \`!saya\` untuk lihat hutang kamu`;

  await sendMessage(sock, groupId, confirmMsg);
}

// Helper to send message
async function sendMessage(sock, jid, text) {
  await sock.sendMessage(jid, { text });
}

async function handleNikahan(sock, groupId) {
  const targetDate = new Date('2026-07-04T11:00:00+08:00'); // 4 Juli 2026 11:00 WITA
  const now = new Date();
  
  const diffMs = targetDate - now;

  if (diffMs <= 0) {
    return await sendMessage(sock, groupId, `💍 *Hari H Telah Tiba!* Selamat menempuh hidup baru untuk *Miftaahul Chaer* 🎉`);
  }

  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));

  let msg = `💍 *COUNTDOWN NIKAHAN SAPPO* 💍\n\n`;
  msg += `*Miftaahul Chaer* akan menikah pada:\n`;
  msg += `📅 *04 Juli 2026, 11:00 WITA*\n\n`;
  msg += `⏳ *Sisa Waktu:*\n`;
  msg += `• *${days} Hari ${hours} Jam* lagi\n`;
  msg += `• atau sekitar *${totalHours} Jam* lagi\n\n`;
  msg += `Semoga lancar sampai hari H! 🤲`;

  await sendMessage(sock, groupId, msg);
}

// ==================== IMAGE STICKER HANDLER ====================

async function handleSticker(sock, msg, groupId) {
  try {
    const isImage = msg.message?.imageMessage;
    const isQuotedImage = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage;

    if (!isImage && !isQuotedImage) {
      return await sendMessage(sock, groupId, `❌ Kirim gambar dengan caption \`!sticker\` atau reply gambar dengan \`!sticker\``);
    }

    let messageToDownload = isQuotedImage ? {
      key: {
        remoteJid: msg.key.remoteJid,
        id: msg.message.extendedTextMessage.contextInfo.stanzaId,
        participant: msg.message.extendedTextMessage.contextInfo.participant
      },
      message: msg.message.extendedTextMessage.contextInfo.quotedMessage
    } : msg;

    const buffer = await downloadMediaMessage(
      messageToDownload,
      'buffer',
      {},
      { 
        logger: console,
        reuploadRequest: sock.updateMediaMessage
      }
    );

    const sticker = new Sticker(buffer, {
      pack: 'Bot Sticker', // pack name
      author: 'WhatsApp Bot', // author name
      type: StickerTypes.FULL, // FULL fits the image, CROPPED crops the image
      quality: 50 // moderate quality
    });

    const webpBuffer = await sticker.toBuffer();

    await sock.sendMessage(groupId, { sticker: webpBuffer });

  } catch (error) {
    console.error('Sticker Error:', error);
    await sendMessage(sock, groupId, `❌ Gagal membuat sticker: ${error.message}`);
  }
}

module.exports = { handleCommand };
