// Stockage JSON simple (aucune dépendance native), une entrée par serveur.
const fs = require('fs');
const path = require('path');
const defaults = require('../config/defaults');

const DIR = path.join(__dirname, '..', '..', 'data');
const FILE = path.join(DIR, 'guilds.json');

let data = {};
try {
  data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch {
  data = {};
}

const merged = new Set();
let timer = null;

const clone = (o) => JSON.parse(JSON.stringify(o));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Fusionne la config sauvegardée avec les valeurs par défaut (nouvelles options ajoutées automatiquement)
function merge(base, extra) {
  const out = clone(base);
  if (!isObj(extra)) return out;
  for (const [k, v] of Object.entries(extra)) {
    out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v;
  }
  return out;
}

function get(guildId) {
  if (!merged.has(guildId)) {
    data[guildId] = merge(defaults, data[guildId]);
    merged.add(guildId);
  }
  return data[guildId];
}

function flush() {
  clearTimeout(timer);
  timer = null;
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, FILE);
}

function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
}

// Remet la config par défaut en gardant whitelist, logs et état courant
function reset(guildId) {
  const old = get(guildId);
  data[guildId] = { ...clone(defaults), whitelist: old.whitelist, logChannelId: old.logChannelId, state: old.state };
  save();
  return data[guildId];
}

module.exports = { get, save, flush, reset };
