// Lecture des arguments des commandes préfixe (+commande arg1 arg2...)
const PREFIX = process.env.PREFIX || '+';

const MENTION_RE = /^(?:<(?:@[!&]?|#)(\d{17,20})>|(\d{17,20}))$/;

function id(arg) {
  const m = arg?.match(MENTION_RE);
  return m ? m[1] ?? m[2] : null;
}

const channel = (guild, arg) => (id(arg) ? guild.channels.cache.get(id(arg)) ?? null : null);
const role = (guild, arg) => (id(arg) ? guild.roles.cache.get(id(arg)) ?? null : null);
const user = async (client, arg) => (id(arg) ? client.users.fetch(id(arg)).catch(() => null) : null);

function bool(arg) {
  const a = arg?.toLowerCase();
  if (['on', 'oui', 'true', '1', 'activer', 'actif'].includes(a)) return true;
  if (['off', 'non', 'false', '0', 'desactiver', 'désactiver', 'inactif'].includes(a)) return false;
  return null;
}

function int(arg, min, max) {
  if (!/^\d+$/.test(arg ?? '')) return null;
  const n = Number(arg);
  return n >= min && n <= max ? n : null;
}

module.exports = { PREFIX, id, channel, role, user, bool, int };
