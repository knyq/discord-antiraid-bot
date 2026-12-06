const parse = require('../utils/args');
const { punish } = require('../utils/punish');
const { isTrusted } = require('../utils/permissions');
const { log } = require('../utils/logger');

const P = parse.PREFIX;

// +purgejoins <minutes> <kick|ban> [test]
async function execute(message, args, conf) {
  const minutes = parse.int(args[0], 1, 1440);
  const action = args[1]?.toLowerCase();
  const dryRun = ['test', 'simulation'].includes(args[2]?.toLowerCase());
  if (minutes === null || !['kick', 'ban'].includes(action)) {
    return message.reply(`❌ Utilisation : \`${P}purgejoins <minutes 1-1440> <kick|ban> [test]\`\nAjoute \`test\` pour juste compter sans sanctionner.`);
  }

  const guild = message.guild;
  const msg = await message.reply('⏳ Recherche des membres...');
  const members = await guild.members.fetch();
  const since = Date.now() - minutes * 60 * 1000;
  const targets = members.filter((m) => !m.user.bot && m.joinedTimestamp >= since && !isTrusted(guild, m.id, conf));

  if (dryRun || !targets.size) {
    return msg.edit(`🔎 **${targets.size}** membre(s) arrivé(s) ces ${minutes} dernières minutes${dryRun ? ' (test, aucune sanction)' : ''}.`);
  }

  await msg.edit(`⏳ ${action} de **${targets.size}** membre(s) en cours...`);
  let ok = 0;
  for (const m of targets.values()) {
    if (await punish(guild, m.id, action, `Purge des arrivées (${minutes} min) par ${message.author.tag}`)) ok++;
  }
  await log(guild, {
    title: '🧹 Purge des arrivées',
    level: 'warn',
    description: `${message.author} : ${action} de ${ok}/${targets.size} membre(s) arrivés depuis ${minutes} min.`,
  });
  return msg.edit(`✅ ${action} effectué sur **${ok}/${targets.size}** membre(s).`);
}

module.exports = { name: 'purgejoins', aliases: ['purge'], execute };
