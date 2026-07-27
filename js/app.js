import { DataStore } from './data.js';
import { Storage } from './storage.js';

const root = document.getElementById('app');
let GAMES = [];
let filters = { region: null, estado: null, tipo: null, dificultad: null };
let searchTerm = '';

/* ---------------------------------------------------------
   Utilidades UI
--------------------------------------------------------- */
function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function attachRipple(container) {
  container.querySelectorAll('[data-ripple]').forEach(node => {
    node.addEventListener('click', function (e) {
      const rect = this.getBoundingClientRect();
      const ripple = document.createElement('span');
      ripple.className = 'ripple';
      ripple.style.left = (e.clientX - rect.left) + 'px';
      ripple.style.top = (e.clientY - rect.top) + 'px';
      this.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    });
  });
}

function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = el(`<div id="toast" class="toast"></div>`);
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => t.classList.remove('show'), 2200);
}

function gameById(id) { return GAMES.find(g => g.id === id); }

/* ---------------------------------------------------------
   Router
--------------------------------------------------------- */
function parseHash() {
  const hash = location.hash.replace(/^#\/?/, '');
  return hash.split('/').filter(Boolean);
}

async function router() {
  const parts = parseHash();
  root.scrollTop = 0;
  window.scrollTo(0, 0);
  filters = { region: null, estado: null, tipo: null, dificultad: null };
  searchTerm = '';

  try {
    if (parts.length === 0 || parts[0] === 'home') {
      await renderHome();
    } else if (parts[0] === 'ajustes') {
      renderAjustes();
    } else if (parts[0] === 'game' && parts[1]) {
      const gameId = parts[1];
      Storage.setSetting('lastGame', gameId);
      const sub = parts[2];
      if (!sub) await renderGameHub(gameId);
      else if (sub === 'misiones') await renderMisiones(gameId, parts[3]);
      else if (sub === 'personajes') await renderPersonajes(gameId, parts[3]);
      else if (sub === 'armas') await renderArmas(gameId);
      else if (sub === 'vehiculos') await renderVehiculos(gameId);
      else if (sub === 'coleccionables') await renderColeccionables(gameId);
      else if (sub === 'mapa') await renderMapa(gameId);
      else if (sub === 'logros') await renderLogros(gameId);
      else if (sub === 'historia') await renderHistoria(gameId);
      else if (sub === 'estadisticas') await renderEstadisticas(gameId);
      else await renderGameHub(gameId);
    } else {
      await renderHome();
    }
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div class="empty-state"><span class="material-symbols-outlined">error</span><p>Ocurrió un error cargando esta sección.<br>${err.message}</p></div>`;
  }

  renderBottomNav(parts);
}

window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', init);

async function init() {
  GAMES = await DataStore.getGamesList();
  applyTheme();
  await router();
  registerServiceWorker();
}

function applyTheme() {
  const s = Storage.getSettings();
  document.documentElement.setAttribute('data-theme', s.theme);
  document.documentElement.setAttribute('data-textsize', s.textSize);
}

/* ---------------------------------------------------------
   HOME — lista de juegos
--------------------------------------------------------- */
async function renderHome() {
  const cards = await Promise.all(GAMES.map(async g => {
    const data = await DataStore.getGame(g.id);
    const total = data.misiones.length;
    const pct = Storage.gameCompletionPct(g.id, total);
    const done = Storage.gameCompletedCount(g.id);
    return `
      <div class="card game-card" style="--game-color:${g.color}" data-ripple data-nav="game/${g.id}">
        <div>
          <div class="game-title">${g.nombre}</div>
          <div class="game-meta">${g.escenario} · ${g.anio} · ~${g.horasEstimadas}h</div>
        </div>
        <div class="progress-row">
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="progress-pct">${pct}%</div>
        </div>
        <div class="text-dim" style="font-size:12.5px;">${done}/${total} misiones completadas</div>
        <div class="actions">
          <button class="btn btn-secondary" data-ripple data-nav="game/${g.id}">Ver detalles</button>
          <button class="btn btn-primary" data-ripple data-nav="game/${g.id}/misiones">${done ? 'Continuar' : 'Empezar'}</button>
        </div>
      </div>
    `;
  }));

  root.innerHTML = `
    <header class="app-header">
      <div class="eyebrow">Far Cry Companion</div>
      <h1>Tus juegos</h1>
      <div class="searchbar">
        <span class="material-symbols-outlined text-dim">search</span>
        <input id="global-search" type="text" placeholder="Buscar misión, personaje, arma…">
      </div>
    </header>
    <main>
      <section>
        <div class="section-title">Continuar jugando</div>
        ${cards.join('')}
      </section>
    </main>
  `;

  bindNav(root);
  attachRipple(root);

  document.getElementById('global-search').addEventListener('input', debounce(async (e) => {
    const term = e.target.value.trim();
    if (term.length < 2) return;
    await renderGlobalSearch(term);
  }, 300));
}

async function renderGlobalSearch(term) {
  const lower = term.toLowerCase();
  let resultsHTML = '';
  for (const g of GAMES) {
    const data = await DataStore.getGame(g.id);
    const missions = data.misiones.filter(m =>
      m.nombre.toLowerCase().includes(lower)
    );
    const chars = data.personajes.filter(p => p.nombre.toLowerCase().includes(lower));
    if (missions.length || chars.length) {
      resultsHTML += `<div class="section-title">${g.nombre}</div>`;
      missions.slice(0, 5).forEach(m => {
        resultsHTML += `<div class="card entity-card" data-ripple data-nav="game/${g.id}/misiones/${m.numero}">
          <div class="entity-avatar">${m.numero}</div>
          <div class="entity-body"><div class="entity-name">${m.nombre}</div><div class="entity-sub">Misión · ${m.region}</div></div>
        </div>`;
      });
      chars.slice(0, 5).forEach(p => {
        resultsHTML += `<div class="card entity-card" data-ripple data-nav="game/${g.id}/personajes/${p.id}">
          <div class="entity-avatar">${p.nombre[0]}</div>
          <div class="entity-body"><div class="entity-name">${p.nombre}</div><div class="entity-sub">Personaje · ${p.tipo}</div></div>
        </div>`;
      });
    }
  }
  const main = root.querySelector('main');
  const existing = document.getElementById('search-results');
  if (existing) existing.remove();
  const block = el(`<section id="search-results">${resultsHTML || '<div class="empty-state"><p>Sin resultados para "' + term + '"</p></div>'}</section>`);
  main.appendChild(block);
  bindNav(main);
  attachRipple(main);
}

/* ---------------------------------------------------------
   GAME HUB — secciones dentro del juego
--------------------------------------------------------- */
async function renderGameHub(gameId) {
  const g = gameById(gameId);
  const data = await DataStore.getGame(gameId);
  const pct = Storage.gameCompletionPct(gameId, data.misiones.length);

  const sections = [
    { icon: 'auto_stories', name: 'Historia', route: 'historia' },
    { icon: 'checklist', name: 'Misiones', route: 'misiones', count: data.misiones.length },
    { icon: 'groups', name: 'Personajes', route: 'personajes', count: data.personajes.length },
    { icon: 'map', name: 'Mapa', route: 'mapa' },
    { icon: 'inventory_2', name: 'Coleccionables', route: 'coleccionables', count: data.coleccionables.length },
    { icon: 'gavel', name: 'Armas', route: 'armas', count: data.armas.length },
    { icon: 'directions_car', name: 'Vehículos', route: 'vehiculos', count: data.vehiculos.length },
    { icon: 'military_tech', name: 'Logros', route: 'logros' },
    { icon: 'bar_chart', name: 'Estadísticas', route: 'estadisticas' },
    { icon: 'settings', name: 'Configuración', route: '__settings' },
  ];

  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="home"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.escenario} · ${g.anio}</div>
      <h1>${g.nombre}</h1>
      <div class="progress-row mt-16">
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%; background:${g.color}"></div></div>
        <div class="progress-pct">${pct}%</div>
      </div>
    </header>
    <main>
      <section>
        <div class="grid-2">
          ${sections.map(s => `
            <div class="card category-card" data-ripple ${s.route === '__settings' ? 'data-nav="ajustes"' : `data-nav="game/${gameId}/${s.route}"`}>
              <span class="material-symbols-outlined cat-icon">${s.icon}</span>
              <div>
                <div class="cat-name">${s.name}</div>
                ${s.count !== undefined ? `<div class="cat-count">${s.count} elementos</div>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    </main>
  `;
  bindNav(root);
  attachRipple(root);
}

async function renderHistoria(gameId) {
  const g = gameById(gameId);
  const resumenes = {
    fc3: `Jason Brody y sus amigos quedan atrapados en las Islas Rook tras un accidente de paracaidismo, cayendo en manos del pirata Vaas Montenegro. Para rescatarlos, Jason se une a los Rakyat, la tribu nativa liderada por Citra, y se convierte progresivamente en un guerrero mientras se enfrenta primero a Vaas y luego al traficante Hoyt Volker.`,
    fc4: `Ajay Ghale regresa a Kyrat, un país ficticio del Himalaya, para esparcir las cenizas de su madre. Es recibido por el excéntrico y peligroso rey Pagan Min, pero logra escapar y se une al Sendero Dorado, el movimiento rebelde que su padre ayudó a fundar, para derrocar el régimen.`,
    fc5: `Un Ayudante del Sheriff de Hope County, Montana, participa en el intento de arresto de Joseph Seed, líder del culto apocalíptico Eden's Gate. La operación fracasa y desata una guerra abierta contra Joseph y sus hermanos John, Jacob y Faith, cada uno al mando de una región del condado.`
  };
  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Historia</h1>
    </header>
    <main>
      <div class="card" style="padding:20px; line-height:1.6; font-size:15px;">
        ${resumenes[gameId] || 'Resumen no disponible.'}
      </div>
    </main>
  `;
  bindNav(root); attachRipple(root);
}

/* ---------------------------------------------------------
   MISIONES
--------------------------------------------------------- */
async function renderMisiones(gameId, focusNum) {
  const g = gameById(gameId);
  const data = await DataStore.getGame(gameId);
  renderMisionesList(gameId, g, data, focusNum);
}

function renderMisionesList(gameId, g, data, focusNum) {
  let missions = data.misiones.slice();

  if (searchTerm) {
    const t = searchTerm.toLowerCase();
    missions = missions.filter(m => m.nombre.toLowerCase().includes(t));
  }
  if (filters.region) missions = missions.filter(m => m.region === filters.region);
  if (filters.dificultad) missions = missions.filter(m => m.dificultad === filters.dificultad);
  if (filters.estado === 'completada') missions = missions.filter(m => Storage.isMissionDone(gameId, m.numero));
  if (filters.estado === 'pendiente') missions = missions.filter(m => !Storage.isMissionDone(gameId, m.numero));
  if (filters.estado === 'favorito') missions = missions.filter(m => Storage.isFavorite(gameId, 'mision', m.numero));

  const regiones = [...new Set(data.misiones.map(m => m.region))];
  const done = data.misiones.filter(m => Storage.isMissionDone(gameId, m.numero)).length;

  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Misiones <span class="text-dim" style="font-size:16px;font-weight:600;">${done}/${data.misiones.length}</span></h1>
      <div class="searchbar">
        <span class="material-symbols-outlined text-dim">search</span>
        <input id="mission-search" type="text" placeholder="Buscar misión…" value="${searchTerm}">
        <button class="icon-btn" id="open-filters" data-ripple><span class="material-symbols-outlined">tune</span></button>
      </div>
    </header>
    <main id="mission-main">
      ${missions.length ? missions.map(m => missionCardHTML(gameId, m)).join('') : `<div class="empty-state"><span class="material-symbols-outlined">search_off</span><p>No hay misiones con estos filtros.</p></div>`}
    </main>
    ${filterSheetHTML('misiones', regiones)}
  `;

  bindNav(root);
  attachRipple(root);
  bindMissionCardEvents(gameId);
  bindFilterSheet(() => renderMisionesList(gameId, g, data, null), regiones, 'misiones');

  document.getElementById('mission-search').addEventListener('input', debounce((e) => {
    searchTerm = e.target.value;
    renderMisionesList(gameId, g, data, null);
  }, 250));

  if (focusNum) {
    const card = document.querySelector(`[data-mission="${focusNum}"]`);
    if (card) { card.scrollIntoView({ block: 'center' }); card.querySelector('[data-toggle-detail]')?.click(); }
  }
}

function missionCardHTML(gameId, m) {
  const done = Storage.isMissionDone(gameId, m.numero);
  const fav = Storage.isFavorite(gameId, 'mision', m.numero);
  return `
    <div class="card mission-card ${done ? 'completed' : ''}" data-mission="${m.numero}">
      <div class="mission-top" data-ripple data-toggle-detail data-mission-toggle="${m.numero}">
        <div class="mission-num">${m.numero}</div>
        <div class="mission-info">
          <div class="mission-name">${m.nombre}</div>
          <div class="mission-tags">
            <span class="tag tag-region">${m.region}</span>
            <span class="tag tag-diff-${m.dificultad}">${m.dificultad}</span>
            <span class="tag">${m.tipo}</span>
            <span class="tag">${m.duracion_min} min</span>
          </div>
        </div>
        <button class="mission-fav ${fav ? 'active' : ''}" data-fav-mision="${m.numero}"><span class="material-symbols-outlined">${fav ? 'star' : 'star_outline'}</span></button>
        <button class="mission-check" data-check-mision="${m.numero}"><span class="material-symbols-outlined" style="font-size:16px;">${done ? 'check' : ''}</span></button>
      </div>
      <div class="mission-detail hidden" data-detail="${m.numero}"></div>
    </div>
  `;
}

function missionDetailHTML(gameId, m) {
  const note = Storage.getNote(gameId, m.numero);
  return `
    <div class="detail-panel">
      <p class="text-dim" style="line-height:1.5;">${m.descripcion}</p>
      <div class="detail-row"><span class="k">Entregada por</span><span>${m.personaje}</span></div>
      <div class="detail-row"><span class="k">Capítulo</span><span>${m.capitulo}</span></div>
      <div class="detail-row"><span class="k">Requisitos</span><span>${m.requisitos.length ? m.requisitos.join(', ') : 'Ninguno'}</span></div>
      <div class="detail-row"><span class="k">Desbloquea</span><span>${m.desbloquea.length ? m.desbloquea.join(', ') : '—'}</span></div>
      <div class="detail-row"><span class="k">XP</span><span>${m.recompensas.xp}</span></div>
      ${m.recompensas.armas.length ? `<div class="detail-row"><span class="k">Armas</span><span>${m.recompensas.armas.join(', ')}</span></div>` : ''}
      ${m.recompensas.habilidades.length ? `<div class="detail-row"><span class="k">Habilidades</span><span>${m.recompensas.habilidades.join(', ')}</span></div>` : ''}
      <div class="label" style="font-size:12px;color:var(--color-text-dim);margin-top:12px;font-weight:700;text-transform:uppercase;">Notas personales</div>
      <textarea data-note="${m.numero}" placeholder="Escribe tus notas sobre esta misión…">${note}</textarea>
    </div>
  `;
}

function bindMissionCardEvents(gameId) {
  root.querySelectorAll('[data-mission-toggle]').forEach(node => {
    node.addEventListener('click', async (e) => {
      if (e.target.closest('[data-fav-mision], [data-check-mision]')) return;
      const num = node.dataset.missionToggle;
      const detailEl = root.querySelector(`[data-detail="${num}"]`);
      const data = await DataStore.getGame(gameId);
      const m = data.misiones.find(x => String(x.numero) === String(num));
      if (detailEl.classList.contains('hidden')) {
        detailEl.innerHTML = missionDetailHTML(gameId, m);
        detailEl.classList.remove('hidden');
        detailEl.querySelector('[data-note]').addEventListener('change', (ev) => {
          Storage.setNote(gameId, num, ev.target.value);
          toast('Nota guardada');
        });
      } else {
        detailEl.classList.add('hidden');
      }
    });
  });

  root.querySelectorAll('[data-fav-mision]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const num = btn.dataset.favMision;
      const active = Storage.toggleFavorite(gameId, 'mision', num);
      btn.classList.toggle('active', active);
      btn.querySelector('.material-symbols-outlined').textContent = active ? 'star' : 'star_outline';
    });
  });

  root.querySelectorAll('[data-check-mision]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const num = btn.dataset.checkMision;
      const done = Storage.toggleMission(gameId, num);
      const card = root.querySelector(`[data-mission="${num}"]`);
      card.classList.toggle('completed', done);
      card.querySelector('.mission-num').textContent = done ? '' : num;
      card.querySelector('[data-check-mision] .material-symbols-outlined').textContent = done ? 'check' : '';
      const heading = root.querySelector('h1');
      const g = gameById(gameId);
      toast(done ? 'Misión marcada como completada' : 'Misión marcada como pendiente');
    });
  });
}

/* ---------------------------------------------------------
   PERSONAJES
--------------------------------------------------------- */
async function renderPersonajes(gameId, focusId) {
  const g = gameById(gameId);
  const data = await DataStore.getGame(gameId);
  let list = data.personajes;
  if (searchTerm) list = list.filter(p => p.nombre.toLowerCase().includes(searchTerm.toLowerCase()));

  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Personajes</h1>
      <div class="searchbar">
        <span class="material-symbols-outlined text-dim">search</span>
        <input id="char-search" type="text" placeholder="Buscar personaje…" value="${searchTerm}">
      </div>
    </header>
    <main>
      ${list.map(p => `
        <div class="card entity-card" data-ripple data-toggle-char="${p.id}">
          <div class="entity-avatar">${p.nombre[0]}</div>
          <div class="entity-body">
            <div class="entity-name">${p.nombre}</div>
            <div class="entity-sub">${p.tipo} · ${p.region} · ${p.estado}</div>
          </div>
          <span class="material-symbols-outlined text-dim">chevron_right</span>
        </div>
        <div class="card hidden" data-char-detail="${p.id}" style="padding:18px; margin:-8px 0 12px; font-size:14px; line-height:1.55;">${p.bio}</div>
      `).join('')}
    </main>
  `;
  bindNav(root);
  attachRipple(root);

  root.querySelectorAll('[data-toggle-char]').forEach(node => {
    node.addEventListener('click', () => {
      const d = root.querySelector(`[data-char-detail="${node.dataset.toggleChar}"]`);
      d.classList.toggle('hidden');
    });
  });

  document.getElementById('char-search').addEventListener('input', debounce((e) => {
    searchTerm = e.target.value;
    renderPersonajes(gameId, null);
  }, 250));
}

/* ---------------------------------------------------------
   ARMAS
--------------------------------------------------------- */
async function renderArmas(gameId) {
  const g = gameById(gameId);
  const data = await DataStore.getGame(gameId);
  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Armas</h1>
    </header>
    <main>
      ${data.armas.map(a => `
        <div class="card entity-card" style="align-items:flex-start;">
          <div class="entity-avatar"><span class="material-symbols-outlined">gavel</span></div>
          <div class="entity-body">
            <div class="entity-name">${a.nombre}</div>
            <div class="entity-sub">${a.tipo}</div>
            <div class="mission-tags mt-8">
              ${a.danio ? `<span class="tag">Daño ${a.danio}/5</span>` : ''}
              ${a.precision ? `<span class="tag">Precisión ${a.precision}/5</span>` : ''}
              ${a.cadencia ? `<span class="tag">Cadencia ${a.cadencia}/5</span>` : ''}
              ${a.precio ? `<span class="tag">$${a.precio}</span>` : `<span class="tag">Gratis</span>`}
            </div>
            <div class="text-dim mt-8" style="font-size:12.5px;">${a.desbloqueo}</div>
          </div>
        </div>
      `).join('')}
    </main>
  `;
  bindNav(root);
}

/* ---------------------------------------------------------
   VEHÍCULOS
--------------------------------------------------------- */
async function renderVehiculos(gameId) {
  const g = gameById(gameId);
  const data = await DataStore.getGame(gameId);
  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Vehículos</h1>
    </header>
    <main>
      ${data.vehiculos.map(v => `
        <div class="card entity-card" style="align-items:flex-start;">
          <div class="entity-avatar"><span class="material-symbols-outlined">directions_car</span></div>
          <div class="entity-body">
            <div class="entity-name">${v.nombre}</div>
            <div class="entity-sub">${v.categoria}</div>
            <p class="text-dim mt-8" style="font-size:13px; line-height:1.5;">${v.descripcion}</p>
            <div class="text-dim mt-8" style="font-size:12.5px;"><strong>Dónde encontrarlo:</strong> ${v.ubicacion}</div>
          </div>
        </div>
      `).join('')}
    </main>
  `;
  bindNav(root);
}

/* ---------------------------------------------------------
   COLECCIONABLES (placeholder ampliable)
--------------------------------------------------------- */
async function renderColeccionables(gameId) {
  const g = gameById(gameId);
  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Coleccionables</h1>
    </header>
    <main>
      <div class="empty-state">
        <span class="material-symbols-outlined">inventory_2</span>
        <p>Esta sección está preparada en la arquitectura de datos (data/${gameId}/coleccionables.json) para añadir cartas, reliquias, cómics y más con su ubicación y progreso en una próxima actualización.</p>
      </div>
    </main>
  `;
  bindNav(root);
}

/* ---------------------------------------------------------
   MAPA (placeholder ampliable)
--------------------------------------------------------- */
async function renderMapa(gameId) {
  const g = gameById(gameId);
  const data = await DataStore.getGame(gameId);
  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Mapa · Regiones</h1>
    </header>
    <main>
      ${data.regiones.map(r => `
        <div class="card" style="padding:18px; margin-bottom:12px;">
          <div class="entity-name">${r.nombre}</div>
          <p class="text-dim mt-8" style="font-size:13.5px; line-height:1.5;">${r.descripcion}</p>
          <div class="mission-tags mt-8">${r.facciones.map(f => `<span class="tag">${f}</span>`).join('')}</div>
        </div>
      `).join('')}
      <div class="empty-state">
        <span class="material-symbols-outlined">map</span>
        <p>El mapa interactivo con NPCs, puestos, torres y tesoros se añadirá en la siguiente iteración de datos.</p>
      </div>
    </main>
  `;
  bindNav(root);
}

/* ---------------------------------------------------------
   LOGROS (placeholder)
--------------------------------------------------------- */
async function renderLogros(gameId) {
  const g = gameById(gameId);
  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Logros</h1>
    </header>
    <main>
      <div class="empty-state">
        <span class="material-symbols-outlined">military_tech</span>
        <p>Próximamente: seguimiento de logros y trofeos oficiales de ${g.nombre}.</p>
      </div>
    </main>
  `;
  bindNav(root);
}

/* ---------------------------------------------------------
   ESTADÍSTICAS
--------------------------------------------------------- */
async function renderEstadisticas(gameId) {
  const g = gameById(gameId);
  const data = await DataStore.getGame(gameId);
  const done = Storage.gameCompletedCount(gameId);
  const total = data.misiones.length;
  const pct = Storage.gameCompletionPct(gameId, total);
  const favMisiones = data.misiones.filter(m => Storage.isFavorite(gameId, 'mision', m.numero)).length;

  root.innerHTML = `
    <header class="app-header">
      <div class="back-btn" data-ripple data-nav="game/${gameId}"><span class="material-symbols-outlined">arrow_back</span></div>
      <div class="eyebrow">${g.nombre}</div>
      <h1>Estadísticas</h1>
    </header>
    <main>
      <div class="card stats-hero">
        <div class="text-dim" style="font-size:13px;">Completado total</div>
        <div class="stats-week-num">${pct}%</div>
        <div class="progress-track mt-16"><div class="progress-fill" style="width:${pct}%; background:${g.color}"></div></div>
      </div>
      <div class="stats-grid">
        <div class="card stat-box"><div class="stat-label">Misiones</div><div class="stat-value">${done}/${total}</div></div>
        <div class="card stat-box"><div class="stat-label">Personajes</div><div class="stat-value">${data.personajes.length}</div></div>
        <div class="card stat-box"><div class="stat-label">Favoritos</div><div class="stat-value">${favMisiones}</div></div>
      </div>
    </main>
  `;
  bindNav(root);
}

/* ---------------------------------------------------------
   AJUSTES (globales)
--------------------------------------------------------- */
function renderAjustes() {
  const s = Storage.getSettings();
  root.innerHTML = `
    <header class="app-header">
      <div class="eyebrow">Far Cry Companion</div>
      <h1>Configuración</h1>
    </header>
    <main>
      <div class="card settings-row">
        <div><div class="label-main">Tema oscuro</div><div class="label-sub">Aspecto predeterminado de la app</div></div>
        <div class="switch ${s.theme === 'dark' ? 'on' : ''}" id="toggle-theme"><div class="knob"></div></div>
      </div>
      <div class="card settings-row" style="flex-direction:column; align-items:stretch; gap:10px;">
        <div class="label-main">Tamaño de texto</div>
        <div class="segmented">
          <button data-size="normal" class="${s.textSize === 'normal' ? 'active' : ''}">Normal</button>
          <button data-size="grande" class="${s.textSize === 'grande' ? 'active' : ''}">Grande</button>
        </div>
      </div>
      <div class="card settings-row">
        <div><div class="label-main">Datos guardados localmente</div><div class="label-sub">Tu progreso se guarda solo en este dispositivo</div></div>
      </div>
    </main>
  `;
  document.getElementById('toggle-theme').addEventListener('click', () => {
    const s2 = Storage.getSettings();
    const next = s2.theme === 'dark' ? 'light' : 'dark';
    Storage.setSetting('theme', next);
    applyTheme();
    renderAjustes();
  });
  root.querySelectorAll('[data-size]').forEach(btn => {
    btn.addEventListener('click', () => {
      Storage.setSetting('textSize', btn.dataset.size);
      applyTheme();
      renderAjustes();
    });
  });
  bindNav(root);
}

/* ---------------------------------------------------------
   Filtros (bottom sheet)
--------------------------------------------------------- */
function filterSheetHTML(context, regiones) {
  return `
    <div class="filter-sheet" id="filter-sheet">
      <div class="filter-sheet-inner">
        <h3>Filtros</h3>
        <div class="filter-group">
          <div class="label">Estado</div>
          <div class="chip-row" data-filter-group="estado">
            <button class="chip ${filters.estado === null ? 'active' : ''}" data-value="">Todos</button>
            <button class="chip ${filters.estado === 'completada' ? 'active' : ''}" data-value="completada">Completadas</button>
            <button class="chip ${filters.estado === 'pendiente' ? 'active' : ''}" data-value="pendiente">Pendientes</button>
            <button class="chip ${filters.estado === 'favorito' ? 'active' : ''}" data-value="favorito">Favoritas</button>
          </div>
        </div>
        <div class="filter-group">
          <div class="label">Dificultad</div>
          <div class="chip-row" data-filter-group="dificultad">
            <button class="chip ${filters.dificultad === null ? 'active' : ''}" data-value="">Todas</button>
            <button class="chip ${filters.dificultad === 'Fácil' ? 'active' : ''}" data-value="Fácil">Fácil</button>
            <button class="chip ${filters.dificultad === 'Media' ? 'active' : ''}" data-value="Media">Media</button>
            <button class="chip ${filters.dificultad === 'Difícil' ? 'active' : ''}" data-value="Difícil">Difícil</button>
          </div>
        </div>
        <div class="filter-group">
          <div class="label">Región</div>
          <div class="chip-row" data-filter-group="region">
            <button class="chip ${filters.region === null ? 'active' : ''}" data-value="">Todas</button>
            ${regiones.map(r => `<button class="chip ${filters.region === r ? 'active' : ''}" data-value="${r}">${r}</button>`).join('')}
          </div>
        </div>
        <button class="btn btn-primary btn-block" id="apply-filters" data-ripple>Aplicar filtros</button>
      </div>
    </div>
  `;
}

function bindFilterSheet(rerender) {
  const sheet = document.getElementById('filter-sheet');
  const openBtn = document.getElementById('open-filters');
  if (!sheet || !openBtn) return;
  openBtn.addEventListener('click', () => sheet.classList.add('open'));
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.classList.remove('open'); });

  sheet.querySelectorAll('[data-filter-group]').forEach(group => {
    const key = group.dataset.filterGroup;
    group.querySelectorAll('.chip').forEach(chip => {
      chip.addEventListener('click', () => {
        group.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        filters[key] = chip.dataset.value || null;
      });
    });
  });

  document.getElementById('apply-filters').addEventListener('click', () => {
    sheet.classList.remove('open');
    rerender();
  });
}

/* ---------------------------------------------------------
   Navegación inferior
--------------------------------------------------------- */
function bindNav(container) {
  container.querySelectorAll('[data-nav]').forEach(node => {
    node.addEventListener('click', (e) => {
      if (e.target.closest('[data-fav-mision],[data-check-mision],[data-toggle-detail],[data-toggle-char]') && node.dataset.nav === undefined) return;
      location.hash = '#/' + node.dataset.nav;
    });
  });
}

function renderBottomNav(parts) {
  let nav = document.getElementById('bottom-nav');
  if (!nav) {
    nav = el(`<nav class="bottom-nav" id="bottom-nav"></nav>`);
    document.body.appendChild(nav);
  }
  const settings = Storage.getSettings();
  const lastGame = settings.lastGame || 'fc3';
  const currentRoute = parts.join('/');
  const items = [
    { icon: 'home', label: 'Inicio', route: 'home' },
    { icon: 'checklist', label: 'Misiones', route: `game/${lastGame}/misiones` },
    { icon: 'map', label: 'Mapa', route: `game/${lastGame}/mapa` },
    { icon: 'trending_up', label: 'Progreso', route: `game/${lastGame}/estadisticas` },
    { icon: 'settings', label: 'Ajustes', route: 'ajustes' },
  ];
  nav.innerHTML = items.map(it => {
    const active = currentRoute === it.route || (it.route === 'home' && parts.length === 0);
    return `<button class="nav-item ${active ? 'active' : ''}" data-nav="${it.route}"><span class="material-symbols-outlined">${it.icon}</span>${it.label}</button>`;
  }).join('');
  bindNav(nav);
}

/* ---------------------------------------------------------
   Helpers
--------------------------------------------------------- */
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
