// Anti-join : détection des vagues d'arrivées, filtre des comptes récents / sans avatar
const db = require('../utils/db');
const { SlidingWindow } = require('../utils/tracker');
const { isTrusted } = require('../utils/permissions');
const { enableRaidMode, extendRaid, punishJoiner } = require('./raid');

const joinTracker = new SlidingWindow();
const DAY = 24 * 60 * 60 * 1000;

async function onMemberAdd(member) {
  if (member.user.bot) return; // les bots sont gérés par l'anti-nuke (BotAdd)
  const guild = member.guild;
  const conf = db.get(guild.id);
  if (isTrusted(guild, member.id, conf)) return;

  const aj = conf.antiJoin;
  const hits = joinTracker.hit(guild.id, aj.window * 1000, member.id);

  // 1) Raid déjà en cours : on bloque tous les arrivants
  if (conf.state.raid.active) {
    extendRaid(guild);
    await punishJoiner(member, conf.raidMode.action, 'Mode raid actif');
    return;
  }

  // 2) Vague d'arrivées => déclenchement du mode raid + sanction rétroactive
  if (aj.enabled && hits.length >= aj.max) {
    joinTracker.reset(guild.id);
    await enableRaidMode(guild, {
      reason: `${hits.length} arrivées en moins de ${aj.window}s`,
      joinerIds: hits.map((h) => h.data),
    });
    return;
  }

  // 3) Compte trop récent
  if (aj.minAccountAgeDays > 0) {
    const ageMs = Date.now() - member.user.createdTimestamp;
    if (ageMs < aj.minAccountAgeDays * DAY) {
      const days = (ageMs / DAY).toFixed(1);
      await punishJoiner(member, aj.newAccountAction, `Compte trop récent (${days} j < ${aj.minAccountAgeDays} j)`);
      return;
    }
  }

  // 4) Sans avatar (optionnel)
  if (aj.kickNoAvatar && !member.user.avatar) {
    await punishJoiner(member, 'kick', 'Compte sans avatar');
  }
}

module.exports = { onMemberAdd };
