/**
 * Database module for WhatsApp Debt Tracker Bot
 * Uses SQLite for persistent storage of transactions and members
 */

const Database = require('better-sqlite3');
const { DB_PATH, ensureDataDir } = require('./paths');

let db;

/**
 * Initialize the database and create tables if they don't exist
 */
function initDB() {
  ensureDataDir();

  db = new Database(DB_PATH);
  console.log('💾 Database: ' + DB_PATH);

  // Enable WAL mode for better performance
  db.pragma('journal_mode = WAL');

  db.exec(`
    -- Members table: stores group members with their phone numbers and aliases
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      phone TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(group_id, phone)
    );

    -- Transactions table: stores each expense/payment
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      payer_phone TEXT NOT NULL,
      description TEXT,
      total_amount REAL NOT NULL,
      type TEXT NOT NULL DEFAULT 'expense',  -- 'expense' or 'payment'
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Transaction participants: who was included in each transaction
    CREATE TABLE IF NOT EXISTS transaction_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL,
      participant_phone TEXT NOT NULL,
      amount REAL NOT NULL,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
    );

    -- Settlements: records when someone pays back their debt
    CREATE TABLE IF NOT EXISTS settlements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      from_phone TEXT NOT NULL,
      to_phone TEXT NOT NULL,
      amount REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Aliases table: allows users to use short names
    CREATE TABLE IF NOT EXISTS aliases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      alias TEXT NOT NULL,
      phone TEXT NOT NULL,
      UNIQUE(group_id, alias)
    );
  `);

  return db;
}

/**
 * Register or update a member in a group (explicitly sets the name)
 */
function registerMember(groupId, phone, name) {
  const stmt = db.prepare(`
    INSERT INTO members (group_id, phone, name)
    VALUES (?, ?, ?)
    ON CONFLICT(group_id, phone) DO UPDATE SET name = excluded.name
  `);
  return stmt.run(groupId, phone, name);
}

/**
 * Ensures a member exists without overwriting their existing registered name
 */
function ensureMemberExists(groupId, phone, defaultName) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO members (group_id, phone, name)
    VALUES (?, ?, ?)
  `);
  return stmt.run(groupId, phone, defaultName);
}

/**
 * Set an alias for a member
 */
function setAlias(groupId, alias, phone) {
  const stmt = db.prepare(`
    INSERT INTO aliases (group_id, alias, phone)
    VALUES (?, ?, ?)
    ON CONFLICT(group_id, alias) DO UPDATE SET phone = excluded.phone
  `);
  return stmt.run(groupId, alias.toLowerCase(), phone);
}

/**
 * Resolve an alias or phone mention to a phone number
 */
function resolveAlias(groupId, aliasOrPhone) {
  // If it's already a phone number format
  if (aliasOrPhone.includes('@')) {
    return aliasOrPhone;
  }

  const stmt = db.prepare(`
    SELECT phone FROM aliases WHERE group_id = ? AND alias = ?
  `);
  const result = stmt.get(groupId, aliasOrPhone.toLowerCase());
  return result ? result.phone : null;
}

/**
 * Get member name by phone
 */
function getMemberName(groupId, phone) {
  const stmt = db.prepare(`
    SELECT name FROM members WHERE group_id = ? AND phone = ?
  `);
  const result = stmt.get(groupId, phone);
  return result ? result.name : phone.split('@')[0];
}

/**
 * Get all members in a group
 */
function getGroupMembers(groupId) {
  const stmt = db.prepare(`
    SELECT * FROM members WHERE group_id = ?
  `);
  return stmt.all(groupId);
}

/**
 * Record an expense transaction
 * @param {string} groupId - Group JID
 * @param {string} payerPhone - Phone of who paid
 * @param {string} description - What was bought
 * @param {number} totalAmount - Total amount paid
 * @param {Array<{phone: string, amount: number}>} participants - Who owes and how much each
 * @returns {number} Transaction ID
 */
function addExpense(groupId, payerPhone, description, totalAmount, participants) {
  const insertTx = db.prepare(`
    INSERT INTO transactions (group_id, payer_phone, description, total_amount, type)
    VALUES (?, ?, ?, ?, 'expense')
  `);

  const insertParticipant = db.prepare(`
    INSERT INTO transaction_participants (transaction_id, participant_phone, amount)
    VALUES (?, ?, ?)
  `);

  const transaction = db.transaction(() => {
    const result = insertTx.run(groupId, payerPhone, description, totalAmount);
    const txId = result.lastInsertRowid;

    for (const p of participants) {
      insertParticipant.run(txId, p.phone, p.amount);
    }

    return txId;
  });

  return transaction();
}

/**
 * Record a settlement (someone paying back debt)
 */
function addSettlement(groupId, fromPhone, toPhone, amount) {
  const stmt = db.prepare(`
    INSERT INTO settlements (group_id, from_phone, to_phone, amount)
    VALUES (?, ?, ?, ?)
  `);
  return stmt.run(groupId, fromPhone, toPhone, amount);
}

/**
 * Calculate net debts for a group
 * Returns a map of phone -> net balance (positive = others owe them, negative = they owe others)
 */
function calculateNetBalances(groupId) {
  const balances = {};

  // Process expenses: payer gets +, participants get -
  const expenses = db.prepare(`
    SELECT t.payer_phone, tp.participant_phone, tp.amount
    FROM transactions t
    JOIN transaction_participants tp ON t.id = tp.transaction_id
    WHERE t.group_id = ? AND t.type = 'expense'
  `).all(groupId);

  for (const exp of expenses) {
    // The payer is owed money by each participant
    if (!balances[exp.payer_phone]) balances[exp.payer_phone] = {};
    if (!balances[exp.participant_phone]) balances[exp.participant_phone] = {};

    // participant owes payer
    if (exp.payer_phone !== exp.participant_phone) {
      balances[exp.participant_phone][exp.payer_phone] =
        (balances[exp.participant_phone][exp.payer_phone] || 0) + exp.amount;
      balances[exp.payer_phone][exp.participant_phone] =
        (balances[exp.payer_phone][exp.participant_phone] || 0) - exp.amount;
    }
  }

  // Process settlements: reduce debts
  const settlements = db.prepare(`
    SELECT from_phone, to_phone, amount FROM settlements WHERE group_id = ?
  `).all(groupId);

  for (const s of settlements) {
    if (!balances[s.from_phone]) balances[s.from_phone] = {};
    if (!balances[s.to_phone]) balances[s.to_phone] = {};

    // from pays to, so from's debt to "to" decreases
    balances[s.from_phone][s.to_phone] =
      (balances[s.from_phone][s.to_phone] || 0) - s.amount;
    balances[s.to_phone][s.from_phone] =
      (balances[s.to_phone][s.from_phone] || 0) + s.amount;
  }

  return balances;
}

/**
 * Get simplified debts (minimum number of transactions to settle all debts)
 * Uses a greedy algorithm to minimize transfers
 */
function getSimplifiedDebts(groupId) {
  const balances = calculateNetBalances(groupId);

  // Calculate net balance for each person
  const netBalance = {};
  for (const person of Object.keys(balances)) {
    let net = 0;
    for (const other of Object.keys(balances[person])) {
      net += balances[person][other]; // negative means they owe
    }
    netBalance[person] = net;
  }

  // Separate into creditors and debtors
  // In balances: positive = person owes, negative = person is owed
  // So: net > 0 means person OWES money (debtor)
  //     net < 0 means person IS OWED money (creditor)
  const creditors = []; // people who are owed money (net < 0)
  const debtors = [];   // people who owe money (net > 0)

  for (const [person, balance] of Object.entries(netBalance)) {
    if (balance > 0.01) {
      debtors.push({ phone: person, amount: balance });
    } else if (balance < -0.01) {
      creditors.push({ phone: person, amount: Math.abs(balance) });
    }
  }

  // Sort by amount descending for greedy matching
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  // Greedy matching
  const transfers = [];
  let i = 0, j = 0;

  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);

    if (amount > 0.01) {
      transfers.push({
        from: debtors[i].phone,
        to: creditors[j].phone,
        amount: Math.round(amount * 100) / 100
      });
    }

    debtors[i].amount -= amount;
    creditors[j].amount -= amount;

    if (debtors[i].amount < 0.01) i++;
    if (creditors[j].amount < 0.01) j++;
  }

  return transfers;
}

/**
 * Get personal debts for a specific person
 */
function getPersonalDebts(groupId, phone) {
  const balances = calculateNetBalances(groupId);
  const personBalances = balances[phone] || {};

  const owes = [];    // people this person owes money to
  const owed = [];    // people who owe this person money

  for (const [other, amount] of Object.entries(personBalances)) {
    if (amount > 0.01) {
      owes.push({ phone: other, amount: Math.round(amount * 100) / 100 });
    } else if (amount < -0.01) {
      owed.push({ phone: other, amount: Math.round(Math.abs(amount) * 100) / 100 });
    }
  }

  return { owes, owed };
}

/**
 * Get transaction history for a group
 */
function getTransactionHistory(groupId, limit = 10) {
  const stmt = db.prepare(`
    SELECT t.*, GROUP_CONCAT(tp.participant_phone || ':' || tp.amount) as participants
    FROM transactions t
    LEFT JOIN transaction_participants tp ON t.id = tp.transaction_id
    WHERE t.group_id = ?
    GROUP BY t.id
    ORDER BY t.created_at DESC
    LIMIT ?
  `);
  return stmt.all(groupId, limit);
}

/**
 * Get settlement history for a group
 */
function getSettlementHistory(groupId, limit = 10) {
  const stmt = db.prepare(`
    SELECT * FROM settlements
    WHERE group_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `);
  return stmt.all(groupId, limit);
}

/**
 * Delete a specific transaction by ID
 */
function deleteTransaction(groupId, txId) {
  const tx = db.prepare(`SELECT * FROM transactions WHERE id = ? AND group_id = ?`).get(txId, groupId);
  if (!tx) return null;

  db.prepare(`DELETE FROM transaction_participants WHERE transaction_id = ?`).run(txId);
  db.prepare(`DELETE FROM transactions WHERE id = ?`).run(txId);
  return tx;
}

/**
 * Reset all data for a group
 */
function resetGroup(groupId) {
  const transaction = db.transaction(() => {
    const txIds = db.prepare(`SELECT id FROM transactions WHERE group_id = ?`).all(groupId);
    for (const tx of txIds) {
      db.prepare(`DELETE FROM transaction_participants WHERE transaction_id = ?`).run(tx.id);
    }
    db.prepare(`DELETE FROM transactions WHERE group_id = ?`).run(groupId);
    db.prepare(`DELETE FROM settlements WHERE group_id = ?`).run(groupId);
  });
  transaction();
}

/**
 * Get all aliases for a group
 */
function getAliases(groupId) {
  return db.prepare('SELECT * FROM aliases WHERE group_id = ?').all(groupId);
}

/**
 * Check if a transaction with the same description already exists
 */
function checkDuplicateTransaction(groupId, description, payerPhone, participantPhone) {
  const stmt = db.prepare(`
    SELECT t.id FROM transactions t
    JOIN transaction_participants tp ON t.id = tp.transaction_id
    WHERE t.group_id = ? AND t.description = ? AND t.payer_phone = ? AND tp.participant_phone = ?
    LIMIT 1
  `);
  return stmt.get(groupId, description, payerPhone, participantPhone) || null;
}

/**
 * Get debt ranking - who has the most total debt
 */
function getDebtRanking(groupId) {
  const balances = calculateNetBalances(groupId);
  const ranking = [];

  for (const person of Object.keys(balances)) {
    let totalOwes = 0;    // total this person owes to others
    let totalOwed = 0;    // total others owe this person

    for (const [other, amount] of Object.entries(balances[person])) {
      if (amount > 0.01) {
        totalOwes += amount;
      } else if (amount < -0.01) {
        totalOwed += Math.abs(amount);
      }
    }

    if (totalOwes > 0 || totalOwed > 0) {
      ranking.push({
        phone: person,
        totalOwes: Math.round(totalOwes * 100) / 100,
        totalOwed: Math.round(totalOwed * 100) / 100,
      });
    }
  }

  // Sort by total debt (owes) descending
  ranking.sort((a, b) => b.totalOwes - a.totalOwes);
  return ranking;
}

/**
 * Get all groups that have data
 */
function getAllGroups() {
  const stmt = db.prepare(`
    SELECT DISTINCT group_id, 
      (SELECT COUNT(*) FROM members WHERE members.group_id = t.group_id) as member_count,
      (SELECT COUNT(*) FROM transactions WHERE transactions.group_id = t.group_id) as transaction_count
    FROM (
      SELECT group_id FROM members
      UNION
      SELECT group_id FROM transactions
    ) t
  `);
  return stmt.all();
}

/**
 * Close the database cleanly (checkpoints the WAL file so no data is lost
 * when the container is stopped/redeployed)
 */
function closeDB() {
  if (!db) return;
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.close();
  } catch (e) {
    console.error('DB close error:', e.message);
  }
  db = null;
}

module.exports = {
  initDB,
  closeDB,
  registerMember,
  setAlias,
  resolveAlias,
  getMemberName,
  getGroupMembers,
  addExpense,
  addSettlement,
  calculateNetBalances,
  getSimplifiedDebts,
  getPersonalDebts,
  getTransactionHistory,
  getSettlementHistory,
  deleteTransaction,
  resetGroup,
  getAliases,
  checkDuplicateTransaction,
  getDebtRanking,
  ensureMemberExists,
  getAllGroups,
};
