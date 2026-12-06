const { PREFIX: P } = require('../utils/args');
const { lockdown } = require('../modules/raid');

async function execute(message, args, conf) {
  if (conf.state.lockdown.active) return message.reply(`ℹ️ Le serveur est déjà verrouillé. \`${P}unlock\` pour le déverrouiller.`);
  const reason = args.join(' ') || `Lockdown par ${message.author.tag}`;
  const msg = await message.reply('⏳ Verrouillage en cours...');
  const n = await lockdown(message.guild, reason);
  return msg.edit(`🔒 **${n}** salon(s) verrouillé(s). Utilise \`${P}unlock\` pour restaurer.`);
}

module.exports = { name: 'lockdown', aliases: ['lock'], execute };
