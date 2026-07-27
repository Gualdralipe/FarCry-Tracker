// data.js — Carga y cachea los datos JSON de cada juego

const cache = new Map();

async function loadJSON(path) {
  if (cache.has(path)) return cache.get(path);
  const res = await fetch(path);
  if (!res.ok) throw new Error(`No se pudo cargar ${path}`);
  const json = await res.json();
  cache.set(path, json);
  return json;
}

export const DataStore = {
  async getGamesList() {
    return loadJSON('data/juegos.json');
  },

  async getGame(gameId) {
    const [misiones, personajes, armas, vehiculos, regiones, coleccionables] = await Promise.all([
      loadJSON(`data/${gameId}/misiones.json`),
      loadJSON(`data/${gameId}/personajes.json`),
      loadJSON(`data/${gameId}/armas.json`),
      loadJSON(`data/${gameId}/vehiculos.json`),
      loadJSON(`data/${gameId}/regiones.json`),
      loadJSON(`data/${gameId}/coleccionables.json`)
    ]);
    return { misiones, personajes, armas, vehiculos, regiones, coleccionables };
  }
};
