const { EmbedBuilder } = require('discord.js');
const db = require('../utils/db');
const parse = require('../utils/args');
const { LABELS } = require('../modules/antiNuke');

const P = parse.PREFIX;

const MODULES = {
  antinuke: ['antiNuke', 'enabled', 'Anti-nuke'],
  antibot: ['antiNuke', 'antiBotAdd', 'Anti ajout de bots'],
  antiperms: ['antiNuke', 'antiDangerousPerms', 'Anti permissions dangereuses'],
  antiprune: ['antiNuke', 'antiPrune', 'Anti prune'],
  antivanity: ['antiNuke', 'antiVanity', 'Anti vol de vanity'],
  restauration: ['antiNuke', 'revert', 'Restauration automatique'],
  alerteproprio: ['antiNuke', 'notifyOwner', 'MP au propriétaire'],
  antijoin: ['antiJoin', 'enabled', 'Anti-join (vagues)'],
  sansavatar: ['antiJoin', 'kickNoAvatar', 'Kick des comptes sans avatar'],
  antispam: ['antiSpam', 'enabled', 'Anti-spam'],
  antiinvite: ['antiSpam', 'antiInvite', 'Anti invitations'],
  antilien: ['antiSpam', 'antiLink', 'Anti liens'],
  antieveryone: ['antiSpam', 'antiEveryone', 'Anti @everyone'],
  antiwebhook: ['antiSpam', 'antiWebhookSpam', 'Anti spam webhook'],
};

// Noms courts des seuils anti-nuke
const NUKE_TYPES = {
  suppsalons: 'channelDelete',
  creasalons: 'channelCreate',
  supproles: 'roleDelete',
  crearoles: 'roleCreate',
  bans: 'ban',
  kicks: 'kick',
  webhooks: 'webhookCreate',
  emojis: 'emojiDelete',
};

// type => [section, clé nombre, clé fenêtre | null, nom]
const THRESHOLDS = {
  joins: ['antiJoin', 'max', 'window', 'Arrivées (mode raid)'],
  messages: ['antiSpam', 'maxMessages', 'window', 'Flood'],
  doublons: ['antiSpam', 'maxDuplicates', 'duplicateWindow', 'Messages identiques'],
  mentions: ['antiSpam', 'maxMentions', null, 'Mentions par message'],
  multicomptes: ['antiSpam', 'crossUserSpam', 'crossUserWindow', 'Spam multi-comptes'],
};

const list = (o) => Object.keys(o).map((k) => `\`${k}\``).join(', ');

const USAGE = [
  '**Utilisation de `' + P + 'config` :**',
  `\`${P}config voir\` — afficher la configuration`,
  `\`${P}config logs #salon\` — salon de logs`,
  `\`${P}config module <nom> <on|off>\` — activer/désactiver une protection`,
  `\`${P}config sanction <antinuke|raid|compte> <ban|kick|strip|timeout>\``,
  `\`${P}config seuil <type> <nombre> [secondes]\``,
  `\`${P}config agecompte <jours>\` — 0 pour désactiver`,
  `\`${P}config raidmode <duree|lockdown|verification|invitations> <valeur>\``,
  `\`${P}config timeout <minutes>\` — durée d'exclusion anti-spam`,
  `\`${P}config ignorer <#salon|@rôle>\` — ignoré par l'anti-spam`,
  `\`${P}config reset\``,
  '',
  `**Modules :** ${list(MODULES)}`,
  `**Seuils :** ${list({ ...NUKE_TYPES, ...THRESHOLDS })}`,
].join('\n');

const on = (b) => (b ? '🟢' : '🔴');

function overview(guild, conf) {
  const { antiNuke: an, antiJoin: aj, raidMode: rm, antiSpam: as, verification: v } = conf;
  const nukeNames = Object.fromEntries(Object.entries(NUKE_TYPES).map(([short, key]) => [key, short]));
  return new EmbedBuilder()
    .setTitle(`⚙️ Configuration anti-raid — ${guild.name}`)
    .setColor(0x3498db)
    .addFields(
      { name: 'Logs', value: conf.logChannelId ? `<#${conf.logChannelId}>` : '❌ non défini', inline: true },
      { name: 'Whitelist', value: `${conf.whitelist.length} membre(s)`, inline: true },
      { name: 'Vérification', value: v.enabled ? `🟢 <@&${v.roleId}> dans <#${v.channelId}>` : '🔴', inline: true },
      {
        name: '🛡️ Anti-nuke',
        value: [
          `${on(an.enabled)} Actif — sanction : **${an.punishment}**`,
          `${on(an.revert)} Restauration auto  ${on(an.notifyOwner)} MP propriétaire`,
          `${on(an.antiBotAdd)} Anti bots  ${on(an.antiDangerousPerms)} Anti perms  ${on(an.antiPrune)} Anti prune  ${on(an.antiVanity)} Anti vanity`,
          Object.entries(an.limits).map(([k, l]) => `• ${LABELS[k]} (\`${nukeNames[k]}\`) : **${l.max}** / ${l.window}s`).join('\n'),
        ].join('\n'),
      },
      {
        name: '🚪 Anti-join',
        value: [
          `${on(aj.enabled)} Mode raid si **${aj.max}** arrivées / ${aj.window}s`,
          `Âge min. : **${aj.minAccountAgeDays} j** (${aj.newAccountAction})  ${on(aj.kickNoAvatar)} Sans avatar`,
        ].join('\n'),
      },
      {
        name: '🚨 Mode raid',
        value: `Arrivants : **${rm.action}** — durée **${rm.duration} min**\n${on(rm.lockdown)} Lockdown  ${on(rm.raiseVerification)} Vérif. élevée  ${on(rm.pauseInvites)} Pause invitations`,
      },
      {
        name: '💬 Anti-spam',
        value: [
          `${on(as.enabled)} Actif — exclusion **${as.timeoutMinutes} min**`,
          `Flood **${as.maxMessages}**/${as.window}s • Doublons **${as.maxDuplicates}**/${as.duplicateWindow}s • Mentions **${as.maxMentions}**`,
          `Multi-comptes **${as.crossUserSpam}**/${as.crossUserWindow}s`,
          `${on(as.antiInvite)} Invitations  ${on(as.antiLink)} Liens  ${on(as.antiEveryone)} @everyone  ${on(as.antiWebhookSpam)} Webhooks`,
          `Ignorés : ${[...as.ignoredChannels.map((c) => `<#${c}>`), ...as.ignoredRoles.map((r) => `<@&${r}>`)].join(' ') || 'aucun'}`,
        ].join('\n'),
      },
    );
}

async function execute(message, args, conf) {
  const guild = message.guild;
  const sub = (args.shift() ?? 'voir').toLowerCase();
  const reply = (content) => message.reply(content);

  switch (sub) {
    case 'voir':
      return message.reply({ embeds: [overview(guild, conf)] });

    case 'logs': {
      const ch = parse.channel(guild, args[0]);
      if (!ch?.isTextBased()) return reply(`❌ Utilisation : \`${P}config logs #salon\``);
      conf.logChannelId = ch.id;
      db.save();
      return reply(`✅ Les logs seront envoyés dans ${ch}.`);
    }

    case 'module': {
      const mod = MODULES[args[0]?.toLowerCase()];
      const value = parse.bool(args[1]);
      if (!mod || value === null) return reply(`❌ Utilisation : \`${P}config module <nom> <on|off>\`\nModules : ${list(MODULES)}`);
      const [section, key, name] = mod;
      conf[section][key] = value;
      db.save();
      return reply(`${on(value)} **${name}** ${value ? 'activé' : 'désactivé'}.`);
    }

    case 'sanction': {
      const cible = args[0]?.toLowerCase();
      const action = args[1]?.toLowerCase();
      if (!['antinuke', 'raid', 'compte'].includes(cible) || !['ban', 'kick', 'strip', 'timeout'].includes(action)) {
        return reply(`❌ Utilisation : \`${P}config sanction <antinuke|raid|compte> <ban|kick|strip|timeout>\``);
      }
      if (cible === 'antinuke') {
        if (action === 'timeout') return reply("❌ L'exclusion temporaire ne fonctionne pas sur les administrateurs, choisis ban, kick ou strip.");
        conf.antiNuke.punishment = action;
      } else {
        if (action === 'strip') return reply('❌ Le retrait de rôles ne sert à rien sur un nouvel arrivant.');
        if (cible === 'raid') conf.raidMode.action = action;
        else conf.antiJoin.newAccountAction = action;
      }
      db.save();
      return reply(`✅ Sanction **${cible}** → **${action}**.`);
    }

    case 'seuil': {
      const type = args[0]?.toLowerCase();
      const nombre = parse.int(args[1], 1, 100);
      const secondes = args[2] !== undefined ? parse.int(args[2], 1, 600) : undefined;
      if ((!NUKE_TYPES[type] && !THRESHOLDS[type]) || nombre === null || secondes === null) {
        return reply(`❌ Utilisation : \`${P}config seuil <type> <nombre 1-100> [secondes 1-600]\`\nTypes : ${list({ ...NUKE_TYPES, ...THRESHOLDS })}`);
      }
      if (NUKE_TYPES[type]) {
        const key = NUKE_TYPES[type];
        const l = conf.antiNuke.limits[key];
        l.max = nombre;
        if (secondes) l.window = secondes;
        db.save();
        return reply(`✅ Anti-nuke **${LABELS[key]}** : ${l.max} en ${l.window}s.`);
      }
      const [section, maxKey, windowKey, name] = THRESHOLDS[type];
      conf[section][maxKey] = nombre;
      if (windowKey && secondes) conf[section][windowKey] = secondes;
      db.save();
      return reply(`✅ **${name}** : ${nombre}${windowKey ? ` en ${conf[section][windowKey]}s` : ''}.`);
    }

    case 'agecompte': {
      const jours = parse.int(args[0], 0, 365);
      if (jours === null) return reply(`❌ Utilisation : \`${P}config agecompte <jours 0-365>\``);
      conf.antiJoin.minAccountAgeDays = jours;
      db.save();
      return reply(jours ? `✅ Les comptes de moins de **${jours} jours** seront bloqués.` : "✅ Filtre d'âge désactivé.");
    }

    case 'raidmode': {
      const rm = conf.raidMode;
      const key = args[0]?.toLowerCase();
      if (key === 'duree' || key === 'durée') {
        const v = parse.int(args[1], 1, 1440);
        if (v === null) return reply(`❌ Utilisation : \`${P}config raidmode duree <minutes 1-1440>\``);
        rm.duration = v;
      } else if (['lockdown', 'verification', 'invitations'].includes(key)) {
        const v = parse.bool(args[1]);
        if (v === null) return reply(`❌ Utilisation : \`${P}config raidmode ${key} <on|off>\``);
        rm[{ lockdown: 'lockdown', verification: 'raiseVerification', invitations: 'pauseInvites' }[key]] = v;
      } else {
        return reply(`❌ Utilisation : \`${P}config raidmode <duree|lockdown|verification|invitations> <valeur>\``);
      }
      db.save();
      return reply(`✅ Mode raid : ${rm.duration} min • ${on(rm.lockdown)} lockdown • ${on(rm.raiseVerification)} vérif. élevée • ${on(rm.pauseInvites)} pause invitations`);
    }

    case 'timeout': {
      const minutes = parse.int(args[0], 1, 40320);
      if (minutes === null) return reply(`❌ Utilisation : \`${P}config timeout <minutes 1-40320>\``);
      conf.antiSpam.timeoutMinutes = minutes;
      db.save();
      return reply(`✅ Exclusion anti-spam : **${minutes} min**.`);
    }

    case 'ignorer': {
      const ch = parse.channel(guild, args[0]);
      const role = ch ? null : parse.role(guild, args[0]);
      if (!ch && !role) return reply(`❌ Utilisation : \`${P}config ignorer <#salon|@rôle>\``);
      const target = ch ? conf.antiSpam.ignoredChannels : conf.antiSpam.ignoredRoles;
      const id = (ch ?? role).id;
      const i = target.indexOf(id);
      if (i === -1) target.push(id);
      else target.splice(i, 1);
      db.save();
      return reply(`✅ ${ch ?? role} ${i === -1 ? "est maintenant ignoré par l'anti-spam" : "n'est plus ignoré"}.`);
    }

    case 'reset':
      db.reset(guild.id);
      return reply('✅ Configuration remise par défaut (whitelist et logs conservés).');

    default:
      return reply(USAGE);
  }
}

module.exports = { name: 'config', aliases: ['cfg'], execute };
