import {
  animeCharactersResponseSchema,
  animeDetailResponseSchema,
  animeEpisodeDetailResponseSchema,
  animeEpisodeListResponseSchema,
  animeListResponseSchema,
  anilistIdResponseSchema,
  genreListResponseSchema,
  streamInfoResponseSchema,
  streamSourcesResponseSchema,
} from "@/lib/schemas";

export const PRESETS = {
  popular: {
    title: "Most Popular Anime",
    sortBy: "popularity",
    sortDir: "asc",
    type: "",
    status: "",
  },
  newest: {
    title: "Newest Releases",
    sortBy: "start_date",
    sortDir: "desc",
    type: "",
    status: "",
  },
  airing: {
    title: "Currently Airing",
    sortBy: "popularity",
    sortDir: "asc",
    type: "",
    status: "airing",
  },
};

const requestCache = new Map();
const inFlightRequests = new Map();

function getCacheDuration(url) {
  if (url.startsWith("/api/genres")) return 1000 * 60 * 60;
  if (url.startsWith("/api/anilist-id/")) return 1000 * 60 * 30;
  if (url.startsWith("/api/stream/info/")) return 1000 * 60 * 10;
  if (url.startsWith("/api/stream/sources")) return 1000 * 60 * 2;
  if (url.includes("/characters")) return 1000 * 60 * 15;
  if (url.includes("/episodes/")) return 1000 * 60 * 15;
  if (url.includes("/episodes?page=")) return 1000 * 60 * 10;
  if (url.startsWith("/api/anime/")) return 1000 * 60 * 15;
  if (url.startsWith("/api/anime?")) return 1000 * 60 * 2;
  if (url.startsWith("/api/seasons/now")) return 1000 * 60 * 2;
  return 0;
}

function pruneExpiredCache(now = Date.now()) {
  requestCache.forEach((entry, key) => {
    if (!entry || entry.expiresAt <= now) requestCache.delete(key);
  });
}

function createAbortError() {
  const error = new Error("The request was aborted.");
  error.name = "AbortError";
  return error;
}

function shouldRetryStatus(status) {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function shouldUseStaleCache(status) {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function wait(ms) {
  await new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function withAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError());

  return Promise.race([
    promise,
    new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(createAbortError()), { once: true });
    }),
  ]);
}

function parseResponseWithSchema(schema, data, url) {
  if (!schema) return data;

  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;

  console.error("Schema validation failed for", url, parsed.error.flatten());
  throw new Error("Unexpected API response.");
}

export async function fetchJSON(url, { cacheMs = getCacheDuration(url), bustCache = false, schema, signal } = {}) {
  const now = Date.now();
  pruneExpiredCache(now);
  const staleEntry = requestCache.get(url);

  if (!bustCache && cacheMs > 0) {
    if (staleEntry && staleEntry.expiresAt > now) return staleEntry.data;
  }

  if (!bustCache && inFlightRequests.has(url)) {
    return withAbort(inFlightRequests.get(url), signal);
  }

  const request = (async () => {
    let lastError = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok) {
          const error = new Error(data.error || "API error");
          error.status = response.status;
          error.data = data;
          throw error;
        }

        const parsedData = parseResponseWithSchema(schema, data, url);

        if (cacheMs > 0) {
          requestCache.set(url, {
            data: parsedData,
            expiresAt: Date.now() + cacheMs,
          });
        }

        return parsedData;
      } catch (error) {
        lastError = error;
        if (error.name === "AbortError") throw error;

        if (staleEntry?.data && shouldUseStaleCache(error.status)) {
          return staleEntry.data;
        }

        if (!shouldRetryStatus(error.status) || attempt === 2) {
          throw error;
        }

        await wait(700 * (attempt + 1));
      }
    }

    throw lastError;
  })()
    .finally(() => {
      inFlightRequests.delete(url);
    });

  inFlightRequests.set(url, request);
  return withAbort(request, signal);
}

export function fetchGenres(options) {
  return fetchJSON("/api/genres", { ...options, schema: genreListResponseSchema });
}

export function fetchCurrentSeason(options) {
  return fetchJSON("/api/seasons/now?page=1", { ...options, schema: animeListResponseSchema });
}

export function fetchAnimeList(params, options) {
  const search = new URLSearchParams({
    page: String(params.page || 1),
    limit: String(params.limit || 20),
    order_by: params.sortBy || "popularity",
    sort: params.sortDir || "asc",
  });

  if (params.query) search.set("q", params.query);
  if (params.genre) search.set("genres", params.genre);
  if (params.type) search.set("type", params.type);
  if (params.status) search.set("status", params.status);

  return fetchJSON(`/api/anime?${search.toString()}`, { ...options, schema: animeListResponseSchema });
}

export function fetchAnimeDetail(animeId, options) {
  return fetchJSON(`/api/anime/${animeId}`, { ...options, schema: animeDetailResponseSchema });
}

export function fetchAnimeCharacters(animeId, options) {
  return fetchJSON(`/api/anime/${animeId}/characters`, { ...options, schema: animeCharactersResponseSchema });
}

export function fetchAnimeEpisodes(animeId, page = 1, options) {
  return fetchJSON(`/api/anime/${animeId}/episodes?page=${page}`, {
    ...options,
    schema: animeEpisodeListResponseSchema,
  });
}

export function fetchAnimeEpisodeDetail(animeId, episodeId, options) {
  return fetchJSON(`/api/anime/${animeId}/episodes/${episodeId}`, {
    ...options,
    schema: animeEpisodeDetailResponseSchema,
  });
}

export function fetchAnilistId(malId, options) {
  return fetchJSON(`/api/anilist-id/${malId}`, { ...options, schema: anilistIdResponseSchema });
}

export function fetchStreamInfo(anilistId, options) {
  return fetchJSON(`/api/stream/info/${anilistId}`, { ...options, schema: streamInfoResponseSchema });
}

export function fetchStreamSources(episodeId, language, options) {
  return fetchJSON(`/api/stream/sources?id=${encodeURIComponent(episodeId)}&lang=${encodeURIComponent(language)}`, {
    ...options,
    schema: streamSourcesResponseSchema,
  });
}
