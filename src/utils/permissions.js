const { PermissionsBitField } = require('discord.js');
const db = require('./db');

const OWNER_IDS = (process.env.OWNER_IDS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// Permissions considérées comme dangereuses (utilisées pour nuker un serveur)
const DANGEROUS = [
  'Administrator',
  'ManageGuild',
  'ManageRoles',
  'ManageChannels',
  'ManageWebhooks',
  'BanMembers',
  'KickMembers',
  'ModerateMembers',
  'MentionEveryone',
];

function dangerousPerms(bits) {
  const perms = new PermissionsBitField(BigInt(bits ?? 0));
  return DANGEROUS.filter((p) => perms.has(p, false));
}

// Propriétaire du serveur, propriétaires du bot, le bot lui-même, ou whitelist
function isTrusted(guild, userId, conf = db.get(guild.id)) {
  return (
    userId === guild.ownerId ||
    userId === guild.client.user.id ||
    OWNER_IDS.includes(userId) ||
    conf.whitelist.includes(userId)
  );
}

function isOwner(guild, userId) {
  return userId === guild.ownerId || OWNER_IDS.includes(userId);
}

module.exports = { DANGEROUS, dangerousPerms, isTrusted, isOwner, OWNER_IDS };
