// Anti-nuke : surveille le journal d'audit en temps réel et neutralise les admins/bots malveillants
const { AuditLogEvent, ChannelType } = require('discord.js');
const db = require('../utils/db');
const { SlidingWindow, ExpiringMap, sleep } = require('../utils/tracker');
const { punish, ACTION_LABELS } = require('../utils/punish');
const { log } = require('../utils/logger');
const { isTrusted, dangerousPerms } = require('../utils/permissions');

const tracker = new SlidingWindow();
const deletedChannels = new ExpiringMap(10 * 60 * 1000);
const deletedRoles = new ExpiringMap(10 * 60 * 1000);
const restoredIds = new ExpiringMap(10 * 60 * 1000); // ancien id -> nouvel id (pour reparenter les salons)
const recentlyPunished = new ExpiringMap(2 * 60 * 1000);

const LIMITED = {
  [AuditLogEvent.ChannelDelete]: 'channelDelete',
  [AuditLogEvent.ChannelCreate]: 'channelCreate',
  [AuditLogEvent.RoleDelete]: 'roleDelete',
  [AuditLogEvent.RoleCreate]: 'roleCreate',
  [AuditLogEvent.MemberBanAdd]: 'ban',
  [AuditLogEvent.MemberKick]: 'kick',
  [AuditLogEvent.WebhookCreate]: 'webhookCreate',
  [AuditLogEvent.EmojiDelete]: 'emojiDelete',
};

const LABELS = {
  channelDelete: 'suppressions de salons',
  channelCreate: 'créations de salons',
  roleDelete: 'suppressions de rôles',
  roleCreate: 'créations de rôles',
  ban: 'bannissements',
  kick: 'expulsions',
  webhookCreate: 'créations de webhooks',
  emojiDelete: "suppressions d'emojis",
};

// ---------- Cache des éléments supprimés (pour pouvoir les recréer) ----------
function cacheChannel(channel) {
  if (!channel.guild) return;
  deletedChannels.put(channel.id, {
    name: channel.name,
    type: channel.type,
    parentId: channel.parentId,
    position: channel.rawPosition,
    topic: channel.topic ?? undefined,
    nsfw: channel.nsfw ?? undefined,
    rateLimitPerUser: channel.rateLimitPerUser ?? undefined,
    bitrate: channel.bitrate ?? undefined,
    userLimit: channel.userLimit ?? undefined,
    permissionOverwrites: channel.permissionOverwrites?.cache.map((o) => ({
      id: o.id,
      type: o.type,
      allow: o.allow.bitfield,
      deny: o.deny.bitfield,
    })) ?? [],
  });
}

function cacheRole(role) {
  if (role.managed) return;
  deletedRoles.put(role.id, {
    name: role.name,
    color: role.color,
    hoist: role.hoist,
    mentionable: role.mentionable,
    permissions: role.permissions.bitfield,
    position: role.position,
    unicodeEmoji: role.unicodeEmoji ?? undefined,
    members: role.members.map((m) => m.id),
  });
}

// ---------- Restauration ----------
async function restoreChannel(guild, id) {
  let d = deletedChannels.fetch(id);
  if (!d) {
    await sleep(1500); // l'event d'audit peut arriver avant l'event channelDelete
    d = deletedChannels.fetch(id);
  }
  if (!d) return false;

  let parent = null;
  if (d.parentId) parent = guild.channels.cache.has(d.parentId) ? d.parentId : restoredIds.fetch(d.parentId) ?? null;

  const base = { name: d.name, type: d.type, parent, reason: 'Anti-nuke : restauration' };
  let ch;
  try {
    ch = await guild.channels.create({
      ...base,
      topic: d.topic,
      nsfw: d.nsfw,
      rateLimitPerUser: d.rateLimitPerUser,
      bitrate: d.bitrate,
      userLimit: d.userLimit,
      permissionOverwrites: d.permissionOverwrites,
    });
  } catch {
    // Ex : rôle supprimé référencé dans les permissions, bitrate trop élevé... on retente en minimal
    ch = await guild.channels.create(base).catch(() => null);
  }
  if (!ch) return false;
  await ch.setPosition(d.position).catch(() => {});
  restoredIds.put(id, ch.id);
  deletedChannels.delete(id);
  return true;
}

async function restoreRole(guild, id) {
  let d = deletedRoles.fetch(id);
  if (!d) {
    await sleep(1500);
    d = deletedRoles.fetch(id);
  }
  if (!d) return false;

  const role = await guild.roles
    .create({
      name: d.name,
      color: d.color,
      hoist: d.hoist,
      mentionable: d.mentionable,
      permissions: d.permissions,
      unicodeEmoji: d.unicodeEmoji,
      reason: 'Anti-nuke : restauration',
    })
    .catch(() => null);
  if (!role) return false;

  const maxPos = guild.members.me.roles.highest.position - 1;
  await role.setPosition(Math.min(d.position, maxPos)).catch(() => {});
  restoredIds.put(id, role.id);
  deletedRoles.delete(id);

  // Redonne le rôle aux membres en arrière-plan
  (async () => {
    for (const memberId of d.members) {
      const m = guild.members.cache.get(memberId);
      if (m) await m.roles.add(role, 'Anti-nuke : restauration').catch(() => {});
    }
  })();
  return true;
}

async function revert(guild, key, targetIds) {
  let ok = 0;
  let webhooks = null;

  if (key === 'channelDelete') {
    // Recréer les catégories en premier pour pouvoir y replacer les salons
    const isCat = (id) => deletedChannels.fetch(id)?.type === ChannelType.GuildCategory;
    targetIds = [...targetIds].sort((a, b) => isCat(b) - isCat(a));
  }

  for (const id of targetIds) {
    if (!id) continue;
    try {
      switch (key) {
        case 'channelDelete':
          if (await restoreChannel(guild, id)) ok++;
          break;
        case 'channelCreate': {
          const ch = guild.channels.cache.get(id);
          if (ch) {
            await ch.delete('Anti-nuke : salon créé pendant une attaque');
            ok++;
          }
          break;
        }
        case 'roleDelete':
          if (await restoreRole(guild, id)) ok++;
          break;
        case 'roleCreate': {
          const role = guild.roles.cache.get(id);
          if (role?.editable) {
            await role.delete('Anti-nuke : rôle créé pendant une attaque');
            ok++;
          }
          break;
        }
        case 'ban':
          await guild.members.unban(id, 'Anti-nuke : bannissement annulé');
          ok++;
          break;
        case 'webhookCreate': {
          webhooks ??= await guild.fetchWebhooks().catch(() => null);
          const hook = webhooks?.get(id);
          if (hook) {
            await hook.delete('Anti-nuke : webhook créé pendant une attaque');
            ok++;
          }
          break;
        }
      }
    } catch (err) {
      console.error(`[antinuke] revert ${key} ${id} :`, err.message);
    }
  }

  if (ok) {
    await log(guild, {
      title: '♻️ Restauration anti-nuke',
      description: `${ok} élément(s) restauré(s)/annulé(s) (${LABELS[key] ?? key}).`,
      level: 'success',
    });
  }
}

// ---------- Sanction de l'attaquant ----------
async function trigger(guild, executorId, conf, reason) {
  const key = `${guild.id}:${executorId}`;
  if (recentlyPunished.fetch(key)) return;
  recentlyPunished.put(key, true);

  const action = conf.antiNuke.punishment;
  const ok = await punish(guild, executorId, action, `Anti-nuke : ${reason}`);

  await log(guild, {
    title: '🛡️ Tentative de nuke bloquée',
    level: 'danger',
    description: [
      `**Auteur :** <@${executorId}> (\`${executorId}\`)`,
      `**Détection :** ${reason}`,
      `**Sanction :** ${ACTION_LABELS[action]} ${ok ? '✅' : '❌ ÉCHEC — vérifie que le rôle du bot est tout en haut de la liste'}`,
    ].join('\n'),
  });

  if (conf.antiNuke.notifyOwner) {
    const owner = await guild.fetchOwner().catch(() => null);
    if (owner && owner.id !== executorId) {
      owner
        .send(`🛡️ **[${guild.name}]** Tentative de nuke bloquée.\nAuteur : <@${executorId}> (\`${executorId}\`)\nDétection : ${reason}\nSanction : ${ACTION_LABELS[action]} ${ok ? '✅' : '❌'}`)
        .catch(() => {});
    }
  }
}

const isPunished = (guild, userId) => Boolean(recentlyPunished.fetch(`${guild.id}:${userId}`));

// ---------- Point d'entrée : chaque entrée du journal d'audit ----------
async function onAuditLog(entry, guild) {
  const conf = db.get(guild.id);
  const an = conf.antiNuke;
  if (!an.enabled) return;

  const executorId = entry.executorId;
  if (!executorId || isTrusted(guild, executorId, conf)) return;
  const changes = entry.changes ?? [];

  // --- Détections instantanées ---
  switch (entry.action) {
    case AuditLogEvent.BotAdd:
      if (!an.antiBotAdd) return;
      await punish(guild, entry.targetId, 'kick', 'Anti-nuke : bot ajouté par un membre non whitelisté');
      await trigger(guild, executorId, conf, `a ajouté le bot <@${entry.targetId}> sans être whitelisté`);
      return;

    case AuditLogEvent.RoleUpdate: {
      if (!an.antiDangerousPerms) return;
      const change = changes.find((c) => c.key === 'permissions');
      if (!change) return;
      const before = BigInt(change.old ?? 0);
      const oldDanger = dangerousPerms(before);
      const added = dangerousPerms(change.new).filter((p) => !oldDanger.includes(p));
      if (!added.length) return;
      const role = guild.roles.cache.get(entry.targetId);
      if (role?.editable) await role.setPermissions(before, 'Anti-nuke : permissions dangereuses retirées').catch(() => {});
      await trigger(guild, executorId, conf, `a ajouté des permissions dangereuses (${added.join(', ')}) au rôle ${role ?? entry.targetId}`);
      return;
    }

    case AuditLogEvent.MemberRoleUpdate: {
      if (!an.antiDangerousPerms) return;
      const addChange = changes.find((c) => c.key === '$add');
      const roles = (addChange?.new ?? [])
        .map((r) => guild.roles.cache.get(r.id))
        .filter((r) => r && dangerousPerms(r.permissions.bitfield).length);
      if (!roles.length) return;
      const target = await guild.members.fetch(entry.targetId).catch(() => null);
      if (target) await target.roles.remove(roles, 'Anti-nuke : rôle dangereux retiré').catch(() => {});
      await trigger(guild, executorId, conf, `a donné un rôle dangereux (${roles.map((r) => r.name).join(', ')}) à <@${entry.targetId}>`);
      return;
    }

    case AuditLogEvent.MemberPrune:
      if (an.antiPrune) await trigger(guild, executorId, conf, 'a lancé un prune (expulsion de masse) des membres');
      return;

    case AuditLogEvent.GuildUpdate: {
      const vanity = changes.find((c) => c.key === 'vanity_url_code');
      if (vanity && an.antiVanity) {
        await trigger(guild, executorId, conf, `a modifié l'URL personnalisée (${vanity.old ?? 'aucune'} → ${vanity.new ?? 'aucune'})`);
      } else if (changes.length) {
        await log(guild, {
          title: '⚙️ Paramètres du serveur modifiés',
          level: 'warn',
          description: `Par <@${executorId}> (non whitelisté) : ${changes.map((c) => `\`${c.key}\``).join(', ')}`,
        });
      }
      return;
    }

    case AuditLogEvent.RoleCreate: {
      // Un rôle créé directement avec des perms dangereuses par un non-whitelisté est supprimé
      const perms = changes.find((c) => c.key === 'permissions');
      if (an.antiDangerousPerms && perms && dangerousPerms(perms.new).length) {
        const role = guild.roles.cache.get(entry.targetId);
        if (role?.editable) await role.delete('Anti-nuke : rôle dangereux').catch(() => {});
        await trigger(guild, executorId, conf, `a créé un rôle avec des permissions dangereuses (${dangerousPerms(perms.new).join(', ')})`);
        return;
      }
      break; // continue vers le compteur
    }
  }

  // --- Détections par seuil ---
  const key = LIMITED[entry.action];
  const limit = key && an.limits[key];
  if (!limit) return;

  // Attaquant déjà sanctionné : on annule directement ses actions encore en vol
  if (isPunished(guild, executorId)) {
    if (an.revert) await revert(guild, key, [entry.targetId]);
    return;
  }

  const tkey = `${guild.id}:${executorId}:${key}`;
  const hits = tracker.hit(tkey, limit.window * 1000, entry.targetId);
  if (hits.length >= limit.max) {
    tracker.reset(tkey);
    await trigger(guild, executorId, conf, `${hits.length} ${LABELS[key]} en moins de ${limit.window}s`);
    if (an.revert) await revert(guild, key, hits.map((h) => h.data));
  }
}

module.exports = { onAuditLog, cacheChannel, cacheRole, LABELS };
