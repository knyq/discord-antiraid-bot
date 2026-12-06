const { EmbedBuilder } = require('discord.js');
const db = require('./db');

const COLORS = { danger: 0xe74c3c, warn: 0xf39c12, success: 0x2ecc71, info: 0x3498db };

function getLogChannel(guild) {
  const id = db.get(guild.id).logChannelId;
  const ch = id && guild.channels.cache.get(id);
  return ch?.isTextBased() ? ch : null;
}

async function log(guild, { title, description, level = 'info', fields = [] }) {
  console.log(`[${guild.name}] ${title}${description ? ' - ' + description.replace(/\n/g, ' | ') : ''}`);
  const ch = getLogChannel(guild);
  if (!ch) return;
  const embed = new EmbedBuilder().setTitle(title).setColor(COLORS[level] ?? COLORS.info).setTimestamp();
  if (description) embed.setDescription(description.slice(0, 4000));
  if (fields.length) embed.addFields(fields.slice(0, 25));
  await ch.send({ embeds: [embed] }).catch(() => {});
}

// Regroupe les logs répétitifs (ex : 200 kicks pendant un raid) en un seul embed toutes les 5s
const batches = new Map();
function logBatch(guild, title, line, level = 'warn') {
  const key = `${guild.id}:${title}`;
  let b = batches.get(key);
  if (!b) {
    b = { lines: [] };
    batches.set(key, b);
    setTimeout(() => {
      batches.delete(key);
      const shown = b.lines.slice(0, 30).join('\n');
      const more = b.lines.length > 30 ? `\n… et ${b.lines.length - 30} autre(s)` : '';
      log(guild, { title: `${title} (${b.lines.length})`, description: shown + more, level });
    }, 5000);
  }
  b.lines.push(line);
}

module.exports = { log, logBatch, COLORS };
