/* ── State ── */
const PRESETS = {
  popular: {
    title: 'Most Popular Anime',
    sortBy: 'popularity',
    sortDir: 'asc',
    type: '',
    status: '',
  },
  newest: {
    title: 'Newest Releases',
    sortBy: 'start_date',
    sortDir: 'desc',
    type: '',
    status: '',
  },
  airing: {
    title: 'Currently Airing',
    sortBy: 'popularity',
    sortDir: 'asc',
    type: '',
    status: 'airing',
  },
  top: {
    title: 'Top Rated Anime',
    sortBy: 'score',
    sortDir: 'desc',
    type: '',
    status: '',
  },
  movies: {
    title: 'Popular Anime Movies',
    sortBy: 'popularity',
    sortDir: 'asc',
    type: 'movie',
    status: '',
  },
  upcoming: {
    title: 'Upcoming Anime',
    sortBy: 'popularity',
    sortDir: 'asc',
    type: '',
    status: 'upcoming',
  },
};

const state = {
  tab: 'popular',
  page: 1,
  totalPages: 1,
  query: '',
  genre: '',
  type: '',
  status: '',
  sortBy: 'popularity',
  sortDir: 'asc',
  loading: false,
};

const heroState = {
  slides: [],
  index: 0,
  timer: null,
};

const requestCache = new Map();
const inFlightRequests = new Map();
let animeListRequestId = 0;
let modalRequestId = 0;
let animeListAbortController = null;
let modalAbortController = null;

// Per-modal episode state
const epState = {
  animeId: null,
  malId: null,
  animeTitle: '',
  animeImage: '',
  anilistId: null,
  anilistIdPromise: null,
  page: 1,
  totalPages: 1,
  totalEpisodes: 0,
  selectedEpisode: null,
  streamEpisodesPromise: null,
  listRequestId: 0,
  focusRequestId: 0,
};

/* ── DOM refs ── */
const animeGrid     = document.getElementById('animeGrid');
const loadingEl     = document.getElementById('loading');
const emptyEl       = document.getElementById('empty');
const pagination    = document.getElementById('pagination');
const resultCount   = document.getElementById('resultCount');
const sectionTitle  = document.getElementById('sectionTitle');
const heroOpenBtn   = document.getElementById('heroOpenBtn');
const heroPrevBtn   = document.getElementById('heroPrevBtn');
const heroNextBtn   = document.getElementById('heroNextBtn');
const heroDots      = document.getElementById('heroDots');
const heroSlider    = document.getElementById('heroSlider');
const spotlightPoster = document.getElementById('spotlightPoster');
const spotlightType = document.getElementById('spotlightType');
const spotlightScore = document.getElementById('spotlightScore');
const spotlightTitle = document.getElementById('spotlightTitle');
const spotlightSynopsis = document.getElementById('spotlightSynopsis');
const spotlightMeta = document.getElementById('spotlightMeta');
const searchInput   = document.getElementById('searchInput');
const genreFilter   = document.getElementById('genreFilter');
const typeFilter    = document.getElementById('typeFilter');
const statusFilter  = document.getElementById('statusFilter');
const sortByEl      = document.getElementById('sortBy');
const sortDirEl     = document.getElementById('sortDir');
const modalBackdrop = document.getElementById('modalBackdrop');
const modalContent  = document.getElementById('modalContent');
const modalClose    = document.getElementById('modalClose');

/* ── Init ── */
async function init() {
  renderGridSkeleton();
  loadGenres();
  bindEvents();
  syncFilterControls();
  updatePresetUI();
  updateBrowseHeading();
  fetchAnime();
}

/* ── Events ── */
function bindEvents() {
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.tab));
  });

  document.getElementById('searchBtn').addEventListener('click', doSearch);
  searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

  heroOpenBtn?.addEventListener('click', () => {
    const slide = heroState.slides[heroState.index];
    if (slide?.mal_id) openModal(slide.mal_id);
  });
  heroPrevBtn?.addEventListener('click', () => stepHeroSlide(-1));
  heroNextBtn?.addEventListener('click', () => stepHeroSlide(1));

  genreFilter.addEventListener('change',  () => { state.genre  = genreFilter.value;  state.tab = 'custom'; state.page = 1; updatePresetUI(); updateBrowseHeading(); fetchAnime(); });
  typeFilter.addEventListener('change',   () => { state.type   = typeFilter.value;   state.tab = 'custom'; state.page = 1; updatePresetUI(); updateBrowseHeading(); fetchAnime(); });
  statusFilter.addEventListener('change', () => { state.status = statusFilter.value; state.tab = 'custom'; state.page = 1; updatePresetUI(); updateBrowseHeading(); fetchAnime(); });
  sortByEl.addEventListener('change',     () => {
    state.sortBy = sortByEl.value;
    state.tab = 'custom';
    state.page = 1;
    updatePresetUI();
    updateBrowseHeading();
    fetchAnime();
  });
  sortDirEl.addEventListener('change',    () => {
    state.sortDir = sortDirEl.value;
    state.tab = 'custom';
    state.page = 1;
    updatePresetUI();
    updateBrowseHeading();
    fetchAnime();
  });

  modalClose.addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', e => { if (e.target === modalBackdrop) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
}

function applyPreset(preset) {
  const config = PRESETS[preset];
  if (!config) return;

  state.tab = preset;
  state.page = 1;
  state.query = '';
  state.genre = '';
  state.type = config.type;
  state.status = config.status;
  state.sortBy = config.sortBy;
  state.sortDir = config.sortDir;

  searchInput.value = '';
  syncFilterControls();
  updatePresetUI();
  updateBrowseHeading();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  fetchAnime();
}

function syncFilterControls() {
  genreFilter.value = state.genre;
  typeFilter.value = state.type;
  statusFilter.value = state.status;
  sortByEl.value = state.sortBy;
  sortDirEl.value = state.sortDir;
}

function updatePresetUI() {
  document.querySelectorAll('.tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === state.tab);
  });
}

function updateBrowseHeading() {
  if (!sectionTitle) return;

  if (state.query) {
    sectionTitle.textContent = `Search Results for "${state.query}"`;
    return;
  }

  sectionTitle.textContent = PRESETS[state.tab]?.title || 'Custom Browse';
}

function getCacheDuration(url) {
  if (url.startsWith('/api/genres')) return 1000 * 60 * 60;
  if (url.startsWith('/api/anilist-id/')) return 1000 * 60 * 30;
  if (url.startsWith('/api/stream/info/')) return 1000 * 60 * 10;
  if (url.includes('/characters')) return 1000 * 60 * 15;
  if (url.includes('/episodes/')) return 1000 * 60 * 15;
  if (url.includes('/episodes?page=')) return 1000 * 60 * 10;
  if (url.startsWith('/api/anime/')) return 1000 * 60 * 15;
  if (url.startsWith('/api/anime?')) return 1000 * 60 * 2;
  if (url.startsWith('/api/seasons/now')) return 1000 * 60 * 2;
  return 0;
}

function pruneExpiredCache(now = Date.now()) {
  requestCache.forEach((entry, key) => {
    if (!entry || entry.expiresAt <= now) requestCache.delete(key);
  });
}

async function fetchJSON(url, { cacheMs = getCacheDuration(url), bustCache = false, signal } = {}) {
  const now = Date.now();
  pruneExpiredCache(now);

  if (!bustCache && cacheMs > 0) {
    const cached = requestCache.get(url);
    if (cached && cached.expiresAt > now) return cached.data;
  }

  if (!bustCache && inFlightRequests.has(url)) {
    return inFlightRequests.get(url);
  }

  const request = fetch(url, { signal })
    .then(async (res) => {
      const data = await res.json();
      if (!res.ok) {
        const error = new Error(data.error || 'API error');
        error.status = res.status;
        error.data = data;
        throw error;
      }

      if (cacheMs > 0) {
        requestCache.set(url, {
          data,
          expiresAt: Date.now() + cacheMs,
        });
      }

      return data;
    })
    .finally(() => {
      inFlightRequests.delete(url);
    });

  inFlightRequests.set(url, request);
  return request;
}

function renderGridSkeleton(count = 12) {
  emptyEl.style.display = 'none';
  animeGrid.innerHTML = Array.from({ length: count }, () => `
    <div class="card skeleton-card">
      <div class="card-img skeleton-block"></div>
      <div class="card-body">
        <div class="skeleton-line skeleton-line-title"></div>
        <div class="skeleton-line skeleton-line-sub"></div>
        <div class="skeleton-badges">
          <span class="skeleton-pill"></span>
          <span class="skeleton-pill"></span>
        </div>
      </div>
    </div>`).join('');
}

function renderModalSkeleton() {
  modalContent.innerHTML = `
    <div class="modal-inner">
      <div class="modal-header">
        <div class="modal-poster skeleton-block"></div>
        <div class="modal-info">
          <div class="skeleton-line skeleton-line-large"></div>
          <div class="skeleton-line skeleton-line-sub"></div>
          <div class="skeleton-badges">
            <span class="skeleton-pill"></span>
            <span class="skeleton-pill"></span>
            <span class="skeleton-pill"></span>
          </div>
          <div class="stat-grid">
            <div class="stat-item skeleton-stat"></div>
            <div class="stat-item skeleton-stat"></div>
            <div class="stat-item skeleton-stat"></div>
            <div class="stat-item skeleton-stat"></div>
          </div>
          <div class="skeleton-line skeleton-line-sub"></div>
        </div>
      </div>
      <div class="skeleton-panel"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line skeleton-line-short"></div>
    </div>`;
}

function renderEpisodeSkeleton(container) {
  container.innerHTML = `
    <div class="ep-page-info">Loading episodes...</div>
    <div class="ep-strip">
      ${Array.from({ length: 12 }, () => `<div class="ep-chip skeleton-chip"></div>`).join('')}
    </div>
    <div class="episode-focus">
      <div class="episode-focus-card">
        <div class="episode-focus-poster skeleton-block"></div>
        <div class="episode-focus-copy">
          <div class="skeleton-line skeleton-line-sub"></div>
          <div class="skeleton-line skeleton-line-large"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line skeleton-line-short"></div>
        </div>
      </div>
    </div>`;
}

function truncateText(text, limit = 170) {
  if (!text) return 'No description available yet.';
  return text.length > limit ? `${text.slice(0, limit).trim()}...` : text;
}

function normalizeTrailerUrl(url) {
  if (!url) return '';

  try {
    const normalized = new URL(url);
    normalized.searchParams.set('autoplay', '0');
    return normalized.toString();
  } catch {
    return url.replace('autoplay=1', 'autoplay=0');
  }
}

function resetHeroTimer() {
  if (heroState.timer) clearInterval(heroState.timer);
  heroState.timer = null;

  if (heroState.slides.length > 1) {
    heroState.timer = setInterval(() => stepHeroSlide(1), 5000);
  }
}

function renderHeroDots() {
  if (!heroDots) return;
  heroDots.innerHTML = '';

  heroState.slides.forEach((_, index) => {
    const dot = document.createElement('button');
    dot.className = `hero-dot${index === heroState.index ? ' active' : ''}`;
    dot.type = 'button';
    dot.setAttribute('aria-label', `Go to slide ${index + 1}`);
    dot.addEventListener('click', () => {
      heroState.index = index;
      renderHeroSlide();
      resetHeroTimer();
    });
    heroDots.appendChild(dot);
  });
}

function renderHeroSlide() {
  const slide = heroState.slides[heroState.index];
  if (!slide) return;

  const image = slide.images?.jpg?.large_image_url || slide.images?.jpg?.image_url || '';
  const meta = [
    slide.popularity ? `Popular #${slide.popularity}` : '',
    slide.type || '',
    slide.year || slide.aired?.prop?.from?.year || '',
  ].filter(Boolean);

  if (spotlightPoster) spotlightPoster.src = image;
  if (spotlightPoster) spotlightPoster.alt = slide.title || 'Popular anime poster';
  if (heroSlider) heroSlider.classList.remove('is-loading');
  if (spotlightType) spotlightType.textContent = slide.type || 'Anime';
  if (spotlightScore) spotlightScore.textContent = slide.score ? `★ ${slide.score.toFixed(1)}` : 'No score';
  if (spotlightTitle) spotlightTitle.textContent = slide.title_english || slide.title || 'Featured anime';
  if (spotlightSynopsis) spotlightSynopsis.textContent = truncateText(slide.synopsis);
  if (spotlightMeta) {
    spotlightMeta.innerHTML = meta.map(item => `<span>${esc(String(item))}</span>`).join('');
  }

  renderHeroDots();
}

function setHeroSlides(items) {
  heroState.slides = items.slice(0, 5);
  heroState.index = 0;
  renderHeroSlide();
  resetHeroTimer();
}

function stepHeroSlide(direction) {
  if (!heroState.slides.length) return;
  heroState.index = (heroState.index + direction + heroState.slides.length) % heroState.slides.length;
  renderHeroSlide();
  resetHeroTimer();
}

function doSearch() {
  state.query = searchInput.value.trim();
  state.tab = state.query ? 'custom' : state.tab;
  state.page = 1;
  updatePresetUI();
  updateBrowseHeading();
  fetchAnime();
}

/* ── Fetch anime list ── */
async function fetchAnime() {
  const requestId = ++animeListRequestId;
  if (animeListAbortController) animeListAbortController.abort();
  animeListAbortController = new AbortController();
  const currentAbortController = animeListAbortController;
  state.loading = true;
  showLoading(true);
  renderGridSkeleton();
  if (heroSlider && !heroState.slides.length) heroSlider.classList.add('is-loading');

  try {
    const params = new URLSearchParams({ page: state.page, limit: 20 });
    if (state.query) params.set('q', state.query);
    if (state.genre)  params.set('genres', state.genre);
    if (state.type)   params.set('type', state.type);
    if (state.status) params.set('status', state.status);
    params.set('order_by', state.sortBy);
    params.set('sort', state.sortDir);

    const data = await fetchJSON(`/api/anime?${params}`, {
      signal: currentAbortController.signal,
    });
    if (requestId !== animeListRequestId) return;

    const items      = data.data || [];
    const pg         = data.pagination || {};
    state.totalPages = pg.last_visible_page || 1;
    const total      = pg.items?.total;

    renderGrid(items);
    if (!state.query && (state.tab === 'popular' || state.tab === 'custom')) {
      setHeroSlides(items);
    }
    renderPagination();
    resultCount.textContent = total !== undefined
      ? `${total.toLocaleString()} titles`
      : `${items.length.toLocaleString()} titles`;
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (requestId !== animeListRequestId) return;
    showLoading(false);
    if (heroSlider) heroSlider.classList.remove('is-loading');
    animeGrid.innerHTML = `<p style="color:var(--red);grid-column:1/-1;padding:40px 0;text-align:center">Error: ${err.message}</p>`;
  } finally {
    if (animeListAbortController === currentAbortController) {
      animeListAbortController = null;
    }
    if (requestId === animeListRequestId) {
      state.loading = false;
      showLoading(false);
    }
  }
}

/* ── Render grid ── */
function renderGrid(items) {
  animeGrid.innerHTML = '';
  emptyEl.style.display = items.length ? 'none' : 'block';

  items.forEach(anime => {
    const card  = document.createElement('div');
    card.className = 'card';
    const img   = anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || '';
    const score = anime.score ? anime.score.toFixed(1) : '—';
    const popularity = anime.popularity ? `#${anime.popularity}` : '';
    const type  = anime.type  || '';
    const year  = anime.year || anime.aired?.prop?.from?.year || '';
    const status = anime.status || '';

    card.innerHTML = `
      <img class="card-img" src="${img}" alt="${esc(anime.title)}" loading="lazy" />
      <div class="card-body">
        <div class="card-title">${esc(anime.title)}</div>
        <div class="card-subline">
          ${year ? `<span>${year}</span>` : ''}
          ${status ? `<span>${esc(status)}</span>` : ''}
        </div>
        <div class="card-meta">
          ${popularity ? `<span class="badge pop">Popular ${popularity}</span>` : ''}
          ${score !== '—' ? `<span class="badge score">&#9733; ${score}</span>` : ''}
          ${type  ? `<span class="badge type">${type}</span>` : ''}
        </div>
      </div>`;

    card.addEventListener('click', () => openModal(anime.mal_id));
    animeGrid.appendChild(card);
  });
}

/* ── Pagination (main grid) ── */
function renderPagination() {
  pagination.innerHTML = '';
  const cur = state.page, total = state.totalPages;
  if (total <= 1) return;
  const pages = getPageNumbers(cur, total);
  if (cur > 1) addPageBtn('← Prev', cur - 1);
  pages.forEach(p => {
    if (p === '…') {
      const el = document.createElement('span');
      el.textContent = '…';
      el.style.cssText = 'padding:8px 4px;color:var(--text3);font-size:.875rem';
      pagination.appendChild(el);
    } else {
      addPageBtn(p, p, p === cur);
    }
  });
  if (cur < total) addPageBtn('Next →', cur + 1);
}

function getPageNumbers(cur, total) {
  const delta = 2, range = [];
  for (let i = Math.max(2, cur - delta); i <= Math.min(total - 1, cur + delta); i++) range.push(i);
  const pages = [1];
  if (range[0] > 2) pages.push('…');
  pages.push(...range);
  if (range[range.length - 1] < total - 1) pages.push('…');
  if (total > 1) pages.push(total);
  return pages;
}

function addPageBtn(label, page, active = false) {
  const btn = document.createElement('button');
  btn.className = 'page-btn' + (active ? ' active' : '');
  btn.textContent = label;
  btn.addEventListener('click', () => {
    state.page = page;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    fetchAnime();
  });
  pagination.appendChild(btn);
}

/* ════════════════════════════════
   MODAL
════════════════════════════════ */
async function openModal(id) {
  if (modalAbortController) modalAbortController.abort();
  modalAbortController = new AbortController();
  const currentAbortController = modalAbortController;
  modalBackdrop.classList.add('open');
  renderModalSkeleton();
  epState.animeId = id;
  epState.page    = 1;
  const currentModalRequest = ++modalRequestId;

  try {
    const [animeData, charData] = await Promise.all([
      fetchJSON(`/api/anime/${id}`, { signal: currentAbortController.signal }),
      fetchJSON(`/api/anime/${id}/characters`, { signal: currentAbortController.signal }),
    ]);
    if (currentModalRequest !== modalRequestId) return;
    const a     = animeData.data;
    const chars = (charData.data || []).slice(0, 12);
    renderModal(a, chars);
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (currentModalRequest === modalRequestId) {
      modalContent.innerHTML = `<div class="modal-inner"><p style="color:var(--red)">Failed to load details.</p></div>`;
    }
  } finally {
    if (modalAbortController === currentAbortController) {
      modalAbortController = null;
    }
  }
}

function renderModal(a, chars) {
  const score      = a.score      ? `&#9733; ${a.score.toFixed(1)}` : '—';
  const rank       = a.rank       ? `#${a.rank}`  : '—';
  const popularity = a.popularity ? `#${a.popularity}` : '—';
  const totalEp    = a.episodes   ?? '?';
  const duration   = a.duration   || '—';
  const aired      = a.aired?.string || '—';
  const rating     = a.rating     || '—';
  const studios    = (a.studios || []).map(s => s.name).join(', ') || '—';
  const genres     = (a.genres   || []).map(g => `<span class="genre-tag">${esc(g.name)}</span>`).join('');
  const synopsis   = a.synopsis   || 'No synopsis available.';
  const trailer    = normalizeTrailerUrl(a.trailer?.embed_url);
  const engTitle   = a.title_english && a.title_english !== a.title ? a.title_english : '';
  const img        = a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || '';
  const relatedEntries = (a.relations || [])
    .flatMap(rel => (rel.entry || []).map(entry => ({
      mal_id: entry.mal_id,
      title: entry.name,
      relation: rel.relation,
    })))
    .filter(entry => entry.mal_id && entry.title)
    .slice(0, 8);
  const hasEpisodeList = a.type === 'TV' || (a.episodes && a.episodes > 1);
  const hasWatchOption = Boolean(a.episodes) || ['Movie', 'OVA', 'ONA', 'Special'].includes(a.type || '');
  const isSingleWatch = hasWatchOption && !hasEpisodeList;
  epState.malId      = a.mal_id;
  epState.animeTitle = a.title_english || a.title;
  epState.animeImage = img;
  epState.anilistId  = null; // resolve async below
  epState.anilistIdPromise = null;
  epState.selectedEpisode = null;
  epState.streamEpisodesPromise = null;
  epState.listRequestId = 0;
  epState.focusRequestId = 0;

  // Resolve MAL → Anilist ID in background (needed for streaming)
  const modalMalId = a.mal_id;
  epState.anilistIdPromise = fetchJSON(`/api/anilist-id/${a.mal_id}`)
    .then((data) => {
      if (epState.malId === modalMalId && data.anilistId) {
        epState.anilistId = data.anilistId;
      }
      return data.anilistId;
    })
    .catch(() => null);

  const charHTML = chars.length ? `
    <div class="section-title">Characters</div>
    <div class="char-grid">
      ${chars.map(c => `
        <div class="char-card">
          <img class="char-img" src="${c.character.images?.jpg?.image_url || ''}" alt="${esc(c.character.name)}" loading="lazy"/>
          <div class="char-name">${esc(c.character.name)}</div>
        </div>`).join('')}
    </div>` : '';

  const featuredTrailerHTML = trailer && isSingleWatch ? `
    <div class="section-title">Trailer</div>
    <div class="trailer-wrap trailer-priority"><iframe src="${trailer}" allowfullscreen allow="encrypted-media"></iframe></div>` : '';

  const trailerHTML = trailer && !isSingleWatch ? `
    <div class="section-title">Trailer</div>
    <div class="trailer-wrap"><iframe src="${trailer}" allowfullscreen allow="encrypted-media"></iframe></div>` : '';

  const synopsisHTML = `
    <div class="section-title">Synopsis</div>
    <div class="synopsis synopsis-clamped" id="synopsisText">${esc(synopsis)}</div>
    ${synopsis.length > 220 ? `<button class="see-more-btn" id="synopsisToggleBtn" type="button">See more</button>` : ''}`;

  const relatedHTML = relatedEntries.length ? `
    <div class="section-title">Similar Titles</div>
    <div class="related-list">
      ${relatedEntries.map(item => `
        <button class="related-btn" type="button" data-related-id="${item.mal_id}">
          <span class="related-btn-tag">${esc(item.relation)}</span>
          <span>${esc(item.title)}</span>
        </button>`).join('')}
    </div>` : '';

  const singleWatchHTML = isSingleWatch ? `
    <div class="section-title" style="margin-top:24px">Watch</div>
    <div class="single-watch">
      <button class="watch-main-btn" id="watchSingleBtn">&#9654; Watch ${a.type === 'Movie' ? 'Movie' : 'Now'}</button>
      <div class="single-watch-note">Uses the streaming provider's direct source for this title.</div>
    </div>` : '';

  const episodesSection = hasWatchOption ? `
    <div id="playerSection" style="display:none">
      <div class="section-title" style="margin-top:24px">
        Now Playing — <span id="playerLabel"></span>
        <button class="player-close-btn" onclick="closePlayer()">&#x2715; Close Player</button>
      </div>
      <div class="player-wrap">
        <video id="playerVideo" controls playsinline></video>
      </div>
      <div class="player-sources" id="playerSources"></div>
    </div>

    ${singleWatchHTML}

    ${hasEpisodeList ? `
      <div class="section-title" style="margin-top:24px">
        Episodes
        <span class="ep-total-badge">${totalEp} total</span>
      </div>
      <div id="epContainer">
        <div class="loading"><div class="spinner"></div><p>Loading episodes...</p></div>
      </div>` : ''}` : '';

  modalContent.innerHTML = `
    <div class="modal-inner">
      <div class="modal-header">
        <img class="modal-poster" src="${img}" alt="${esc(a.title)}" />
        <div class="modal-info">
          <h2>${esc(a.title)}</h2>
          ${engTitle ? `<div class="eng-title">${esc(engTitle)}</div>` : ''}
          <div class="modal-badges">
            <span class="badge score">${score}</span>
            <span class="badge rank">Rank ${rank}</span>
            ${a.type   ? `<span class="badge type">${a.type}</span>` : ''}
            ${a.status ? `<span class="badge">${a.status}</span>`     : ''}
          </div>
          <div class="stat-grid">
            <div class="stat-item"><div class="stat-label">Episodes</div><div class="stat-value">${totalEp}</div></div>
            <div class="stat-item"><div class="stat-label">Duration</div><div class="stat-value">${duration.replace(' per ep','')}</div></div>
            <div class="stat-item"><div class="stat-label">Popularity</div><div class="stat-value">${popularity}</div></div>
            <div class="stat-item"><div class="stat-label">Rating</div><div class="stat-value">${rating.split(' ')[0]}</div></div>
          </div>
          <div class="section-title">Studios</div>
          <div class="studios">${studios}</div>
        </div>
      </div>

      ${featuredTrailerHTML}
      ${genres ? `<div class="section-title">Genres</div><div class="genre-tags">${genres}</div>` : ''}
      <div class="section-title">Aired</div>
      <div class="studios">${aired}</div>
      ${synopsisHTML}

      ${episodesSection}
      ${relatedHTML}
      ${charHTML}
      ${trailerHTML}
    </div>`;

  if (hasEpisodeList) loadEpisodes(epState.animeId, 1);
  if (isSingleWatch) {
    document.getElementById('watchSingleBtn')?.addEventListener('click', () => {
      playSingleTitle().catch(showPlaybackError);
    });
  }
  document.getElementById('synopsisToggleBtn')?.addEventListener('click', toggleSynopsis);
  document.querySelectorAll('.related-btn').forEach(btn => {
    btn.addEventListener('click', () => openModal(btn.dataset.relatedId));
  });
}

/* ── Episodes ── */
async function loadEpisodes(id, page) {
  const requestId = ++epState.listRequestId;
  epState.page = page;
  const container = document.getElementById('epContainer');
  if (!container) return;
  renderEpisodeSkeleton(container);

  try {
    const data = await fetchJSON(`/api/anime/${id}/episodes?page=${page}`);
    if (requestId !== epState.listRequestId || epState.animeId !== id) return;
    const eps  = data.data || [];
    const pg   = data.pagination || {};
    epState.totalPages    = pg.last_visible_page || 1;
    epState.totalEpisodes = pg.items?.total || 0;

    if (!eps.length) {
      container.innerHTML = `<p style="color:var(--text2);padding:12px 0">No episode data available.</p>`;
      return;
    }

    const pageInfo = `Page ${page} of ${epState.totalPages} · showing episodes ${eps[0].mal_id}–${eps[eps.length-1].mal_id}`;

    container.innerHTML = `
      <div class="ep-page-info">${pageInfo}</div>
      <div class="ep-strip" id="epList"></div>
      <div class="episode-focus" id="episodeFocus">
        <div class="loading"><div class="spinner"></div><p>Loading episode details...</p></div>
      </div>
      <div class="ep-pagination" id="epPagination"></div>`;

    const epList = document.getElementById('epList');
    eps.forEach(ep => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ep-chip';
      chip.dataset.ep = ep.mal_id;
      chip.innerHTML = `<span class="ep-chip-number">${ep.mal_id}</span>`;
      chip.addEventListener('click', () => showEpisodeFocus(id, ep));
      epList.appendChild(chip);
    });

    showEpisodeFocus(id, eps[0]);
    renderEpPagination(id);
  } catch (err) {
    if (requestId !== epState.listRequestId || epState.animeId !== id) return;
    container.innerHTML = `<p style="color:var(--red);padding:12px 0">Failed to load episodes: ${err.message}</p>`;
  }
}

function renderEpPagination(id) {
  const epPagination = document.getElementById('epPagination');
  if (!epPagination) return;
  epPagination.innerHTML = '';
  const cur = epState.page, total = epState.totalPages;
  if (total <= 1) return;

  const addBtn = (label, pg, active = false) => {
    const btn = document.createElement('button');
    btn.className = 'page-btn ep-page-btn' + (active ? ' active' : '');
    btn.textContent = label;
    btn.addEventListener('click', () => {
      // scroll to episodes section
      document.getElementById('epContainer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      loadEpisodes(id, pg);
    });
    epPagination.appendChild(btn);
  };

  const pages = getPageNumbers(cur, total);
  if (cur > 1) addBtn('← Prev', cur - 1);
  pages.forEach(p => {
    if (p === '…') {
      const el = document.createElement('span');
      el.textContent = '…';
      el.style.cssText = 'padding:6px 4px;color:var(--text3);font-size:.8rem';
      epPagination.appendChild(el);
    } else {
      addBtn(p, p, p === cur);
    }
  });
  if (cur < total) addBtn('Next →', cur + 1);
}

/* ── Video Player (HLS via Consumet/Gogoanime) ── */

// Cache: MAL ID → provider episodes
const streamCache = {};
let hlsInstance = null;

async function ensureAnilistId() {
  if (epState.anilistId) return epState.anilistId;
  if (!epState.anilistIdPromise) throw new Error('AniList ID not available');

  const anilistId = await epState.anilistIdPromise;
  if (!anilistId) throw new Error('AniList ID not found');
  epState.anilistId = anilistId;
  return anilistId;
}

async function ensureStreamEpisodes() {
  if (epState.malId && streamCache[epState.malId]) return streamCache[epState.malId];
  if (epState.streamEpisodesPromise) return epState.streamEpisodesPromise;

  const currentMalId = epState.malId;
  epState.streamEpisodesPromise = (async () => {
    const anilistId = await ensureAnilistId();
    const infoData = await fetchJSON(`/api/stream/info/${anilistId}`);
    const episodes = infoData.episodes || [];
    if (currentMalId && epState.malId === currentMalId) {
      streamCache[currentMalId] = episodes;
    }
    return episodes;
  })();

  try {
    return await epState.streamEpisodesPromise;
  } finally {
    epState.streamEpisodesPromise = null;
  }
}

function getPreferredStreamLanguage(episode) {
  return episode?.isSubbed === false && episode?.isDubbed ? 'dub' : 'sub';
}

function getProxiedStreamUrl(url, referer) {
  return `/api/stream/proxy?url=${encodeURIComponent(url)}&referer=${encodeURIComponent(referer || '')}`;
}

function syncTextTracks(videoEl, subtitles, referer) {
  videoEl.querySelectorAll('track').forEach(track => track.remove());

  subtitles
    .filter(track => ['captions', 'subtitles'].includes(track.kind))
    .forEach((track, index) => {
      const el = document.createElement('track');
      el.kind = 'subtitles';
      el.label = track.lang || `Subtitle ${index + 1}`;
      el.srclang = (track.lang || `sub${index + 1}`).slice(0, 2).toLowerCase();
      el.src = getProxiedStreamUrl(track.url, referer);
      el.default = index === 0;
      videoEl.appendChild(el);
    });
}

function setPlayerActiveEpisode(epNum) {
  document.querySelectorAll('.ep-chip').forEach(r => r.classList.remove('ep-playing'));
  document.querySelectorAll('.ep-chip').forEach(r => {
    if (r.dataset.ep == epNum) r.classList.add('ep-playing');
  });
}

function toggleSynopsis() {
  const synopsisText = document.getElementById('synopsisText');
  const synopsisToggle = document.getElementById('synopsisToggleBtn');
  if (!synopsisText || !synopsisToggle) return;

  synopsisText.classList.toggle('synopsis-clamped');
  synopsisToggle.textContent = synopsisText.classList.contains('synopsis-clamped') ? 'See more' : 'See less';
}

async function showEpisodeFocus(animeId, episode) {
  const focusRequestId = ++epState.focusRequestId;
  const focus = document.getElementById('episodeFocus');
  if (!focus) return;

  epState.selectedEpisode = episode.mal_id;
  document.querySelectorAll('.ep-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.ep == episode.mal_id);
  });

  focus.innerHTML = `<div class="loading"><div class="spinner"></div><p>Loading episode details...</p></div>`;

  let detail = episode;
  try {
    const data = await fetchJSON(`/api/anime/${animeId}/episodes/${episode.mal_id}`);
    if (data.data) detail = { ...episode, ...data.data };
  } catch {}

  if (focusRequestId !== epState.focusRequestId || epState.selectedEpisode !== episode.mal_id) return;

  const aired = detail.aired ? detail.aired.split('T')[0] : '';
  const score = detail.score ? `&#9733; ${detail.score}` : '';
  const filler = detail.filler ? '<span class="ep-tag filler">Filler</span>' : '';
  const recap = detail.recap ? '<span class="ep-tag recap">Recap</span>' : '';
  const synopsis = detail.synopsis || 'No episode synopsis available yet.';
  const title = detail.title || `Episode ${episode.mal_id}`;
  const subTitle = detail.title_romanji && detail.title_romanji !== detail.title
    ? `<div class="episode-focus-sub">${esc(detail.title_romanji)}</div>`
    : '';

  focus.innerHTML = `
    <div class="episode-focus-card">
      <img class="episode-focus-poster" src="${epState.animeImage}" alt="${esc(epState.animeTitle)}" />
      <div class="episode-focus-copy">
        <div class="episode-focus-overline">Episode ${episode.mal_id}</div>
        <div class="episode-focus-title">${esc(title)}</div>
        ${subTitle}
        <div class="episode-focus-meta">
          ${aired ? `<span class="ep-aired">${aired}</span>` : ''}
          ${score ? `<span class="ep-score">${score}</span>` : ''}
          ${filler}${recap}
        </div>
        <div class="episode-focus-synopsis">${esc(synopsis)}</div>
        <button class="episode-focus-watch" type="button">&#9654; Watch Episode ${episode.mal_id}</button>
      </div>
    </div>`;

  focus.querySelector('.episode-focus-watch')?.addEventListener('click', () => {
    playEpisode(epState.malId, episode.mal_id, title).catch(showPlaybackError);
  });
}

function showPlaybackError(err) {
  const playerSection = document.getElementById('playerSection');
  const playerSources = document.getElementById('playerSources');
  if (playerSection) playerSection.style.display = 'block';
  if (playerSources) {
    playerSources.innerHTML = `<span style="color:var(--red);font-size:.82rem">&#9888; ${err.message}</span>`;
  }
}

async function playEpisode(malId, epNum, epTitle) {
  const episodes = await ensureStreamEpisodes();
  const episode = episodes.find(e => e.number == epNum);
  if (!episode) throw new Error(`Episode ${epNum} not found on streaming provider`);

  setPlayerActiveEpisode(epNum);
  await playProviderEpisode(episode, `Ep ${epNum} — ${epTitle}`, getPreferredStreamLanguage(episode));
}

async function playSingleTitle() {
  const episodes = await ensureStreamEpisodes();
  const episode = episodes[0];
  if (!episode) throw new Error('No stream available for this title');

  await playProviderEpisode(
    episode,
    episode.title || epState.animeTitle || 'Now Playing',
    getPreferredStreamLanguage(episode)
  );
}

async function playProviderEpisode(episode, label, language = 'sub') {
  const playerSection = document.getElementById('playerSection');
  const playerLabel   = document.getElementById('playerLabel');
  const playerSources = document.getElementById('playerSources');
  const playerVideo   = document.getElementById('playerVideo');
  if (!playerSection || !playerVideo) return;

  playerSection.style.display = 'block';
  playerLabel.textContent = label;
  playerSources.innerHTML = `<span style="color:var(--text3);font-size:.8rem">Searching stream...</span>`;
  playerSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

  try {
    const srcData = await fetchJSON(`/api/stream/sources?id=${encodeURIComponent(episode.id)}&lang=${encodeURIComponent(language)}`, {
      cacheMs: 1000 * 60 * 2,
    });
    const sources = srcData.sources || [];
    if (!sources.length) throw new Error('No stream sources returned');

    const best = sources.find(s => s.quality === 'default') ||
                 sources.find(s => s.quality === '1080p')   ||
                 sources[0];

    renderSourceButtons(sources, srcData.headers, best, srcData.subtitles || []);
    playSource(best, srcData.headers?.Referer, playerVideo, srcData.subtitles || []);

  } catch (err) {
    playerSources.innerHTML = `<span style="color:var(--red);font-size:.82rem">&#9888; ${err.message}</span>`;
  }
}

function renderSourceButtons(sources, headers, active, subtitles) {
  const playerSources = document.getElementById('playerSources');
  const playerVideo   = document.getElementById('playerVideo');
  playerSources.innerHTML = '';

  sources.forEach((s, index) => {
    const btn = document.createElement('button');
    btn.className = 'src-btn' + (s === active ? ' active' : '');
    btn.textContent = s.quality || (s.isM3U8 ? `Stream ${index + 1}` : `Video ${index + 1}`);
    btn.addEventListener('click', () => {
      playerSources.querySelectorAll('.src-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      playSource(s, headers?.Referer, playerVideo, subtitles);
    });
    playerSources.appendChild(btn);
  });
}

function playSource(source, referer, videoEl, subtitles = []) {
  if (hlsInstance) { hlsInstance.destroy(); hlsInstance = null; }
  videoEl.pause();
  videoEl.removeAttribute('src');
  syncTextTracks(videoEl, subtitles, referer);

  const proxied = getProxiedStreamUrl(source.url, referer);
  const isHls = source.isM3U8 || /\.m3u8($|\?)/i.test(source.url);

  if (isHls && window.Hls && Hls.isSupported()) {
    hlsInstance = new Hls({ enableWorker: false });
    hlsInstance.loadSource(proxied);
    hlsInstance.attachMedia(videoEl);
    hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => videoEl.play().catch(() => {}));
  } else if (isHls && videoEl.canPlayType('application/vnd.apple.mpegurl')) {
    videoEl.src = proxied;
    videoEl.load();
    videoEl.play().catch(() => {});
  } else {
    videoEl.src = proxied;
    videoEl.load();
    videoEl.play().catch(() => {});
  }
}

function closePlayer() {
  const playerSection = document.getElementById('playerSection');
  const playerVideo   = document.getElementById('playerVideo');
  if (hlsInstance) { hlsInstance.destroy(); hlsInstance = null; }
  if (playerVideo)  {
    playerVideo.pause();
    playerVideo.removeAttribute('src');
    playerVideo.querySelectorAll('track').forEach(track => track.remove());
    playerVideo.load();
  }
  if (playerSection) playerSection.style.display = 'none';
  document.querySelectorAll('.ep-chip').forEach(chip => chip.classList.remove('ep-playing'));
}

function closeModal() {
  if (modalAbortController) {
    modalAbortController.abort();
    modalAbortController = null;
  }
  modalRequestId += 1;
  closePlayer();
  modalBackdrop.classList.remove('open');
  modalContent.innerHTML = '';
  epState.animeId = null;
  epState.malId   = null;
  epState.animeImage = '';
  epState.anilistId = null;
  epState.anilistIdPromise = null;
  epState.selectedEpisode = null;
  epState.streamEpisodesPromise = null;
  epState.listRequestId = 0;
  epState.focusRequestId = 0;
}

/* ── Genres ── */
async function loadGenres() {
  try {
    const data = await fetchJSON('/api/genres');
    (data.data || []).forEach(g => {
      const opt = document.createElement('option');
      opt.value = g.mal_id;
      opt.textContent = g.name;
      genreFilter.appendChild(opt);
    });
  } catch {}
}

/* ── Helpers ── */
function showLoading(show) {
  loadingEl.style.display  = 'none';
  animeGrid.style.display  = 'grid';
  pagination.style.display = show ? 'none'  : 'flex';
}

function esc(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ── Boot ── */
init();
