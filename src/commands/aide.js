const { EmbedBuilder } = require('discord.js');
const { PREFIX: P } = require('../utils/args');

async function execute(message) {
  const embed = new EmbedBuilder()
    .setTitle('🛡️ Commandes anti-raid')
    .setColor(0x3498db)
    .setDescription(
      [
        `\`${P}antiraid\` — état des protections + diagnostic`,
        `\`${P}config\` — voir/modifier la configuration (\`${P}config aide\` pour le détail)`,
        `\`${P}whitelist ajouter|retirer|liste @membre\` — membres/bots de confiance (propriétaire)`,
        `\`${P}raidmode on [minutes] [raison]\` / \`${P}raidmode off\` — bloquer les arrivées`,
        `\`${P}lockdown [raison]\` / \`${P}unlock\` — verrouiller les salons`,
        `\`${P}panic\` — tout verrouiller d'un coup`,
        `\`${P}purgejoins <minutes> <kick|ban> [test]\` — nettoyer après un raid`,
        `\`${P}verification setup #salon @rôle\` / \`${P}verification off\` — captcha d'arrivée`,
      ].join('\n'),
    )
    .setFooter({ text: 'Réservé au propriétaire et aux membres whitelistés' });
  return message.reply({ embeds: [embed] });
}

module.exports = { name: 'aide', aliases: ['help'], execute };
