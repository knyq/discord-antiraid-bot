// Gestionnaire des commandes préfixe (+config, +panic...)
const fs = require('fs');
const path = require('path');
const db = require('../utils/db');
const { PREFIX } = require('../utils/args');
const { isTrusted } = require('../utils/permissions');

const commands = new Map();
const dir = path.join(__dirname, '..', 'commands');
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
  const cmd = require(path.join(dir, file));
  for (const name of [cmd.name, ...(cmd.aliases ?? [])]) commands.set(name, cmd);
}

async function onMessage(message) {
  if (!message.inGuild() || message.author.bot || !message.content.startsWith(PREFIX)) return;

  const [rawName, ...args] = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const cmd = commands.get(rawName?.toLowerCase());
  if (!cmd) return;

  const conf = db.get(message.guild.id);
  // Seuls le propriétaire et les membres whitelistés peuvent piloter le bot,
  // pour qu'un admin compromis ne puisse pas désactiver les protections.
  if (!isTrusted(message.guild, message.author.id, conf)) {
    const r = await message.reply('❌ Seuls le propriétaire du serveur et les membres whitelistés peuvent utiliser cette commande.').catch(() => null);
    if (r) setTimeout(() => r.delete().catch(() => {}), 5000);
    return;
  }

  try {
    await cmd.execute(message, args, conf);
  } catch (err) {
    console.error(`[${PREFIX}${cmd.name}]`, err);
    await message.reply('❌ Une erreur est survenue.').catch(() => {});
  }
}

module.exports = { onMessage, commands };
