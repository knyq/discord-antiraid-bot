<a id="fr"></a>

# 🛡️ Bot Discord Anti-Raid / Anti-Nuke

**🇫🇷 Français** · [🇬🇧 English](#en)

Bot de sécurité complet en JavaScript (discord.js v14), inspiré de Wick, Beemo et Security.

## Protections

### 🛡️ Anti-nuke (admins ou bots compromis)
Surveille le **journal d'audit en temps réel** et sanctionne toute personne non whitelistée qui :
| Détection | Seuil par défaut | Restauration auto |
|---|---|---|
| Supprime des salons | 3 / 10 s | ✅ recréés (catégories, permissions, position) |
| Crée des salons en masse | 5 / 10 s | ✅ supprimés |
| Supprime des rôles | 3 / 10 s | ✅ recréés et redonnés aux membres |
| Crée des rôles en masse | 5 / 10 s | ✅ supprimés |
| Bannit en masse | 3 / 10 s | ✅ débannis |
| Expulse en masse | 3 / 10 s | — |
| Crée des webhooks | 3 / 10 s | ✅ supprimés |
| Supprime des emojis | 4 / 10 s | — |
| Ajoute un bot | instantané | bot expulsé |
| Donne des permissions dangereuses à un rôle (Admin, Bannir...) | instantané | ✅ permissions annulées |
| Donne un rôle dangereux à un membre | instantané | ✅ rôle retiré |
| Crée un rôle avec permissions dangereuses | instantané | ✅ rôle supprimé |
| Lance un prune de membres | instantané | — |
| Change l'URL personnalisée (vanity) | instantané | — |

Sanction configurable : **ban** (défaut), **kick** ou **strip** (retire tous les rôles). Le propriétaire reçoit un MP à chaque attaque bloquée.

### 🚪 Anti-join / Mode raid
- **Vague d'arrivées** (8 en 10 s par défaut) → **mode raid** automatique :
  - les comptes arrivés pendant la vague sont sanctionnés rétroactivement
  - chaque nouvel arrivant est expulsé/banni tant que le raid dure
  - niveau de vérification du serveur passé à **Élevé**
  - **invitations suspendues** (fonction officielle de Discord)
  - lockdown optionnel
  - fin automatique (15 min, prolongée tant que les arrivées continuent) et restauration de tout
- **Âge minimum des comptes** (3 jours par défaut)
- Kick des comptes sans avatar (optionnel)

### 💬 Anti-spam
- Flood (6 messages / 5 s) → exclusion temporaire et suppression des messages
- Messages identiques répétés
- Mass mention (5+ mentions)
- **Spam coordonné multi-comptes** : 4 comptes différents envoient le même message → tous exclus + mode raid
- Invitations Discord, liens (optionnel), tentatives @everyone/@here
- **Webhooks de spam** supprimés automatiquement
- Avertissement → exclusion après 3 infractions en 60 s
- Salons/rôles ignorés, membres avec « Gérer les messages » exemptés

### 🔐 Vérification
Panneau avec bouton + captcha (calcul) qui donne un rôle « vérifié ».

### 🔒 Outils manuels
`+lockdown` / `+unlock`, `+raidmode`, `+panic` (tout d'un coup), `+purgejoins` (nettoyage après raid, avec mode test).

## Sécurité du bot lui-même
- Seuls le **propriétaire** et les membres **whitelistés** peuvent utiliser les commandes. Même les autres admins ne peuvent pas désactiver les protections.
- Seul le **propriétaire** peut modifier la whitelist.
- Le bot ne ping jamais de rôle ni @everyone dans ses réponses.

## Prérequis
- Node.js 18.17 ou plus récent
- Une application Discord (bot) avec les intents **Server Members** et **Message Content**
- Une machine allumée 24h/24 pour l'héberger (VPS, Raspberry Pi, conteneur…)

## Installation

### 1. Créer le bot
1. https://discord.com/developers/applications → **New Application**
2. Onglet **Bot** → **Reset Token** → copie le token
3. Toujours dans **Bot**, active **Server Members Intent** et **Message Content Intent** (obligatoire pour lire les commandes `+`)

### 2. Inviter le bot
Onglet **OAuth2 → URL Generator** : coche `bot`, permission **Administrator**, puis ouvre le lien.

> ⚠️ **TRÈS IMPORTANT** : dans *Paramètres du serveur → Rôles*, glisse le rôle du bot **tout en haut** de la liste. Un bot ne peut pas sanctionner quelqu'un qui a un rôle plus haut que le sien.

### 3. Lancer
```bash
git clone https://github.com/knyq/discord-antiraid-bot.git
cd discord-antiraid-bot
npm install
cp .env.example .env     # puis mets ton DISCORD_TOKEN
npm start
```
Le préfixe est `+` par défaut. Tu peux le changer avec `PREFIX=` dans le `.env`.

### 4. Configurer sur Discord
1. `+config logs #logs-securite`
2. `+whitelist ajouter @membre` pour tes **admins de confiance** et tes **autres bots** (MEE6, Carl-bot, etc.). Sinon l'anti-nuke les sanctionnera s'ils dépassent les seuils, et les bots qu'ils ajoutent seront expulsés.
3. `+antiraid` pour vérifier que tout est vert
4. (optionnel) `+verification setup #verification @Membre`

## Commandes
Les mentions peuvent être remplacées par des IDs.

| Commande | Description |
|---|---|
| `+aide` | Liste des commandes |
| `+antiraid` | État des protections + diagnostic des permissions |
| `+config` / `+config voir` | Toute la configuration |
| `+config logs #salon` | Salon de logs |
| `+config module <nom> <on\|off>` | Activer/désactiver une protection (`antinuke`, `antibot`, `antiperms`, `antiprune`, `antivanity`, `restauration`, `alerteproprio`, `antijoin`, `sansavatar`, `antispam`, `antiinvite`, `antilien`, `antieveryone`, `antiwebhook`) |
| `+config sanction <antinuke\|raid\|compte> <ban\|kick\|strip\|timeout>` | Sanction appliquée |
| `+config seuil <type> <nombre> [secondes]` | Seuil de détection (`suppsalons`, `creasalons`, `supproles`, `crearoles`, `bans`, `kicks`, `webhooks`, `emojis`, `joins`, `messages`, `doublons`, `mentions`, `multicomptes`) |
| `+config agecompte <jours>` | Âge minimum des comptes (0 = désactivé) |
| `+config raidmode <duree\|lockdown\|verification\|invitations> <valeur>` | Options du mode raid |
| `+config timeout <minutes>` | Durée d'exclusion anti-spam |
| `+config ignorer <#salon\|@rôle>` | Ignoré par l'anti-spam (relancer pour retirer) |
| `+config reset` | Configuration par défaut (garde whitelist et logs) |
| `+whitelist ajouter\|retirer\|liste @membre` | Membres et bots de confiance (alias `+wl`) |
| `+raidmode on [minutes] [raison]` / `+raidmode off` | Mode raid manuel |
| `+lockdown [raison]` / `+unlock` | Verrouiller/déverrouiller les salons publics |
| `+panic` | Mode raid + lockdown + invitations suspendues |
| `+purgejoins <minutes> <kick\|ban> [test]` | Sanctionner les arrivées des X dernières minutes |
| `+verification setup #salon @rôle` / `+verification off` | Captcha d'arrivée |

Exemples :
```
+config seuil suppsalons 2 10
+config module antilien on
+raidmode on 30 vague de bots
+purgejoins 15 ban test
```

## Structure
```
src/
├── index.js               # démarrage + événements
├── config/defaults.js     # configuration par défaut (modifiable)
├── commands/              # une commande + par fichier
├── modules/
│   ├── commands.js        # lecture des commandes +
│   ├── antiNuke.js        # journal d'audit, sanctions, restauration
│   ├── antiJoin.js        # vagues d'arrivées, âge des comptes
│   ├── antiSpam.js        # flood, doublons, mentions, liens, webhooks
│   ├── raid.js            # mode raid, lockdown, invitations
│   └── verification.js    # captcha
└── utils/                 # stockage JSON, logs, sanctions, arguments, compteurs
```
La configuration de chaque serveur est sauvegardée dans `data/guilds.json`.

## Limites
- Le bot ne peut **rien** contre le propriétaire du serveur ni contre un rôle placé au-dessus du sien.
- Les membres qui ont un rôle autorisant explicitement l'envoi de messages ne sont pas bloqués par le lockdown (pratique pour le staff).
- Un salon supprimé est restauré **vide** : Discord ne permet pas de récupérer les messages.
- Héberge le bot sur un serveur allumé 24h/24 (VPS, Raspberry Pi…). Un anti-raid éteint ne protège rien.

## État
Testé : installation des dépendances, vérification de la syntaxe de tous les fichiers, démarrage jusqu'à la connexion à Discord (il faut un vrai token pour aller plus loin). Pas de tests automatisés.

## Technologies
Node.js · discord.js v14 · dotenv · stockage JSON

## Licence
[MIT](LICENSE) © 2026 knyq

---

<a id="en"></a>

## 🇬🇧 English

[🇫🇷 Français](#fr) · **🇬🇧 English**

A complete Discord security bot in JavaScript (discord.js v14), inspired by Wick, Beemo and Security. The bot's commands and messages are in French.

### Protections

**🛡️ Anti-nuke (compromised admins or bots).** Watches the **audit log in real time** and punishes any non-whitelisted member who:

| Detection | Default threshold | Auto restore |
|---|---|---|
| Deletes channels | 3 / 10 s | ✅ recreated (categories, permissions, position) |
| Mass-creates channels | 5 / 10 s | ✅ deleted |
| Deletes roles | 3 / 10 s | ✅ recreated and given back to members |
| Mass-creates roles | 5 / 10 s | ✅ deleted |
| Mass-bans | 3 / 10 s | ✅ unbanned |
| Mass-kicks | 3 / 10 s | — |
| Creates webhooks | 3 / 10 s | ✅ deleted |
| Deletes emojis | 4 / 10 s | — |
| Adds a bot | instant | bot kicked |
| Gives dangerous permissions to a role (Admin, Ban…) | instant | ✅ permissions reverted |
| Gives a dangerous role to a member | instant | ✅ role removed |
| Creates a role with dangerous permissions | instant | ✅ role deleted |
| Starts a member prune | instant | — |
| Changes the vanity URL | instant | — |

Configurable punishment: **ban** (default), **kick** or **strip** (removes every role). The owner gets a DM for each blocked attack.

**🚪 Anti-join / raid mode.** A **join wave** (8 in 10 s by default) triggers **raid mode**: accounts that joined during the wave are punished retroactively, every newcomer is kicked/banned while the raid lasts, the server verification level is raised to **High**, **invites are paused** (official Discord feature), optional lockdown, automatic end (15 min, extended while joins continue) with everything restored. Also: **minimum account age** (3 days by default) and optional kick of accounts without an avatar.

**💬 Anti-spam.** Flood (6 messages / 5 s) → timeout and message deletion; repeated identical messages; mass mentions (5+); **coordinated multi-account spam** (4 accounts sending the same message → all timed out + raid mode); Discord invites, links (optional), @everyone/@here attempts; spam **webhooks** deleted automatically; warning then timeout after 3 offences in 60 s; ignored channels/roles, members with "Manage Messages" exempted.

**🔐 Verification.** Panel with a button + captcha (simple maths) that grants a "verified" role.

**🔒 Manual tools.** `+lockdown` / `+unlock`, `+raidmode`, `+panic` (everything at once), `+purgejoins` (post-raid cleanup, with a dry-run mode).

### Securing the bot itself
- Only the **owner** and **whitelisted** members can use commands. Other admins cannot disable the protections.
- Only the **owner** can edit the whitelist.
- The bot never pings a role or @everyone in its replies.

### Requirements
- Node.js 18.17 or newer
- A Discord application (bot) with the **Server Members** and **Message Content** intents enabled
- A machine that stays on 24/7 to host it (VPS, Raspberry Pi, container…)

### Installation
1. https://discord.com/developers/applications → **New Application** → **Bot** tab → **Reset Token** and copy it. Enable **Server Members Intent** and **Message Content Intent**.
2. **OAuth2 → URL Generator**: tick `bot`, permission **Administrator**, open the link to invite it.
3. ⚠️ In *Server Settings → Roles*, drag the bot's role **to the top**. A bot cannot punish someone whose role is above its own.
4. Run it:
   ```bash
   git clone https://github.com/knyq/discord-antiraid-bot.git
   cd discord-antiraid-bot
   npm install
   cp .env.example .env     # then set DISCORD_TOKEN
   npm start
   ```
   The prefix is `+` by default (change it with `PREFIX=` in `.env`).

### Usage
1. `+config logs #security-logs`
2. `+whitelist ajouter @member` for your **trusted admins** and **other bots** (MEE6, Carl-bot…), otherwise anti-nuke will punish them if they exceed the thresholds.
3. `+antiraid` to check that everything is green
4. (optional) `+verification setup #verification @Member`

The full command list is in the French section (`+aide` also lists them in Discord). Each server's configuration is saved in `data/guilds.json`.

### Limits
- The bot can do **nothing** against the server owner or a role above its own.
- Members with a role that explicitly allows sending messages are not blocked by lockdown (handy for staff).
- A deleted channel is restored **empty**: Discord does not allow recovering messages.
- Host it on an always-on machine: an anti-raid bot that is offline protects nothing.

### Status
Tested: dependency install, syntax check of every file, startup up to the Discord login (a real token is needed to go further). No automated tests.

### Tech stack
Node.js · discord.js v14 · dotenv · JSON storage

### License
[MIT](LICENSE) © 2026 knyq
