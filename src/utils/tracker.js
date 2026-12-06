// Compteur à fenêtre glissante : "combien d'événements pour cette clé dans les X dernières ms ?"
const MAX_AGE = 10 * 60 * 1000;
const instances = new Set();

class SlidingWindow {
  constructor() {
    this.map = new Map();
    instances.add(this);
  }

  hit(key, windowMs, data) {
    const now = Date.now();
    const list = (this.map.get(key) || []).filter((e) => now - e.t < windowMs);
    list.push({ t: now, data });
    this.map.set(key, list);
    return list;
  }

  reset(key) {
    this.map.delete(key);
  }

  prune() {
    const now = Date.now();
    for (const [key, list] of this.map) {
      if (!list.length || now - list[list.length - 1].t > MAX_AGE) this.map.delete(key);
    }
  }
}

// Nettoyage périodique pour éviter les fuites mémoire
setInterval(() => instances.forEach((i) => i.prune()), 60 * 1000).unref();

// Map dont les entrées expirent toutes seules
class ExpiringMap extends Map {
  constructor(ttlMs) {
    super();
    this.ttl = ttlMs;
    setInterval(() => {
      const now = Date.now();
      for (const [k, v] of super.entries()) if (now - v.at > this.ttl) super.delete(k);
    }, 30 * 1000).unref();
  }

  put(key, value) {
    return super.set(key, { at: Date.now(), value });
  }

  fetch(key) {
    const e = super.get(key);
    if (!e || Date.now() - e.at > this.ttl) return undefined;
    return e.value;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { SlidingWindow, ExpiringMap, sleep };
