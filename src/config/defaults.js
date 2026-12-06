// Configuration par défaut appliquée à chaque serveur.
// Les fenêtres (window) sont en secondes, les durées précisées dans le nom.
module.exports = {
  logChannelId: null,
  whitelist: [],

  antiNuke: {
    enabled: true,
    punishment: 'ban', // ban | kick | strip (retire tous les rôles)
    revert: true, // restaure salons/rôles supprimés, débannit, supprime les salons/rôles spammés
    notifyOwner: true, // MP au propriétaire quand une attaque est bloquée
    antiBotAdd: true, // expulse les bots ajoutés par un membre non whitelisté
    antiDangerousPerms: true, // bloque l'ajout de permissions dangereuses à un rôle / un membre
    antiPrune: true, // sanction immédiate en cas de "prune" de membres
    antiVanity: true, // sanction immédiate en cas de changement d'URL personnalisée
    // Nombre d'actions dans la fenêtre qui déclenche la sanction
    limits: {
      channelDelete: { max: 3, window: 10 },
      channelCreate: { max: 5, window: 10 },
      roleDelete: { max: 3, window: 10 },
      roleCreate: { max: 5, window: 10 },
      ban: { max: 3, window: 10 },
      kick: { max: 3, window: 10 },
      webhookCreate: { max: 3, window: 10 },
      emojiDelete: { max: 4, window: 10 },
    },
  },

  antiJoin: {
    enabled: true,
    max: 8, // arrivées...
    window: 10, // ...en X secondes => mode raid
    minAccountAgeDays: 3, // 0 = désactivé
    newAccountAction: 'kick', // kick | ban | timeout
    kickNoAvatar: false,
  },

  raidMode: {
    action: 'kick', // sanction des arrivants pendant un raid : kick | ban | timeout
    duration: 15, // minutes (prolongé tant que les arrivées continuent)
    lockdown: false, // verrouiller les salons automatiquement
    raiseVerification: true, // passer le niveau de vérification du serveur à "Élevé"
    pauseInvites: true, // suspendre les invitations du serveur
  },

  antiSpam: {
    enabled: true,
    maxMessages: 6,
    window: 5,
    maxDuplicates: 4,
    duplicateWindow: 15,
    maxMentions: 5,
    crossUserSpam: 4, // X comptes différents qui envoient le même message => raid
    crossUserWindow: 20,
    timeoutMinutes: 10,
    antiInvite: true,
    antiLink: false,
    antiEveryone: true,
    antiWebhookSpam: true,
    ignoredChannels: [],
    ignoredRoles: [],
  },

  verification: {
    enabled: false,
    channelId: null,
    roleId: null,
  },

  // État interne (ne pas modifier à la main)
  state: {
    raid: { active: false, manual: false, since: 0, until: 0, reason: null, previousVerification: null, lockedByRaid: false },
    lockdown: { active: false, channels: {} },
  },
};
