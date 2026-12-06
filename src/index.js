require('dotenv').config();
const { Client, Events, GatewayIntentBits, ActivityType } = require('discord.js');

const db = require('./utils/db');
const { PREFIX } = require('./utils/args');
const commands = require('./modules/commands');
const antiNuke = require('./modules/antiNuke');
const antiJoin = require('./modules/antiJoin');
const antiSpam = require('./modules/antiSpam');
const verification = require('./modules/verification');
const { startRaidTicker } = require('./modules/raid');

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN manquant dans le fichier .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // intent privilégié
    GatewayIntentBits.GuildModeration, // journal d'audit en temps réel
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // intent privilégié (nécessaire pour les commandes +)
  ],
  // Le bot ne ping jamais personne par défaut (ni rôles, ni @everyone)
  allowedMentions: { parse: [], repliedUser: false },
});

const safe = (name, fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (err) {
    console.error(`[${name}]`, err);
  }
};

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Connecté en tant que ${c.user.tag} sur ${c.guilds.cache.size} serveur(s) — préfixe « ${PREFIX} »`);
  c.user.setActivity(`les raids 🛡️ | ${PREFIX}aide`, { type: ActivityType.Watching });
  // Cache des membres : nécessaire pour restaurer les rôles et détecter les arrivées récentes
  for (const guild of c.guilds.cache.values()) await guild.members.fetch().catch(() => {});
  startRaidTicker(c);
});

client.on(Events.GuildCreate, safe('guildCreate', (guild) => guild.members.fetch()));

// Anti-nuke
client.on(Events.GuildAuditLogEntryCreate, safe('antiNuke', antiNuke.onAuditLog));
client.on(Events.ChannelDelete, (ch) => antiNuke.cacheChannel(ch));
client.on(Events.GuildRoleDelete, (role) => antiNuke.cacheRole(role));

// Anti-join / mode raid
client.on(Events.GuildMemberAdd, safe('antiJoin', antiJoin.onMemberAdd));

// Commandes + et anti-spam
client.on(Events.MessageCreate, safe('commands', commands.onMessage));
client.on(Events.MessageCreate, safe('antiSpam', antiSpam.onMessage));

// Boutons de vérification
client.on(
  Events.InteractionCreate,
  safe('verification', async (interaction) => {
    if (interaction.inGuild() && interaction.isButton() && interaction.customId.startsWith('verify:')) {
      await verification.handleButton(interaction);
    }
  }),
);

process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    db.flush();
    process.exit(0);
  });
}

client.login(process.env.DISCORD_TOKEN);
