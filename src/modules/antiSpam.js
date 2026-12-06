// Anti-spam : flood, doublons, mass mention, invitations, liens, @everyone, spam multi-comptes, webhooks
const crypto = require('crypto');
const { PermissionFlagsBits } = require('discord.js');
const db = require('../utils/db');
const { SlidingWindow, ExpiringMap } = require('../utils/tracker');
const { punish } = require('../utils/punish');
const { log, logBatch } = require('../utils/logger');
const { isTrusted } = require('../utils/permissions');
const { enableRaidMode } = require('./raid');

const INVITE_RE = /(discord\.(gg|io|me|li)|discord(app)?\.com\/invite|dsc\.gg)\/[\w-]+/i;
const LINK_RE = /https?:\/\/\S+/i;
const EVERYONE_RE = /@(everyone|here)/i;

const msgTracker = new SlidingWindow();
const dupTracker = new SlidingWindow();
const crossTracker = new SlidingWindow();
const infractionTracker = new SlidingWindow();
const webhookTracker = new SlidingWindow();
const recentlySanctioned = new ExpiringMap(10 * 1000);
const recentlyWarned = new ExpiringMap(8 * 1000);

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

function normalize(message) {
  const text = (message.content || '')
    .toLowerCase()
    .replace(/[​-‍﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text) return text;
  if (message.attachments.size) return 'att:' + message.attachments.map((a) => `${a.name}:${a.size}`).join(',');
  if (message.stickers.size) return 'stk:' + message.stickers.map((s) => s.id).join(',');
  return '';
}

function isExempt(member, channel, conf) {
  const as = conf.antiSpam;
  return (
    isTrusted(member.guild, member.id, conf) ||
    member.permissions.has(PermissionFlagsBits.ManageMessages) ||
    as.ignoredChannels.includes(channel.id) ||
    (channel.parentId && as.ignoredChannels.includes(channel.parentId)) ||
    member.roles.cache.some((r) => as.ignoredRoles.includes(r.id))
  );
}

async function deleteRefs(guild, refs) {
  const byChannel = new Map();
  for (const r of refs) {
    if (!byChannel.has(r.c)) byChannel.set(r.c, []);
    byChannel.get(r.c).push(r.m);
  }
  for (const [channelId, ids] of byChannel) {
    const ch = guild.channels.cache.get(channelId);
    if (!ch) continue;
    if (ids.length === 1) await ch.messages.delete(ids[0]).catch(() => {});
    else await ch.bulkDelete(ids, true).catch(() => {});
  }
}

const ref = (m) => ({ c: m.channelId, m: m.id });

// Sanction lourde : exclusion temporaire + suppression des messages
async function sanction(message, member, conf, reason, refs = [ref(message)]) {
  await deleteRefs(message.guild, refs);
  const key = `${message.guild.id}:${member.id}`;
  if (recentlySanctioned.fetch(key)) return;
  recentlySanctioned.put(key, true);

  const minutes = conf.antiSpam.timeoutMinutes;
  const ok = await punish(message.guild, member.id, 'timeout', `Anti-spam : ${reason}`, { durationMs: minutes * 60 * 1000 });
  logBatch(message.guild, '🔇 Anti-spam', `${ok ? '✅' : '❌'} <@${member.id}> — ${reason} — exclu ${minutes} min (<#${message.channelId}>)`);
}

// Infraction légère : suppression + avertissement, exclusion après 3 infractions en 60s
async function infraction(message, member, conf, reason) {
  await message.delete().catch(() => {});
  const key = `${message.guild.id}:${member.id}`;
  const hits = infractionTracker.hit(key, 60 * 1000, reason);
  if (hits.length >= 3) {
    infractionTracker.reset(key);
    return sanction(message, member, conf, `${reason} (récidive)`, []);
  }
  if (!recentlyWarned.fetch(key)) {
    recentlyWarned.put(key, true);
    const warn = await message.channel
      .send({ content: `⚠️ <@${member.id}>, ${reason.toLowerCase()} interdit ici.`, allowedMentions: { users: [member.id] } })
      .catch(() => null);
    if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
  }
}

// Plusieurs comptes différents envoient le même message => raid de selfbots
async function crossUserRaid(guild, conf, entries) {
  const users = [...new Set(entries.map((e) => e.u))];
  await deleteRefs(guild, entries);
  for (const id of users) {
    await punish(guild, id, 'timeout', 'Anti-raid : spam coordonné multi-comptes', { durationMs: 24 * 60 * 60 * 1000 });
  }
  await log(guild, {
    title: '🤖 Spam coordonné détecté',
    level: 'danger',
    description: `${users.length} comptes ont envoyé le même message.\nComptes exclus 24h : ${users.map((u) => `<@${u}>`).join(', ')}`.slice(0, 4000),
  });
  await enableRaidMode(guild, { reason: `Spam coordonné de ${users.length} comptes` });
}

async function handleWebhook(message, conf) {
  // Réponses aux commandes d'applications (le "webhook" est alors l'application elle-même)
  if (message.interactionMetadata || message.webhookId === message.applicationId) return;
  const guild = message.guild;
  const hits = webhookTracker.hit(`${guild.id}:${message.webhookId}`, 5000, ref(message));
  const pingsEveryone = message.mentions.everyone;
  if (hits.length < 5 && !(pingsEveryone && hits.length >= 2)) return;

  const channel = message.channel.isThread() ? message.channel.parent : message.channel;
  const hooks = await channel?.fetchWebhooks().catch(() => null);
  const hook = hooks?.get(message.webhookId);
  if (!hook) return;
  if (hook.owner && isTrusted(guild, hook.owner.id, conf)) return;

  webhookTracker.reset(`${guild.id}:${message.webhookId}`);
  await hook.delete('Anti-spam : webhook utilisé pour spammer').catch(() => {});
  await deleteRefs(guild, hits.map((h) => h.data));
  await log(guild, {
    title: '🪝 Webhook de spam supprimé',
    level: 'danger',
    description: `Webhook **${hook.name}** dans <#${channel.id}>${hook.owner ? ` (créé par <@${hook.owner.id}>)` : ''} supprimé.`,
  });
}

async function onMessage(message) {
  if (!message.inGuild()) return;
  const conf = db.get(message.guild.id);
  const as = conf.antiSpam;
  if (!as.enabled) return;

  if (message.webhookId) {
    if (as.antiWebhookSpam) await handleWebhook(message, conf);
    return;
  }
  if (message.author.bot || message.system) return;

  const member = message.member;
  if (!member || isExempt(member, message.channel, conf)) return;

  const content = message.content || '';
  const g = message.guild.id;
  const u = member.id;

  // Mass mention
  const mentions = new Set([...message.mentions.users.keys(), ...message.mentions.roles.keys()]).size;
  if (mentions >= as.maxMentions) return sanction(message, member, conf, `Mass mention (${mentions} mentions)`);

  // @everyone / @here sans permission
  if (as.antiEveryone && EVERYONE_RE.test(content) && !message.channel.permissionsFor(member).has(PermissionFlagsBits.MentionEveryone)) {
    return infraction(message, member, conf, 'Mentionner @everyone/@here');
  }
  if (as.antiInvite && INVITE_RE.test(content)) return infraction(message, member, conf, "Envoyer des invitations Discord");
  if (as.antiLink && LINK_RE.test(content)) return infraction(message, member, conf, 'Envoyer des liens');

  // Flood
  const rate = msgTracker.hit(`${g}:${u}`, as.window * 1000, ref(message));
  if (rate.length >= as.maxMessages) {
    msgTracker.reset(`${g}:${u}`);
    return sanction(message, member, conf, `Flood (${rate.length} messages en ${as.window}s)`, rate.map((h) => h.data));
  }

  const norm = normalize(message);
  if (!norm) return;
  const h = hash(norm);

  // Messages identiques répétés
  const dup = dupTracker.hit(`${g}:${u}:${h}`, as.duplicateWindow * 1000, ref(message));
  if (dup.length >= as.maxDuplicates) {
    dupTracker.reset(`${g}:${u}:${h}`);
    return sanction(message, member, conf, `Message répété ${dup.length} fois`, dup.map((x) => x.data));
  }

  // Même message envoyé par plusieurs comptes
  if (as.crossUserSpam > 0 && norm.length >= 8) {
    const cross = crossTracker.hit(`${g}:${h}`, as.crossUserWindow * 1000, { u, ...ref(message) });
    const users = new Set(cross.map((x) => x.data.u));
    if (users.size >= as.crossUserSpam) {
      crossTracker.reset(`${g}:${h}`);
      await crossUserRaid(message.guild, conf, cross.map((x) => x.data));
    }
  }
}

module.exports = { onMessage };
