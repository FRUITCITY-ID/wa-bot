/**
 * Custom Commands Module
 * Allows admin to create, edit, and delete custom bot commands via dashboard
 * Commands are stored in a JSON file for persistence
 */

const fs = require('fs');
const { dataFile, ensureDataDir } = require('./paths');

const COMMANDS_FILE = dataFile('custom-commands.json');

// Load commands from file
function loadCommands() {
  ensureDataDir();
  if (!fs.existsSync(COMMANDS_FILE)) {
    fs.writeFileSync(COMMANDS_FILE, JSON.stringify([], null, 2));
    return [];
  }
  try {
    const data = fs.readFileSync(COMMANDS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

// Save commands to file
function saveCommands(commands) {
  ensureDataDir();
  fs.writeFileSync(COMMANDS_FILE, JSON.stringify(commands, null, 2));
}

// Generate unique ID
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

/**
 * Get all custom commands
 */
function getAll() {
  return loadCommands();
}

/**
 * Get command by ID
 */
function getById(id) {
  const commands = loadCommands();
  return commands.find(c => c.id === id) || null;
}

/**
 * Get command by trigger (for message handling)
 */
function getByTrigger(trigger) {
  const commands = loadCommands();
  return commands.find(c => c.enabled && c.trigger.toLowerCase() === trigger.toLowerCase()) || null;
}

/**
 * Create a new custom command
 * @param {object} data - { trigger, response, description, type, enabled }
 * 
 * Types:
 * - "text" : Simple text response
 * - "template" : Text with variables like {sender}, {group}, {date}
 */
function create(data) {
  if (!data.trigger || !data.response) {
    throw new Error('trigger and response are required');
  }

  // Validate trigger starts with prefix
  if (!data.trigger.startsWith('!')) {
    data.trigger = '!' + data.trigger;
  }

  // Check for duplicate trigger
  const commands = loadCommands();
  const existing = commands.find(c => c.trigger.toLowerCase() === data.trigger.toLowerCase());
  if (existing) {
    throw new Error(`Command "${data.trigger}" already exists`);
  }

  const command = {
    id: generateId(),
    trigger: data.trigger.toLowerCase(),
    response: data.response,
    description: data.description || '',
    type: data.type || 'text',
    enabled: data.enabled !== false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  commands.push(command);
  saveCommands(commands);
  return command;
}

/**
 * Update an existing command
 */
function update(id, data) {
  const commands = loadCommands();
  const index = commands.findIndex(c => c.id === id);
  if (index === -1) return null;

  // If trigger changed, check for duplicates
  if (data.trigger && data.trigger !== commands[index].trigger) {
    if (!data.trigger.startsWith('!')) {
      data.trigger = '!' + data.trigger;
    }
    const duplicate = commands.find(c => c.id !== id && c.trigger.toLowerCase() === data.trigger.toLowerCase());
    if (duplicate) {
      throw new Error(`Command "${data.trigger}" already exists`);
    }
    commands[index].trigger = data.trigger.toLowerCase();
  }

  if (data.response !== undefined) commands[index].response = data.response;
  if (data.description !== undefined) commands[index].description = data.description;
  if (data.type !== undefined) commands[index].type = data.type;
  if (data.enabled !== undefined) commands[index].enabled = data.enabled;
  commands[index].updatedAt = new Date().toISOString();

  saveCommands(commands);
  return commands[index];
}

/**
 * Delete a command
 */
function remove(id) {
  const commands = loadCommands();
  const index = commands.findIndex(c => c.id === id);
  if (index === -1) return false;

  commands.splice(index, 1);
  saveCommands(commands);
  return true;
}

/**
 * Process a custom command message
 * Returns the response text or null if not a custom command
 */
function processCommand(trigger, senderName, groupId) {
  const cmd = getByTrigger(trigger);
  if (!cmd) return null;

  let response = cmd.response;

  // Replace template variables
  if (cmd.type === 'template') {
    const now = new Date();
    response = response
      .replace(/{sender}/g, senderName)
      .replace(/{group}/g, groupId)
      .replace(/{date}/g, now.toLocaleDateString('id-ID'))
      .replace(/{time}/g, now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }))
      .replace(/{day}/g, now.toLocaleDateString('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' }));
  }

  return response;
}

module.exports = {
  getAll,
  getById,
  getByTrigger,
  create,
  update,
  remove,
  processCommand,
};
