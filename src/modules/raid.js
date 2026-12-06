// Mode raid + verrouillage (lockdown) des salons
const { ChannelType, GuildVerificationLevel, PermissionFlagsBits } = require('discord.js');
const db = require('../utils/db');
const { log, logBatch } = require('../utils/logger');
const { punish } = require('../utils/punish');
const { isTrusted } = require('../utils/permissions');
const { PREFIX } = require('../utils/args');

const MAX_INVITE_PAUSE = 24 * 60 * 60 * 1000; // limite imposée par Discord

// ---------- Invitations ----------
// Endpoint officiel "incident actions" (même bouton que "Suspendre les invitations" dans Discord)
async function setInvitesPaused(guild, paused, durationMs = MAX_INVITE_PAUSE) {
  const until = paused ? new Date(Date.now() + Math.min(durationMs, MAX_INVITE_PAUSE)).toISOString() : null;
  try {
    await guild.client.rest.put(`/guilds/${guild.id}/incident-actions`, {
      body: { invites_disabled_until: until, dms_disabled_until: null },
    });
    return true;
  } catch (err) {
    console.error('[raid] Impossible de modifier les invitations :', err.message);
    return false;
  }
}

// ---------- Lockdown ----------
function lockPermsFor(type) {
  switch (type) {
    case ChannelType.GuildVoice:
    case ChannelType.GuildStageVoice:
      return ['Connect', 'Speak', 'SendMessages'];
    case ChannelType.GuildForum:
    case ChannelType.GuildMedia:
      return ['SendMessages', 'SendMessagesInThreads', 'AddReactions'];
    default:
      return ['SendMessages', 'SendMessagesInThreads', 'CreatePublicThreads', 'CreatePrivateThreads', 'AddReactions'];
  }
}

const LOCKABLE = new Set([
  ChannelType.GuildText,
  ChannelType.GuildAnnouncement,
  ChannelType.GuildForum,
  ChannelType.GuildMedia,
  ChannelType.GuildVoice,
  ChannelType.GuildStageVoice,
]);

async function lockdown(guild, reason = 'Lockdown') {
  const conf = db.get(guild.id);
  const lk = conf.state.lockdown;
  if (lk.active) return 0;
  lk.active = true;
  lk.channels = {};

  const everyone = guild.roles.everyone;
  const me = guild.members.me;
  let count = 0;

  for (const ch of guild.channels.cache.values()) {
    if (!LOCKABLE.has(ch.type)) continue;
    if (!ch.permissionsFor(everyone)?.has(PermissionFlagsBits.ViewChannel)) continue; // salon déjà privé
    if (!ch.permissionsFor(me)?.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles])) continue;

    const perms = lockPermsFor(ch.type);
    const ow = ch.permissionOverwrites.cache.get(everyone.id);
    const previous = {};
    for (const p of perms) previous[p] = ow?.allow.has(p) ? true : ow?.deny.has(p) ? false : null;

    try {
      await ch.permissionOverwrites.edit(everyone, Object.fromEntries(perms.map((p) => [p, false])), { reason });
      lk.channels[ch.id] = previous;
      count++;
    } catch (err) {
      console.error(`[lockdown] ${ch.name} :`, err.message);
    }
  }
  db.save();
  await log(guild, { title: '🔒 Serveur verrouillé', description: `${count} salon(s) verrouillé(s).\nRaison : ${reason}`, level: 'warn' });
  return count;
}

async function unlock(guild, reason = 'Fin du lockdown') {
  const conf = db.get(guild.id);
  const lk = conf.state.lockdown;
  if (!lk.active) return 0;

  const everyone = guild.roles.everyone;
  let count = 0;
  for (const [channelId, previous] of Object.entries(lk.channels)) {
    const ch = guild.channels.cache.get(channelId);
    if (!ch) continue;
    try {
      await ch.permissionOverwrites.edit(everyone, previous, { reason });
      // Supprime l'overwrite s'il est devenu vide
      const ow = ch.permissionOverwrites.cache.get(everyone.id);
      if (ow && ow.allow.bitfield === 0n && ow.deny.bitfield === 0n) await ow.delete(reason).catch(() => {});
      count++;
    } catch (err) {
      console.error(`[unlock] ${ch.name} :`, err.message);
    }
  }
  lk.active = false;
  lk.channels = {};
  db.save();
  await log(guild, { title: '🔓 Serveur déverrouillé', description: `${count} salon(s) restauré(s).`, level: 'success' });
  return count;
}

// ---------- Mode raid ----------
async function punishJoiner(member, action, reason) {
  const ok = await punish(member.guild, member.id, action, reason, { durationMs: 24 * 60 * 60 * 1000 });
  logBatch(member.guild, '🚷 Arrivants sanctionnés', `${ok ? '✅' : '❌'} ${member.user.tag} (\`${member.id}\`) — ${action} — ${reason}`);
  return ok;
}

/**
 * Active (ou prolonge) le mode raid.
 * @param {object} opts { reason, manual, durationMin, joinerIds, by }
 */
async function enableRaidMode(guild, { reason, manual = false, durationMin = null, joinerIds = [], by = null } = {}) {
  const conf = db.get(guild.id);
  const raid = conf.state.raid;
  const rm = conf.raidMode;
  const durationMs = (durationMin ?? rm.duration) * 60 * 1000;
  const wasActive = raid.active;

  raid.active = true;
  raid.reason = reason;
  raid.manual = manual && !durationMin; // manuel sans durée => pas d'arrêt automatique
  raid.until = raid.manual ? 0 : Math.max(raid.until || 0, Date.now() + durationMs);

  if (!wasActive) {
    raid.since = Date.now();
    raid.previousVerification = null;
    raid.lockedByRaid = false;

    if (rm.raiseVerification && guild.verificationLevel < GuildVerificationLevel.High) {
      const prev = guild.verificationLevel;
      const ok = await guild.setVerificationLevel(GuildVerificationLevel.High, 'Mode raid').then(() => true).catch(() => false);
      if (ok) raid.previousVerification = prev;
    }
    if (rm.pauseInvites) await setInvitesPaused(guild, true, raid.manual ? MAX_INVITE_PAUSE : durationMs);
    if (rm.lockdown && !conf.state.lockdown.active) {
      await lockdown(guild, `Mode raid : ${reason}`);
      raid.lockedByRaid = true;
    }
    db.save();

    await log(guild, {
      title: '🚨 MODE RAID ACTIVÉ',
      level: 'danger',
      description: [
        `**Raison :** ${reason}`,
        by ? `**Par :** <@${by}>` : '**Déclenchement :** automatique',
        `**Fin :** ${raid.until ? `<t:${Math.floor(raid.until / 1000)}:R>` : `manuelle (${PREFIX}raidmode off)`}`,
        `**Arrivants :** ${rm.action}`,
        `**Vérification élevée :** ${raid.previousVerification !== null ? 'oui' : 'non'}`,
        `**Invitations suspendues :** ${rm.pauseInvites ? 'oui' : 'non'}`,
        `**Lockdown :** ${raid.lockedByRaid ? 'oui' : 'non'}`,
      ].join('\n'),
    });
  } else {
    db.save();
  }

  // Sanction rétroactive des comptes arrivés pendant la vague
  for (const id of joinerIds) {
    const member = guild.members.cache.get(id);
    if (member && !member.user.bot && !isTrusted(guild, id, conf)) await punishJoiner(member, rm.action, 'Raid détecté');
  }
}

async function disableRaidMode(guild, by = null) {
  const conf = db.get(guild.id);
  const raid = conf.state.raid;
  if (!raid.active) return false;

  if (raid.previousVerification !== null) {
    await guild.setVerificationLevel(raid.previousVerification, 'Fin du mode raid').catch(() => {});
  }
  if (conf.raidMode.pauseInvites) await setInvitesPaused(guild, false);
  if (raid.lockedByRaid) await unlock(guild, 'Fin du mode raid');

  const duration = Math.round((Date.now() - raid.since) / 60000);
  Object.assign(raid, { active: false, manual: false, until: 0, reason: null, previousVerification: null, lockedByRaid: false });
  db.save();

  await log(guild, {
    title: '✅ Mode raid désactivé',
    level: 'success',
    description: `${by ? `Par <@${by}>` : 'Fin automatique'} après ${duration} min.`,
  });
  return true;
}

// Pendant un raid automatique, chaque nouvel arrivant repousse la fin d'au moins 3 minutes
function extendRaid(guild) {
  const raid = db.get(guild.id).state.raid;
  if (raid.active && !raid.manual) {
    raid.until = Math.max(raid.until, Date.now() + 3 * 60 * 1000);
    db.save();
  }
}

function startRaidTicker(client) {
  setInterval(() => {
    for (const guild of client.guilds.cache.values()) {
      const raid = db.get(guild.id).state.raid;
      if (raid.active && raid.until && Date.now() > raid.until) {
        disableRaidMode(guild).catch((e) => console.error('[raid] fin auto :', e));
      }
    }
  }, 15 * 1000);
}

module.exports = {
  enableRaidMode,
  disableRaidMode,
  extendRaid,
  punishJoiner,
  lockdown,
  unlock,
  setInvitesPaused,
  startRaidTicker,
};
