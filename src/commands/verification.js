const db = require('../utils/db');
const parse = require('../utils/args');
const { panel } = require('../modules/verification');

const P = parse.PREFIX;

// +verification setup #salon @rôle  |  +verification off
async function execute(message, args, conf) {
  const reply = (content) => message.reply(content);
  const sub = args[0]?.toLowerCase();

  if (parse.bool(sub) === false) {
    conf.verification.enabled = false;
    db.save();
    return reply('✅ Vérification désactivée.');
  }

  if (sub !== 'setup') {
    return reply(`❌ Utilisation : \`${P}verification setup #salon @rôle\` ou \`${P}verification off\``);
  }

  const channel = parse.channel(message.guild, args[1]);
  const role = parse.role(message.guild, args[2]);
  if (!channel?.isTextBased() || !role) return reply(`❌ Utilisation : \`${P}verification setup #salon @rôle\``);
  if (role.managed || role.id === message.guild.id) return reply('❌ Choisis un rôle normal.');
  if (!role.editable) return reply('❌ Ce rôle est au-dessus du mien, je ne pourrai pas le donner. Monte mon rôle dans la liste.');

  try {
    await channel.send(panel());
  } catch {
    return reply(`❌ Je ne peux pas écrire dans ${channel}.`);
  }
  Object.assign(conf.verification, { enabled: true, channelId: channel.id, roleId: role.id });
  db.save();
  return reply(
    `✅ Panneau posté dans ${channel}. Les membres recevront ${role} après le captcha.\n💡 Pense à retirer la permission « Voir les salons » à @everyone et à la donner à ${role}.`,
  );
}

module.exports = { name: 'verification', aliases: ['verif'], execute };
