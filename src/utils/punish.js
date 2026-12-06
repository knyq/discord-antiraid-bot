// Applique une sanction. Renvoie true si elle a réussi.
async function punish(guild, userId, action, reason, { durationMs = 60 * 60 * 1000, deleteMessageSeconds = 0 } = {}) {
  const member = guild.members.cache.get(userId) ?? (await guild.members.fetch(userId).catch(() => null));
  try {
    switch (action) {
      case 'ban':
        await guild.members.ban(userId, { reason, deleteMessageSeconds });
        return true;
      case 'kick':
        if (!member?.kickable) return false;
        await member.kick(reason);
        return true;
      case 'timeout':
        if (!member?.moderatable) return false;
        await member.timeout(Math.min(durationMs, 28 * 24 * 3600 * 1000), reason);
        return true;
      case 'strip': {
        if (!member) return false;
        // Un bot garde son rôle géré (intégration) : on l'expulse plutôt
        if (member.user.bot) return punish(guild, userId, 'kick', reason);
        const keep = member.roles.cache.filter((r) => r.managed).map((r) => r.id);
        await member.roles.set(keep, reason);
        return true;
      }
      default:
        return false;
    }
  } catch (err) {
    console.error(`[punish] ${action} ${userId} échoué :`, err.message);
    return false;
  }
}

const ACTION_LABELS = { ban: 'Bannissement', kick: 'Expulsion', timeout: 'Exclusion temporaire', strip: 'Retrait des rôles' };

module.exports = { punish, ACTION_LABELS };
