import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, Play, Star } from "lucide-react";
import { useDispatch } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchAnilistId,
  fetchAnimeCharacters,
  fetchAnimeDetail,
  fetchAnimeEpisodeDetail,
  fetchAnimeEpisodes,
  fetchStreamInfo,
  fetchStreamSources,
} from "@/lib/api";
import {
  getAnimeImage,
  getPageNumbers,
  getPreferredStreamLanguage,
  getProxiedStreamUrl,
  normalizeTrailerUrl,
} from "@/lib/utils";
import { recordRecentAnime } from "@/store/recent-slice";

function DetailSkeleton() {
  return (
    <div className="space-y-5 rounded-[2rem] border border-border/70 bg-card/78 p-4 sm:p-5 lg:p-7">
      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-5 xl:grid-cols-[220px_minmax(0,1fr)]">
        <Skeleton className="aspect-[3/4] w-full rounded-[1.75rem]" />
        <div className="space-y-4">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-5 w-1/3" />
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton className="h-20 rounded-2xl" key={index} />
            ))}
          </div>
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      </div>
      <Skeleton className="aspect-video rounded-[1.75rem]" />
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border/70 bg-background/55 p-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-2 break-words text-base font-semibold text-foreground">{value}</div>
    </div>
  );
}

function PlayerPanel({ onClose, onSelectSource, playerState, videoRef }) {
  const activeSource = playerState.sources[playerState.activeIndex];

  return (
    <section className="space-y-4 rounded-[1.75rem] border border-border/70 bg-background/72 p-4 md:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Now Playing
          </div>
          <div className="mt-1 text-lg font-semibold text-foreground">{playerState.label}</div>
        </div>
        <Button onClick={onClose} size="sm" variant="outline">
          Close Player
        </Button>
      </div>

      <div className="overflow-hidden rounded-[1.25rem] border border-border/70 bg-black">
        <div className="aspect-video">
          <video className="h-full w-full" controls playsInline ref={videoRef} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {playerState.loading ? <div className="text-sm text-muted-foreground">Searching stream...</div> : null}
        {playerState.error ? <div className="text-sm text-red-300">{playerState.error}</div> : null}
        {!playerState.loading && !playerState.error
          ? playerState.sources.map((source, index) => (
              <Button
                className="rounded-full"
                key={`${source.url}-${index}`}
                onClick={() => onSelectSource(index)}
                size="sm"
                variant={index === playerState.activeIndex ? "default" : "outline"}
              >
                {source.quality || `Source ${index + 1}`}
              </Button>
            ))
          : null}
        {activeSource?.url ? (
          <a
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/18"
            href={getProxiedStreamUrl(activeSource.url, playerState.headers?.Referer)}
            rel="noreferrer"
            target="_blank"
          >
            Open Stream
            <ExternalLink className="size-4" />
          </a>
        ) : null}
      </div>
    </section>
  );
}

export function AnimeDetailPage() {
  const { animeId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [anime, setAnime] = useState(null);
  const [characters, setCharacters] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [episodesPage, setEpisodesPage] = useState(1);
  const [episodes, setEpisodes] = useState([]);
  const [episodesMeta, setEpisodesMeta] = useState({ totalPages: 1, totalEpisodes: 0 });
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [selectedEpisode, setSelectedEpisode] = useState(null);
  const [episodeDetail, setEpisodeDetail] = useState(null);
  const [episodeDetailLoading, setEpisodeDetailLoading] = useState(false);
  const [anilistId, setAnilistId] = useState(null);
  const [playerState, setPlayerState] = useState({
    visible: false,
    loading: false,
    label: "",
    sources: [],
    activeIndex: 0,
    headers: null,
    subtitles: [],
    error: "",
  });

  const detailRequestRef = useRef(0);
  const episodeListRequestRef = useRef(0);
  const episodeFocusRequestRef = useRef(0);
  const anilistPromiseRef = useRef(null);
  const hlsModulePromiseRef = useRef(null);
  const hlsRef = useRef(null);
  const videoRef = useRef(null);
  const playerRef = useRef(null);
  const episodesSectionRef = useRef(null);
  const episodeFocusCardRef = useRef(null);

  const hasEpisodeList = anime?.type === "TV" || (anime?.episodes ?? 0) > 1;
  const hasWatchOption = Boolean(anime?.episodes) || ["Movie", "OVA", "ONA", "Special"].includes(anime?.type || "");
  const isSingleWatch = hasWatchOption && !hasEpisodeList;
  const relatedEntries = (anime?.relations || [])
    .flatMap((relation) =>
      (relation.entry || []).map((entry) => ({
        malId: entry.mal_id,
        title: entry.name,
        relation: relation.relation,
      })),
    )
    .filter((entry) => entry.malId && entry.title)
    .slice(0, 8);

  function openWatchRoute(nextEpisodeNumber = null) {
    navigate(nextEpisodeNumber ? `/anime/${animeId}/watch/${nextEpisodeNumber}` : `/anime/${animeId}/watch`);
  }

  function focusEpisodesSection() {
    window.requestAnimationFrame(() => {
      episodesSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function focusEpisodeCard() {
    window.requestAnimationFrame(() => {
      episodeFocusCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  function clearPlayback() {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const video = videoRef.current;
    if (!video) return;

    video.pause();
    video.removeAttribute("src");
    video.querySelectorAll("track").forEach((track) => track.remove());
    video.load();
  }

  function closePlayer() {
    clearPlayback();
    setPlayerState((current) => ({
      ...current,
      visible: false,
      loading: false,
      sources: [],
      activeIndex: 0,
      subtitles: [],
      error: "",
    }));
  }

  function syncTextTracks(video, subtitles, referer) {
    video.querySelectorAll("track").forEach((track) => track.remove());

    subtitles
      .filter((track) => ["captions", "subtitles"].includes(track.kind))
      .forEach((track, index) => {
        const element = document.createElement("track");
        element.kind = "subtitles";
        element.label = track.lang || `Subtitle ${index + 1}`;
        element.srclang = (track.lang || `sub${index + 1}`).slice(0, 2).toLowerCase();
        element.src = getProxiedStreamUrl(track.url, referer);
        element.default = index === 0;
        video.appendChild(element);
      });
  }

  async function ensureAnilistId() {
    if (anilistId) return anilistId;
    if (!anime?.mal_id) throw new Error("Anime not loaded");

    if (!anilistPromiseRef.current) {
      anilistPromiseRef.current = fetchAnilistId(anime.mal_id)
        .then((data) => {
          const resolved = data.anilistId || null;
          setAnilistId(resolved);
          return resolved;
        })
        .catch(() => null);
    }

    const resolved = await anilistPromiseRef.current;
    if (!resolved) throw new Error("AniList ID not found");
    return resolved;
  }

  async function ensureStreamEpisodes() {
    const resolvedAnilistId = await ensureAnilistId();
    const data = await fetchStreamInfo(resolvedAnilistId);
    return data.episodes || [];
  }

  async function playProviderEpisode(episode, label, language = "sub") {
    setPlayerState({
      visible: true,
      loading: true,
      label,
      sources: [],
      activeIndex: 0,
      headers: null,
      subtitles: [],
      error: "",
    });

    window.requestAnimationFrame(() => {
      playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    try {
      const data = await fetchStreamSources(episode.id, language);
      const sources = data.sources || [];
      if (!sources.length) throw new Error("No stream sources returned");

      const defaultIndex = sources.findIndex((source) => source.quality === "default");
      const hdIndex = sources.findIndex((source) => source.quality === "1080p");
      const bestIndex = defaultIndex >= 0 ? defaultIndex : hdIndex;

      setPlayerState({
        visible: true,
        loading: false,
        label,
        sources,
        activeIndex: bestIndex >= 0 ? bestIndex : 0,
        headers: data.headers || null,
        subtitles: data.subtitles || [],
        error: "",
      });
    } catch (playbackError) {
      setPlayerState({
        visible: true,
        loading: false,
        label,
        sources: [],
        activeIndex: 0,
        headers: null,
        subtitles: [],
        error: playbackError.message,
      });
    }
  }

  async function handlePlayEpisode(episodeNumber, title) {
    const providerEpisodes = await ensureStreamEpisodes();
    const providerEpisode = providerEpisodes.find((entry) => entry.number == episodeNumber);

    if (!providerEpisode) {
      throw new Error(`Episode ${episodeNumber} not found on streaming provider`);
    }

    await playProviderEpisode(
      providerEpisode,
      `Ep ${episodeNumber} — ${title}`,
      getPreferredStreamLanguage(providerEpisode),
    );
  }

  async function handlePlayMovie() {
    const providerEpisodes = await ensureStreamEpisodes();
    const providerEpisode = providerEpisodes[0];

    if (!providerEpisode) {
      throw new Error("No stream available for this title");
    }

    await playProviderEpisode(
      providerEpisode,
      providerEpisode.title || anime?.title_english || anime?.title || "Now Playing",
      getPreferredStreamLanguage(providerEpisode),
    );
  }

  useEffect(() => {
    return () => {
      clearPlayback();
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [animeId]);

  useEffect(() => {
    if (!animeId) return undefined;

    const requestId = ++detailRequestRef.current;
    const controller = new AbortController();

    setLoading(true);
    setError("");
    setAnime(null);
    setCharacters([]);
    setSynopsisExpanded(false);
    setEpisodesPage(1);
    setEpisodes([]);
    setEpisodesMeta({ totalPages: 1, totalEpisodes: 0 });
    setSelectedEpisode(null);
    setEpisodeDetail(null);
    setAnilistId(null);
    anilistPromiseRef.current = null;
    closePlayer();

    Promise.all([
      fetchAnimeDetail(animeId, { signal: controller.signal }),
      fetchAnimeCharacters(animeId, { signal: controller.signal }),
    ])
      .then(([animeData, characterData]) => {
        if (requestId !== detailRequestRef.current) return;
        setAnime(animeData.data || null);
        setCharacters((characterData.data || []).slice(0, 10));

        const detail = animeData.data;
        dispatch(recordRecentAnime({
          malId: detail.mal_id,
          title: detail.title_english || detail.title,
          poster: getAnimeImage(detail),
          type: detail.type || null,
          status: detail.status || null,
          score: detail.score ?? null,
        }));
      })
      .catch((requestError) => {
        if (requestError.name === "AbortError") return;
        if (requestId !== detailRequestRef.current) return;
        setError(requestError.message || "Failed to load details.");
      })
      .finally(() => {
        if (requestId === detailRequestRef.current) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [animeId, dispatch]);

  useEffect(() => {
    if (!anime?.mal_id) return;

    anilistPromiseRef.current = fetchAnilistId(anime.mal_id)
      .then((data) => {
        const resolved = data.anilistId || null;
        setAnilistId(resolved);
        return resolved;
      })
      .catch(() => null);
  }, [anime?.mal_id]);

  useEffect(() => {
    if (!anime?.mal_id || !hasEpisodeList) return undefined;

    const requestId = ++episodeListRequestRef.current;
    setEpisodesLoading(true);

    fetchAnimeEpisodes(anime.mal_id, episodesPage)
      .then((data) => {
        if (requestId !== episodeListRequestRef.current) return;

        const items = data.data || [];
        const pagination = data.pagination || {};

        setEpisodes(items);
        setEpisodesMeta({
          totalPages: pagination.last_visible_page || 1,
          totalEpisodes: pagination.items?.total || 0,
        });
        setSelectedEpisode((current) => {
          if (!items.length) return null;
          const matched = items.find((episode) => episode.mal_id === current?.mal_id);
          return matched || items[0];
        });
      })
      .catch(() => {
        if (requestId !== episodeListRequestRef.current) return;
        setEpisodes([]);
      })
      .finally(() => {
        if (requestId === episodeListRequestRef.current) {
          setEpisodesLoading(false);
        }
      });

    return () => {
      episodeListRequestRef.current += 1;
    };
  }, [anime?.mal_id, episodesPage, hasEpisodeList]);

  useEffect(() => {
    if (!anime?.mal_id || !selectedEpisode?.mal_id) return undefined;

    const requestId = ++episodeFocusRequestRef.current;
    setEpisodeDetailLoading(true);

    fetchAnimeEpisodeDetail(anime.mal_id, selectedEpisode.mal_id)
      .then((data) => {
        if (requestId !== episodeFocusRequestRef.current) return;
        setEpisodeDetail({ ...selectedEpisode, ...(data.data || {}) });
      })
      .catch(() => {
        if (requestId !== episodeFocusRequestRef.current) return;
        setEpisodeDetail(selectedEpisode);
      })
      .finally(() => {
        if (requestId === episodeFocusRequestRef.current) {
          setEpisodeDetailLoading(false);
        }
      });

    return () => {
      episodeFocusRequestRef.current += 1;
    };
  }, [anime?.mal_id, selectedEpisode?.mal_id]);

  useEffect(() => {
    const video = videoRef.current;
    const activeSource = playerState.sources[playerState.activeIndex];

    if (!playerState.visible || !video || !activeSource?.url) return undefined;

    clearPlayback();
    syncTextTracks(video, playerState.subtitles, playerState.headers?.Referer);

    const proxiedUrl = getProxiedStreamUrl(activeSource.url, playerState.headers?.Referer);
    const isHlsSource = activeSource.isM3U8 || /\.m3u8($|\?)/i.test(activeSource.url);
    let cancelled = false;

    async function attachSource() {
      if (isHlsSource && !video.canPlayType("application/vnd.apple.mpegurl")) {
        if (!hlsModulePromiseRef.current) {
          hlsModulePromiseRef.current = import("hls.js");
        }

        const { default: Hls } = await hlsModulePromiseRef.current;
        if (cancelled) return;

        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: false });
          hlsRef.current = hls;
          hls.loadSource(proxiedUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            video.play().catch(() => {});
          });
          return;
        }
      }

      video.src = proxiedUrl;
      video.load();
      if (!cancelled) {
        video.play().catch(() => {});
      }
    }

    attachSource().catch(() => {});

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [playerState.activeIndex, playerState.headers, playerState.sources, playerState.subtitles, playerState.visible]);

  const poster = getAnimeImage(anime || {});
  const trailer = normalizeTrailerUrl(anime?.trailer?.embed_url);
  const englishTitle = anime?.title_english && anime?.title_english !== anime?.title ? anime.title_english : "";
  const synopsis = anime?.synopsis || "No synopsis available.";
  const genres = anime?.genres || [];
  const pages = getPageNumbers(episodesPage, episodesMeta.totalPages);

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 panel-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              className="rounded-2xl"
              onClick={() => {
                if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  navigate("/");
                }
              }}
              variant="outline"
            >
              <ArrowLeft className="size-4" />
              Back
            </Button>

            <Link className="flex min-w-0 items-center gap-3" to="/">
              <img
                alt="OnlyAnime icon"
                className="size-11 rounded-2xl shadow-lg shadow-primary/15"
                height="44"
                src="/icon.svg"
                width="44"
              />
              <div className="min-w-0">
                <div className="truncate text-base font-black tracking-[-0.05em] text-foreground sm:text-lg">OnlyAnime</div>
                <div className="truncate text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:text-xs">
                  Detail View
                </div>
              </div>
            </Link>
          </div>

          <div className="w-[128px] shrink-0 sm:w-[140px]">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 pb-12 pt-4 sm:gap-8 sm:px-6 sm:pt-5 lg:px-8">
        {loading ? <DetailSkeleton /> : null}

        {!loading && error ? (
          <div className="rounded-[1.75rem] border border-red-500/20 bg-red-500/10 p-5 text-red-200">
            {error}
          </div>
        ) : null}

        {!loading && !error && anime ? (
          <div className="space-y-5 rounded-[2rem] border border-border/70 bg-card/78 p-4 sm:p-5 lg:space-y-6 lg:p-7">
            <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-5 xl:grid-cols-[220px_minmax(0,1fr)]">
              <div className="space-y-3 sm:space-y-4">
                <div className="mx-auto w-full max-w-[200px] overflow-hidden rounded-[1.5rem] border border-border/70 bg-background/55 sm:max-w-[220px] lg:max-w-none lg:rounded-[1.75rem]">
                  <img
                    alt={anime.title}
                    className="aspect-[3/4] w-full object-cover"
                    src={poster}
                  />
                </div>

                {trailer && isSingleWatch ? (
                  <div className="overflow-hidden rounded-[1.35rem] border border-border/70 bg-black sm:rounded-[1.5rem]">
                    <div className="aspect-video">
                      <iframe
                        allow="encrypted-media"
                        allowFullScreen
                        className="h-full w-full border-0"
                        src={trailer}
                        title={`${anime.title} trailer`}
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="min-w-0 space-y-4 sm:space-y-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {anime.type ? <Badge variant="secondary">{anime.type}</Badge> : null}
                    {anime.status ? <Badge variant="accent">{anime.status}</Badge> : null}
                    {anime.score ? (
                      <Badge variant="warning">
                        <Star className="mr-1 size-3.5 fill-current" />
                        {anime.score.toFixed(1)}
                      </Badge>
                    ) : null}
                  </div>

                  <div>
                    <h1 className="text-2xl font-black tracking-[-0.05em] text-foreground sm:text-3xl lg:text-4xl">
                      {anime.title}
                    </h1>
                    {englishTitle ? (
                      <p className="mt-2 text-sm text-muted-foreground sm:text-base">{englishTitle}</p>
                    ) : null}
                  </div>

                  {isSingleWatch ? (
                    <div className="pt-1">
                      <Button
                        className="w-full rounded-2xl sm:w-auto"
                        onClick={() => openWatchRoute()}
                        size="lg"
                      >
                        <Play className="size-4 fill-current" />
                        Watch {anime.type === "Movie" ? "Movie" : "Now"}
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Episodes" value={anime.episodes ?? "?"} />
                  <StatCard label="Popularity" value={anime.popularity ? `#${anime.popularity}` : "—"} />
                  <StatCard label="Rating" value={anime.rating ? anime.rating.split(" ")[0] : "—"} />
                  <StatCard label="Duration" value={(anime.duration || "—").replace(" per ep", "")} />
                </div>

                <div className="space-y-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Synopsis
                  </div>
                  <div className={`text-sm leading-6 text-muted-foreground sm:leading-7 ${synopsisExpanded ? "" : "line-clamp-3"}`}>
                    {synopsis}
                  </div>
                  {synopsis.length > 220 ? (
                    <Button onClick={() => setSynopsisExpanded((current) => !current)} size="sm" variant="outline">
                      {synopsisExpanded ? "Show less" : "See more"}
                    </Button>
                  ) : null}
                </div>

                <div className="space-y-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Genres
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {genres.map((genre) => (
                      <Badge className="normal-case tracking-normal" key={genre.mal_id} variant="secondary">
                        {genre.name}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 xl:grid-cols-2">
                  <div className="rounded-[1.5rem] border border-border/70 bg-background/55 p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      Studios
                    </div>
                    <div className="mt-2 text-sm leading-6 text-muted-foreground">
                      {(anime.studios || []).map((studio) => studio.name).join(", ") || "—"}
                    </div>
                  </div>
                  <div className="rounded-[1.5rem] border border-border/70 bg-background/55 p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      Aired
                    </div>
                    <div className="mt-2 text-sm leading-6 text-muted-foreground">{anime.aired?.string || "—"}</div>
                  </div>
                </div>
              </div>
            </div>

            {playerState.visible ? (
              <div ref={playerRef}>
                <PlayerPanel
                  onClose={closePlayer}
                  onSelectSource={(index) => setPlayerState((current) => ({ ...current, activeIndex: index }))}
                  playerState={playerState}
                  videoRef={videoRef}
                />
              </div>
            ) : null}

            {hasEpisodeList ? (
              <section className="space-y-4 rounded-[1.5rem] border border-border/70 bg-card/72 p-4 sm:space-y-5 sm:rounded-[1.75rem] md:p-5" ref={episodesSectionRef}>
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      Episodes
                    </div>
                    <div className="mt-1 text-sm text-muted-foreground">
                      {episodesMeta.totalEpisodes ? `${episodesMeta.totalEpisodes} total episodes` : "Episode list"}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {episodesPage > 1 ? (
                      <Button onClick={() => {
                        setEpisodesPage((current) => current - 1);
                        focusEpisodesSection();
                      }} size="sm" variant="outline">
                        <ChevronLeft className="size-4" />
                        Prev
                      </Button>
                    ) : null}
                    {episodesPage < episodesMeta.totalPages ? (
                      <Button onClick={() => {
                        setEpisodesPage((current) => current + 1);
                        focusEpisodesSection();
                      }} size="sm" variant="outline">
                        Next
                        <ChevronRight className="size-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>

                {episodesLoading ? (
                  <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
                    {Array.from({ length: 12 }, (_, index) => (
                      <Skeleton className="h-12 rounded-2xl sm:h-14" key={index} />
                    ))}
                  </div>
                ) : (
                  <ScrollArea className="w-full whitespace-nowrap">
                    <div className="flex gap-3 pb-4">
                      {episodes.map((episode) => (
                        <button
                          className={`min-w-12 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition sm:min-w-14 sm:px-4 sm:py-3 ${
                            episode.mal_id === selectedEpisode?.mal_id
                              ? "border-primary/40 bg-primary text-white"
                              : "border-border/70 bg-background/55 text-foreground hover:border-primary/20 hover:bg-background/75"
                          }`}
                          key={episode.mal_id}
                          onClick={() => {
                            setSelectedEpisode(episode);
                            focusEpisodeCard();
                          }}
                          type="button"
                        >
                          {episode.mal_id}
                        </button>
                      ))}
                    </div>
                  </ScrollArea>
                )}

                <div className="flex flex-wrap gap-2">
                  {pages.map((page, index) =>
                    page === "…" ? (
                      <span className="px-2 py-2 text-xs text-muted-foreground sm:px-3 sm:text-sm" key={`ellipsis-${index}`}>
                        {page}
                      </span>
                    ) : (
                      <Button
                        className="min-w-9 rounded-xl px-3"
                        key={page}
                        onClick={() => {
                          setEpisodesPage(page);
                          focusEpisodesSection();
                        }}
                        size="sm"
                        variant={page === episodesPage ? "default" : "outline"}
                      >
                        {page}
                      </Button>
                    ),
                  )}
                </div>

                <Separator />

                {episodeDetailLoading || !episodeDetail ? (
                  <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 rounded-[1.35rem] border border-border/70 bg-background/55 p-3.5 sm:grid-cols-[104px_minmax(0,1fr)] sm:gap-4 sm:rounded-[1.5rem] sm:p-4 lg:grid-cols-[160px_minmax(0,1fr)] lg:gap-5" ref={episodeFocusCardRef}>
                    <Skeleton className="h-24 w-[84px] rounded-[1rem] sm:h-32 sm:w-[104px] lg:h-auto lg:w-full lg:aspect-[3/4] lg:rounded-[1.25rem]" />
                    <div className="min-w-0 space-y-3">
                      <Skeleton className="h-5 w-24" />
                      <Skeleton className="h-7 w-2/3 sm:h-8" />
                      <Skeleton className="h-5 w-1/3" />
                      <Skeleton className="h-5 w-full" />
                      <Skeleton className="h-5 w-full" />
                      <Skeleton className="h-10 w-full sm:w-40" />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 rounded-[1.35rem] border border-border/70 bg-background/55 p-3.5 sm:grid-cols-[104px_minmax(0,1fr)] sm:gap-4 sm:rounded-[1.5rem] sm:p-4 lg:grid-cols-[160px_minmax(0,1fr)] lg:gap-5" ref={episodeFocusCardRef}>
                    <img
                      alt={anime.title}
                      className="h-24 w-[84px] rounded-[1rem] object-cover sm:h-32 sm:w-[104px] lg:h-auto lg:w-full lg:aspect-[3/4] lg:rounded-[1.25rem]"
                      src={poster}
                    />
                    <div className="min-w-0 space-y-3 sm:space-y-4">
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-orange-200">
                          Episode {selectedEpisode?.mal_id}
                        </div>
                        <div className="line-clamp-2 text-base font-bold tracking-tight text-foreground sm:text-xl lg:text-2xl">
                          {episodeDetail.title || `Episode ${selectedEpisode?.mal_id}`}
                        </div>
                        {episodeDetail.title_romanji && episodeDetail.title_romanji !== episodeDetail.title ? (
                          <div className="line-clamp-1 text-sm text-muted-foreground">{episodeDetail.title_romanji}</div>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        {episodeDetail.aired ? <Badge variant="secondary">{episodeDetail.aired.split("T")[0]}</Badge> : null}
                        {episodeDetail.score ? <Badge variant="warning">★ {episodeDetail.score}</Badge> : null}
                        {episodeDetail.filler ? <Badge variant="accent">Filler</Badge> : null}
                        {episodeDetail.recap ? <Badge variant="secondary">Recap</Badge> : null}
                      </div>

                      <div className="line-clamp-3 text-sm leading-6 text-muted-foreground">
                        {episodeDetail.synopsis || "No episode synopsis available yet."}
                      </div>

                      <Button
                        className="w-full rounded-2xl sm:w-auto"
                        onClick={() => openWatchRoute(selectedEpisode?.mal_id)}
                        size="lg"
                      >
                        <Play className="size-4 fill-current" />
                        Watch Episode {selectedEpisode?.mal_id}
                      </Button>
                    </div>
                  </div>
                )}
              </section>
            ) : null}

            {relatedEntries.length ? (
              <section className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Similar Titles
                </div>
                <div className="flex flex-wrap gap-3">
                  {relatedEntries.map((entry) => (
                    <button
                      className="rounded-2xl border border-border/70 bg-background/55 px-4 py-3 text-left transition hover:border-primary/30 hover:bg-background/80"
                      key={`${entry.malId}-${entry.title}`}
                      onClick={() => navigate(`/anime/${entry.malId}`)}
                      type="button"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-orange-200">
                        {entry.relation}
                      </div>
                      <div className="mt-1 text-sm font-semibold text-foreground">{entry.title}</div>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {characters.length ? (
              <section className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Characters
                </div>
                <ScrollArea className="w-full whitespace-nowrap">
                  <div className="flex gap-3 pb-4">
                    {characters.map((entry) => (
                      <div
                        className="w-36 overflow-hidden rounded-[1.5rem] border border-border/70 bg-background/55"
                        key={entry.character.mal_id}
                      >
                        <img
                          alt={entry.character.name}
                          className="aspect-[3/4] w-full object-cover"
                          src={entry.character.images?.jpg?.image_url || ""}
                        />
                        <div className="p-3 text-sm font-medium text-foreground">
                          {entry.character.name}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </section>
            ) : null}

            {trailer && !isSingleWatch ? (
              <section className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Trailer
                </div>
                <div className="overflow-hidden rounded-[1.75rem] border border-border/70 bg-black">
                  <div className="aspect-video">
                    <iframe
                      allow="encrypted-media"
                      allowFullScreen
                      className="h-full w-full border-0"
                      src={trailer}
                      title={`${anime.title} trailer`}
                    />
                  </div>
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
