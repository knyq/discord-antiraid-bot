// Vérification par captcha (calcul) via boutons
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } = require('discord.js');
const db = require('../utils/db');
const { ExpiringMap } = require('../utils/tracker');
const { logBatch } = require('../utils/logger');

const pending = new ExpiringMap(2 * 60 * 1000);
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function panel() {
  const embed = new EmbedBuilder()
    .setTitle('🔐 Vérification')
    .setDescription('Pour accéder au serveur, clique sur le bouton ci-dessous et réponds au petit calcul.')
    .setColor(0x3498db);
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('verify:start').setLabel('Me vérifier').setEmoji('✅').setStyle(ButtonStyle.Success),
  );
  return { embeds: [embed], components: [row] };
}

async function handleButton(interaction) {
  const [, kind, value] = interaction.customId.split(':');
  const { guild, member, user } = interaction;
  const v = db.get(guild.id).verification;
  const role = v.enabled && v.roleId ? guild.roles.cache.get(v.roleId) : null;
  if (!role) {
    return interaction.reply({ content: "❌ La vérification n'est pas configurée.", flags: MessageFlags.Ephemeral });
  }
  const key = `${guild.id}:${user.id}`;

  if (kind === 'start') {
    if (member.roles.cache.has(role.id)) {
      return interaction.reply({ content: '✅ Tu es déjà vérifié.', flags: MessageFlags.Ephemeral });
    }
    const a = rand(2, 15);
    const b = rand(2, 15);
    const answer = a + b;
    const options = new Set([answer]);
    while (options.size < 4) options.add(Math.max(1, answer + rand(-6, 6)));
    const shuffled = [...options].sort(() => Math.random() - 0.5);
    pending.put(key, answer);

    const row = new ActionRowBuilder().addComponents(
      shuffled.map((n) => new ButtonBuilder().setCustomId(`verify:answer:${n}`).setLabel(String(n)).setStyle(ButtonStyle.Secondary)),
    );
    return interaction.reply({ content: `🧮 Combien font **${a} + ${b}** ?`, components: [row], flags: MessageFlags.Ephemeral });
  }

  if (kind === 'answer') {
    const expected = pending.fetch(key);
    pending.delete(key);
    if (expected === undefined) {
      return interaction.update({ content: '⏱️ Temps écoulé, reclique sur **Me vérifier**.', components: [] });
    }
    if (Number(value) !== expected) {
      logBatch(guild, '🔐 Vérifications échouées', `<@${user.id}> (\`${user.id}\`)`, 'info');
      return interaction.update({ content: '❌ Mauvaise réponse, reclique sur **Me vérifier** pour réessayer.', components: [] });
    }
    try {
      await member.roles.add(role, 'Vérification réussie');
      return interaction.update({ content: '✅ Vérification réussie, bienvenue !', components: [] });
    } catch {
      return interaction.update({ content: "❌ Je n'ai pas pu te donner le rôle (permissions du bot).", components: [] });
    }
  }
}

module.exports = { panel, handleButton };
