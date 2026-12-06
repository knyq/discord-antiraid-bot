const parse = require('../utils/args');
const { enableRaidMode, disableRaidMode } = require('../modules/raid');

const P = parse.PREFIX;

async function execute(message, args, conf) {
  const state = parse.bool(args[0]);

  if (state === true) {
    // +raidmode on [minutes] [raison...]
    const durationMin = parse.int(args[1], 1, 1440);
    const reason = args.slice(durationMin ? 2 : 1).join(' ') || 'Activation manuelle';
    await enableRaidMode(message.guild, { reason, manual: true, durationMin, by: message.author.id });
    return message.reply(
      `🚨 Mode raid **activé** ${durationMin ? `pour ${durationMin} min` : `jusqu'à \`${P}raidmode off\``}. Les nouveaux arrivants seront sanctionnés (${conf.raidMode.action}).`,
    );
  }

  if (state === false) {
    const ok = await disableRaidMode(message.guild, message.author.id);
    return message.reply(ok ? '✅ Mode raid désactivé.' : "ℹ️ Le mode raid n'était pas actif.");
  }

  return message.reply(
    `${conf.state.raid.active ? '🚨 Mode raid **actif**.' : '✅ Mode raid inactif.'}\nUtilisation : \`${P}raidmode on [minutes] [raison]\` ou \`${P}raidmode off\``,
  );
}

module.exports = { name: 'raidmode', aliases: ['raid'], execute };
