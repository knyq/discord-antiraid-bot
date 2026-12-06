const { EmbedBuilder } = require('discord.js');
const { PREFIX: P } = require('../utils/args');

const RECOMMENDED = ['ViewAuditLog', 'BanMembers', 'KickMembers', 'ModerateMembers', 'ManageRoles', 'ManageChannels', 'ManageWebhooks', 'ManageGuild', 'ManageMessages'];

// +antiraid : état des protections + diagnostic des permissions
async function execute(message, args, conf) {
  const guild = message.guild;
  const me = guild.members.me;
  const raid = conf.state.raid;
  const rolesAbove = guild.roles.cache.filter((r) => r.position > me.roles.highest.position);
  const missing = RECOMMENDED.filter((p) => !me.permissions.has(p));

  const diag = [];
  diag.push(me.permissions.has('Administrator') ? '🟢 Permission Administrateur' : `🟠 Pas Administrateur — manquant : ${missing.join(', ') || 'rien'}`);
  diag.push(
    rolesAbove.size
      ? `🔴 ${rolesAbove.size} rôle(s) au-dessus du mien (${rolesAbove.map((r) => r.name).slice(0, 5).join(', ')}) : je ne pourrai pas sanctionner leurs membres. Place mon rôle **tout en haut**.`
      : '🟢 Mon rôle est tout en haut',
  );
  diag.push(conf.logChannelId ? '🟢 Salon de logs configuré' : `🟠 Aucun salon de logs (\`${P}config logs #salon\`)`);
  const botsNotWl = guild.members.cache.filter((m) => m.user.bot && m.id !== me.id && !conf.whitelist.includes(m.id));
  if (botsNotWl.size) diag.push(`🟠 ${botsNotWl.size} bot(s) non whitelisté(s) : ${botsNotWl.map((b) => b.user.username).slice(0, 8).join(', ')}`);

  const on = (b) => (b ? '🟢' : '🔴');
  const embed = new EmbedBuilder()
    .setTitle(`🛡️ Anti-raid — ${guild.name}`)
    .setColor(raid.active ? 0xe74c3c : 0x2ecc71)
    .addFields(
      {
        name: 'État',
        value: [
          raid.active
            ? `🚨 **MODE RAID ACTIF** depuis <t:${Math.floor(raid.since / 1000)}:R> — ${raid.reason}${raid.until ? `\nFin <t:${Math.floor(raid.until / 1000)}:R>` : ''}`
            : '✅ Aucun raid en cours',
          conf.state.lockdown.active ? `🔒 Lockdown actif (${Object.keys(conf.state.lockdown.channels).length} salons)` : '🔓 Pas de lockdown',
        ].join('\n'),
      },
      {
        name: 'Protections',
        value: `${on(conf.antiNuke.enabled)} Anti-nuke  ${on(conf.antiJoin.enabled)} Anti-join  ${on(conf.antiSpam.enabled)} Anti-spam  ${on(conf.verification.enabled)} Vérification`,
      },
      { name: 'Diagnostic', value: diag.join('\n').slice(0, 1024) },
    )
    .setFooter({ text: `Whitelist : ${conf.whitelist.length} • ${P}config voir pour le détail • ${P}aide pour les commandes` });

  return message.reply({ embeds: [embed] });
}

module.exports = { name: 'antiraid', aliases: ['statut', 'status'], execute };
