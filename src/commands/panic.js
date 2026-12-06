const db = require('../utils/db');
const { PREFIX: P } = require('../utils/args');
const { enableRaidMode, lockdown } = require('../modules/raid');

async function execute(message, args, conf) {
  const msg = await message.reply('⏳ Activation du mode panique...');
  const reason = `Mode panique par ${message.author.tag}`;
  await enableRaidMode(message.guild, { reason, manual: true, by: message.author.id });
  const n = conf.state.lockdown.active ? 0 : await lockdown(message.guild, reason);
  conf.state.raid.lockedByRaid = true; // +raidmode off lèvera aussi le lockdown
  db.save();
  return msg.edit(
    `🚨 **MODE PANIQUE ACTIVÉ**\n• Nouveaux arrivants bloqués (${conf.raidMode.action})\n• ${n} salon(s) verrouillé(s)\n• Invitations suspendues\n\nPour tout lever : \`${P}raidmode off\``,
  );
}

module.exports = { name: 'panic', aliases: ['panique'], execute };
