const fs = require('fs');
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
const cheerio = require('cheerio');
const { META, ANIME } = require('@consumet/extensions');
const { MegaUp } = require('@consumet/extensions/dist/extractors/megaup');

const animeKai = new ANIME.AnimeKai();
const anilist = new META.Anilist(animeKai);
const megaUp = new MegaUp();
const publicDir = path.join(__dirname, 'public');
const distDir = path.join(__dirname, 'dist');
const staticDir = fs.existsSync(distDir) ? distDir : publicDir;

const app = express();
app.use(cors());
app.use(express.static(staticDir));

const JIKAN = 'https://api.jikan.moe/v4';
const JIKAN_REQUEST_INTERVAL_MS = 450;
const JIKAN_RETRY_LIMIT = 3;
const jikanCache = new Map();
const jikanInFlight = new Map();
let jikanQueue = Promise.resolve();
let lastJikanRequestAt = 0;

// Helper: delay to respect Jikan rate limit (3 req/sec)
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function buildJikanCacheKey(endpoint, params = {}) {
  const search = new URLSearchParams();

  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .sort(([left], [right]) => left.localeCompare(right))
    .forEach(([key, value]) => {
      search.set(key, String(value));
    });

  const query = search.toString();
  return query ? `${endpoint}?${query}` : endpoint;
}

function getJikanCacheTtl(endpoint) {
  if (endpoint === '/genres/anime') return 1000 * 60 * 60 * 12;
  if (endpoint === '/seasons/now') return 1000 * 60 * 5;
  if (endpoint.endsWith('/full')) return 1000 * 60 * 20;
  if (endpoint.includes('/characters')) return 1000 * 60 * 30;
  if (endpoint.includes('/episodes/')) return 1000 * 60 * 20;
  if (endpoint.endsWith('/episodes')) return 1000 * 60 * 15;
  return 1000 * 60 * 3;
}

function parseRetryAfterMs(value) {
  if (!value) return null;

  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000);
  }

  const at = Date.parse(value);
  if (Number.isNaN(at)) return null;
  return Math.max(0, at - Date.now());
}

function queueJikanRequest(task) {
  const scheduled = jikanQueue.then(async () => {
    const wait = Math.max(0, (lastJikanRequestAt + JIKAN_REQUEST_INTERVAL_MS) - Date.now());
    if (wait) await delay(wait);

    try {
      return await task();
    } finally {
      lastJikanRequestAt = Date.now();
    }
  });

  jikanQueue = scheduled.catch(() => {});
  return scheduled;
}

async function fetchJikan(endpoint, { params = {}, ttlMs = getJikanCacheTtl(endpoint) } = {}) {
  const key = buildJikanCacheKey(endpoint, params);
  const now = Date.now();
  const cached = jikanCache.get(key);

  if (cached && cached.expiresAt > now) {
    return { data: cached.data, cacheStatus: 'fresh' };
  }

  if (jikanInFlight.has(key)) {
    return jikanInFlight.get(key);
  }

  const request = queueJikanRequest(async () => {
    let lastError = null;

    for (let attempt = 0; attempt < JIKAN_RETRY_LIMIT; attempt += 1) {
      try {
        const response = await axios.get(`${JIKAN}${endpoint}`, {
          params,
          timeout: 12000,
        });

        jikanCache.set(key, {
          data: response.data,
          expiresAt: Date.now() + ttlMs,
        });

        return {
          data: response.data,
          cacheStatus: cached ? 'refreshed' : 'miss',
        };
      } catch (error) {
        lastError = error;
        const status = error.response?.status;

        if (status === 429 && attempt < JIKAN_RETRY_LIMIT - 1) {
          const retryAfter = parseRetryAfterMs(error.response?.headers?.['retry-after']);
          await delay(retryAfter ?? Math.min(5000, 900 * (attempt + 1)));
          continue;
        }

        if (status >= 500 && status < 600 && attempt < JIKAN_RETRY_LIMIT - 1) {
          await delay(Math.min(4000, 600 * (attempt + 1)));
          continue;
        }

        break;
      }
    }

    if (cached?.data) {
      return {
        data: cached.data,
        cacheStatus: 'stale',
      };
    }

    throw lastError;
  }).finally(() => {
    jikanInFlight.delete(key);
  });

  jikanInFlight.set(key, request);
  return request;
}

function sendJikanJson(res, payload) {
  if (payload.cacheStatus === 'stale') {
    res.set('X-OnlyAnime-Cache', 'stale');
  }

  if (payload.cacheStatus === 'fresh') {
    res.set('X-OnlyAnime-Cache', 'hit');
  }

  return res.json(payload.data);
}

function getProxyHeaders(referer, fallbackUrl) {
  const ref = referer || fallbackUrl || animeKai.baseUrl;
  let origin = animeKai.baseUrl;

  try {
    origin = new URL(ref).origin;
  } catch {
    origin = animeKai.baseUrl;
  }

  return {
    Referer: ref,
    Origin: origin,
    'User-Agent': 'Mozilla/5.0',
  };
}

function buildProxyUrl(url, referer) {
  return `/api/stream/proxy?url=${encodeURIComponent(url)}&referer=${encodeURIComponent(referer || '')}`;
}

function resolveStreamUrl(input, baseUrl) {
  try {
    return new URL(input, baseUrl).toString();
  } catch {
    return input;
  }
}

function rewritePlaylistBody(body, playlistUrl, referer) {
  return body
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();

      if (!trimmed) return line;

      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, uri) => {
          const resolved = resolveStreamUrl(uri, playlistUrl);
          return `URI="${buildProxyUrl(resolved, referer)}"`;
        });
      }

      const resolved = resolveStreamUrl(trimmed, playlistUrl);
      return buildProxyUrl(resolved, referer);
    })
    .join('\n');
}

async function streamToBuffer(stream) {
  const chunks = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks);
}

function isPlaylistResponse(url, contentType = '') {
  return /\.m3u8($|\?)/i.test(url)
    || contentType.includes('application/vnd.apple.mpegurl')
    || contentType.includes('application/x-mpegurl');
}

function setProxyResponseHeaders(res, headers, { preserveLength = true } = {}) {
  const passthroughHeaders = [
    'content-type',
    'content-length',
    'accept-ranges',
    'content-range',
    'cache-control',
    'expires',
    'etag',
    'last-modified',
  ];

  passthroughHeaders.forEach((name) => {
    if (!preserveLength && name === 'content-length') return;
    if (headers[name]) res.set(name, headers[name]);
  });

  res.set('Access-Control-Allow-Origin', '*');
}

function getAnimeKaiLanguageOrder(preferred = 'sub') {
  const fallbackOrder = preferred === 'dub'
    ? ['dub', 'sub', 'softsub']
    : ['sub', 'softsub', 'dub'];

  return [...new Set(fallbackOrder)];
}

async function fetchAnimeKaiServers(episodeId, preferred = 'sub') {
  const token = episodeId.split('$token=')[1];
  if (!token) throw new Error('Invalid episode id');

  const ajaxUrl = `${animeKai.baseUrl}/ajax/links/list?token=${token}&_=${await megaUp.GenerateToken(token)}`;
  const response = await axios.get(ajaxUrl, { headers: animeKai.Headers() });
  const $ = cheerio.load(response.data.result || '');
  const groups = new Map();

  $('.server-items.lang-group').each((_, group) => {
    const groupEl = $(group);
    const language = groupEl.attr('data-id');
    if (!language) return;

    const servers = [];
    groupEl.find('.server').each((__, server) => {
      const serverEl = $(server);
      const id = serverEl.attr('data-lid');
      if (!id) return;

      servers.push({
        id,
        name: serverEl.text().trim() || 'Server',
        language,
      });
    });

    if (servers.length) groups.set(language, servers);
  });

  const orderedLanguages = [
    ...getAnimeKaiLanguageOrder(preferred),
    ...groups.keys(),
  ];

  const orderedServers = [];
  for (const language of orderedLanguages) {
    const servers = groups.get(language);
    if (servers) orderedServers.push(...servers);
  }

  if (!orderedServers.length) {
    throw new Error('No streaming servers available for this title');
  }

  return orderedServers;
}

async function fetchAnimeKaiSources(episodeId, preferred = 'sub') {
  const servers = await fetchAnimeKaiServers(episodeId, preferred);
  let lastError;

  for (const server of servers) {
    try {
      const viewUrl = `${animeKai.baseUrl}/ajax/links/view?id=${server.id}&_=${await megaUp.GenerateToken(server.id)}`;
      const view = await axios.get(viewUrl, { headers: animeKai.Headers() });
      const decoded = await megaUp.DecodeIframeData(view.data.result);
      const sources = await megaUp.extract(new URL(decoded.url));

      return {
        ...sources,
        headers: {
          Referer: decoded.url,
        },
        server: server.name,
        language: server.language,
        download: sources.download || decoded.url.replace('/e/', '/download/'),
      };
    } catch (err) {
      lastError = new Error(`${server.language}:${server.name} - ${err.message}`);
    }
  }

  throw new Error(lastError?.message || 'Failed to resolve stream sources');
}

// Get top / search anime
app.get('/api/anime', async (req, res) => {
  try {
    const { q, genres, page = 1, limit = 20, order_by, sort, type, status } = req.query;
    const params = { page, limit };
    if (q) params.q = q;
    if (genres) params.genres = genres;
    if (order_by) params.order_by = order_by;
    if (sort) params.sort = sort;
    if (type) params.type = type;
    if (status) params.status = status;

    const hasBrowseParams = Boolean(q || genres || order_by || sort || type || status);
    const endpoint = hasBrowseParams ? '/anime' : '/top/anime';
    const response = await fetchJikan(endpoint, { params });
    sendJikanJson(res, response);
  } catch (err) {
    const status = err.response?.status === 429 ? 503 : (err.response?.status || 500);
    res.status(status).json({ error: 'Anime service is busy. Please try again shortly.' });
  }
});

// Get single anime details
app.get('/api/anime/:id', async (req, res) => {
  try {
    const response = await fetchJikan(`/anime/${req.params.id}/full`);
    sendJikanJson(res, response);
  } catch (err) {
    const status = err.response?.status === 429 ? 503 : (err.response?.status || 500);
    res.status(status).json({ error: 'Anime details are temporarily unavailable.' });
  }
});

// Get anime characters
app.get('/api/anime/:id/characters', async (req, res) => {
  try {
    const response = await fetchJikan(`/anime/${req.params.id}/characters`);
    sendJikanJson(res, response);
  } catch (err) {
    const status = err.response?.status === 429 ? 503 : (err.response?.status || 500);
    res.status(status).json({ error: 'Character data is temporarily unavailable.' });
  }
});

// Get episodes list (paginated, 100 per page from Jikan)
app.get('/api/anime/:id/episodes', async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const response = await fetchJikan(`/anime/${req.params.id}/episodes`, { params: { page } });
    sendJikanJson(res, response);
  } catch (err) {
    const status = err.response?.status === 429 ? 503 : (err.response?.status || 500);
    res.status(status).json({ error: 'Episode list is temporarily unavailable.' });
  }
});

// Get single episode detail
app.get('/api/anime/:id/episodes/:ep', async (req, res) => {
  try {
    const response = await fetchJikan(`/anime/${req.params.id}/episodes/${req.params.ep}`);
    sendJikanJson(res, response);
  } catch (err) {
    const status = err.response?.status === 429 ? 503 : (err.response?.status || 500);
    res.status(status).json({ error: 'Episode details are temporarily unavailable.' });
  }
});

// Get genres list
app.get('/api/genres', async (req, res) => {
  try {
    const response = await fetchJikan('/genres/anime');
    sendJikanJson(res, response);
  } catch (err) {
    const status = err.response?.status === 429 ? 503 : (err.response?.status || 500);
    res.status(status).json({ error: 'Genres are temporarily unavailable.' });
  }
});

// Seasonal anime
app.get('/api/seasons/now', async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const response = await fetchJikan('/seasons/now', { params: { page } });
    sendJikanJson(res, response);
  } catch (err) {
    const status = err.response?.status === 429 ? 503 : (err.response?.status || 500);
    res.status(status).json({ error: 'Seasonal anime is temporarily unavailable.' });
  }
});

// Resolve MAL ID → Anilist ID via mal-sync / AniList GraphQL
app.get('/api/anilist-id/:malId', async (req, res) => {
  try {
    const query = `query($malId:Int){Media(idMal:$malId,type:ANIME){id}}`;
    const r = await axios.post('https://graphql.anilist.co', {
      query,
      variables: { malId: parseInt(req.params.malId) },
    }, { headers: { 'Content-Type': 'application/json' } });
    const id = r.data?.data?.Media?.id;
    if (!id) return res.status(404).json({ error: 'Not found on Anilist' });
    res.json({ anilistId: id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Streaming (via Consumet → Anilist + AnimeKai) ─────────────────

// Get episode list by Anilist ID (MAL ID works too via Anilist mapping)
// Returns episodes array with streaming IDs
app.get('/api/stream/info/:id', async (req, res) => {
  try {
    const info = await anilist.fetchAnimeInfo(req.params.id);
    res.json({
      episodes: info.episodes || [],
      totalEpisodes: info.totalEpisodes || 0,
      type: info.type || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// HLS sources + subtitles for a consumet episode ID
app.get('/api/stream/sources', async (req, res) => {
  try {
    if (!req.query.id) {
      return res.status(400).json({ error: 'Missing episode id' });
    }

    const preferred = req.query.lang === 'dub' ? 'dub' : 'sub';
    const sources = await fetchAnimeKaiSources(String(req.query.id), preferred);
    res.json(sources);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Proxy playlists and media to bypass CORS/hotlink protection
app.get('/api/stream/proxy', async (req, res) => {
  try {
    const url = String(req.query.url || '');
    const referer = String(req.query.referer || '');

    if (!url) {
      return res.status(400).json({ error: 'Missing stream url' });
    }

    const response = await axios.get(url, {
      responseType: 'stream',
      validateStatus: () => true,
      headers: {
        ...getProxyHeaders(referer, url),
        ...(req.headers.range ? { Range: req.headers.range } : {}),
      },
    });

    if (response.status >= 400) {
      const errorBody = await streamToBuffer(response.data);
      return res
        .status(response.status)
        .type(response.headers['content-type'] || 'text/plain')
        .send(errorBody);
    }

    const contentType = response.headers['content-type'] || '';
    if (isPlaylistResponse(url, contentType)) {
      const playlist = await streamToBuffer(response.data);
      const rewritten = rewritePlaylistBody(
        playlist.toString('utf8'),
        url,
        referer || url
      );

      res.status(response.status);
      setProxyResponseHeaders(res, response.headers, { preserveLength: false });
      res.type(contentType || 'application/vnd.apple.mpegurl');
      return res.send(rewritten);
    }

    res.status(response.status);
    setProxyResponseHeaders(res, response.headers);
    response.data.pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Catch-all → serve frontend
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(staticDir, 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`\nOnlyAnime running at http://localhost:${PORT}\n`));
