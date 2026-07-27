// storage.js — Persistencia local del progreso del jugador (LocalStorage)

const KEY = 'fcc_progress_v1';
const SETTINGS_KEY = 'fcc_settings_v1';

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

function writeAll(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

function ensureGame(data, gameId) {
  if (!data[gameId]) {
    data[gameId] = { misiones: {}, favoritos: {}, notas: {} };
  }
  return data[gameId];
}

export const Storage = {
  getGameProgress(gameId) {
    const data = readAll();
    return ensureGame(data, gameId);
  },

  isMissionDone(gameId, num) {
    const g = this.getGameProgress(gameId);
    return !!g.misiones[num]?.completada;
  },

  toggleMission(gameId, num) {
    const data = readAll();
    const g = ensureGame(data, gameId);
    if (!g.misiones[num]) g.misiones[num] = {};
    g.misiones[num].completada = !g.misiones[num].completada;
    g.misiones[num].fecha = new Date().toISOString();
    writeAll(data);
    return g.misiones[num].completada;
  },

  isFavorite(gameId, type, id) {
    const g = this.getGameProgress(gameId);
    return !!g.favoritos[`${type}:${id}`];
  },

  toggleFavorite(gameId, type, id) {
    const data = readAll();
    const g = ensureGame(data, gameId);
    const key = `${type}:${id}`;
    g.favoritos[key] = !g.favoritos[key];
    writeAll(data);
    return g.favoritos[key];
  },

  getNote(gameId, num) {
    const g = this.getGameProgress(gameId);
    return g.notas[num] || '';
  },

  setNote(gameId, num, text) {
    const data = readAll();
    const g = ensureGame(data, gameId);
    g.notas[num] = text;
    writeAll(data);
  },

  gameCompletionPct(gameId, totalMisiones) {
    const g = this.getGameProgress(gameId);
    const done = Object.values(g.misiones).filter(m => m.completada).length;
    if (!totalMisiones) return 0;
    return Math.round((done / totalMisiones) * 100);
  },

  gameCompletedCount(gameId) {
    const g = this.getGameProgress(gameId);
    return Object.values(g.misiones).filter(m => m.completada).length;
  },

  // Settings (theme, text size, last game visited)
  getSettings() {
    try {
      return Object.assign(
        { theme: 'dark', textSize: 'normal', lastGame: 'fc3' },
        JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}
      );
    } catch {
      return { theme: 'dark', textSize: 'normal', lastGame: 'fc3' };
    }
  },

  setSetting(key, value) {
    const s = this.getSettings();
    s[key] = value;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    return s;
  }
};
