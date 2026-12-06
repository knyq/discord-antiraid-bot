const db = require('../utils/db');
const { unlock } = require('../modules/raid');

async function execute(message, args, conf) {
  if (!conf.state.lockdown.active) return message.reply("ℹ️ Le serveur n'est pas verrouillé.");
  const msg = await message.reply('⏳ Déverrouillage en cours...');
  const n = await unlock(message.guild, `Unlock par ${message.author.tag}`);
  conf.state.raid.lockedByRaid = false;
  db.save();
  return msg.edit(`🔓 **${n}** salon(s) restauré(s).`);
}

module.exports = { name: 'unlock', aliases: ['deverrouiller'], execute };
