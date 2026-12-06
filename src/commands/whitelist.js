const db = require('../utils/db');
const parse = require('../utils/args');
const { isOwner } = require('../utils/permissions');
const { log } = require('../utils/logger');

const P = parse.PREFIX;

async function execute(message, args, conf) {
  const guild = message.guild;
  const sub = (args[0] ?? 'liste').toLowerCase();
  const reply = (content) => message.reply(content);

  if (['liste', 'list'].includes(sub)) {
    const lines = conf.whitelist.map((id) => `• <@${id}> (\`${id}\`)`).join('\n');
    return reply(`👑 Propriétaire : <@${guild.ownerId}>\n**Whitelist (${conf.whitelist.length}) :**\n${lines || 'vide'}`);
  }

  const adding = ['ajouter', 'add'].includes(sub);
  const removing = ['retirer', 'remove', 'del'].includes(sub);
  if (!adding && !removing) {
    return reply(`❌ Utilisation : \`${P}whitelist ajouter @membre\`, \`${P}whitelist retirer @membre\` ou \`${P}whitelist liste\``);
  }

  // Modifier la whitelist est réservé au propriétaire (sinon un admin compromis pourrait se whitelister)
  if (!isOwner(guild, message.author.id)) return reply('❌ Seul le propriétaire du serveur peut modifier la whitelist.');

  const user = await parse.user(message.client, args[1]);
  if (!user) return reply(`❌ Mentionne un membre ou donne son ID : \`${P}whitelist ${sub} @membre\``);

  if (adding) {
    if (conf.whitelist.includes(user.id)) return reply(`ℹ️ ${user} est déjà whitelisté.`);
    conf.whitelist.push(user.id);
    db.save();
    await log(guild, { title: '➕ Whitelist', description: `${user} ajouté par ${message.author}`, level: 'info' });
    return reply(`✅ ${user} est maintenant de confiance.`);
  }

  const i = conf.whitelist.indexOf(user.id);
  if (i === -1) return reply(`ℹ️ ${user} n'est pas whitelisté.`);
  conf.whitelist.splice(i, 1);
  db.save();
  await log(guild, { title: '➖ Whitelist', description: `${user} retiré par ${message.author}`, level: 'info' });
  return reply(`✅ ${user} retiré de la whitelist.`);
}

module.exports = { name: 'whitelist', aliases: ['wl'], execute };
