import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Play, RefreshCw, Star } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchAnilistId,
  fetchAnimeDetail,
  fetchAnimeEpisodeDetail,
  fetchStreamInfo,
  fetchStreamSources,
} from "@/lib/api";
import { getAnimeImage, getPreferredStreamLanguage, getProxiedStreamUrl } from "@/lib/utils";

function PlayerSkeleton() {
  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-[1.75rem] border border-border/70 bg-background/72 p-4 md:p-5">
        <Skeleton className="aspect-video rounded-[1.25rem]" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4 rounded-[1.75rem] border border-border/70 bg-card/78 p-4 md:p-5">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-24 rounded-full" />
            <Skeleton className="h-10 w-24 rounded-full" />
          </div>
        </div>
        <div className="space-y-4 rounded-[1.75rem] border border-border/70 bg-card/78 p-4 md:p-5">
          <Skeleton className="aspect-[3/4] w-full rounded-[1.5rem]" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      </div>
    </div>
  );
}

export function WatchPage() {
  const { animeId, episodeNumber } = useParams();
  const navigate = useNavigate();

  const [anime, setAnime] = useState(null);
  const [episodeDetail, setEpisodeDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [streamLoading, setStreamLoading] = useState(true);
  const [error, setError] = useState("");
  const [playerState, setPlayerState] = useState({
    label: "",
    sources: [],
    activeIndex: 0,
    headers: null,
    subtitles: [],
  });

  const hlsModulePromiseRef = useRef(null);
  const hlsRef = useRef(null);
  const videoRef = useRef(null);
  const requestRef = useRef(0);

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

  async function loadWatchData() {
    if (!animeId) return;

    const requestId = ++requestRef.current;
    setLoading(true);
    setStreamLoading(true);
    setError("");
    setAnime(null);
    setEpisodeDetail(null);
    setPlayerState({
      label: "",
      sources: [],
      activeIndex: 0,
      headers: null,
      subtitles: [],
    });
    clearPlayback();

    try {
      const animeData = await fetchAnimeDetail(animeId);
      if (requestId !== requestRef.current) return;

      const detail = animeData.data || null;
      setAnime(detail);

      let resolvedEpisodeDetail = null;
      if (episodeNumber) {
        try {
          const episodeData = await fetchAnimeEpisodeDetail(animeId, episodeNumber);
          resolvedEpisodeDetail = episodeData.data || null;
        } catch {
          resolvedEpisodeDetail = {
            mal_id: Number(episodeNumber),
            title: `Episode ${episodeNumber}`,
          };
        }
      }

      if (requestId !== requestRef.current) return;
      setEpisodeDetail(resolvedEpisodeDetail);
      setLoading(false);

      const anilist = await fetchAnilistId(detail.mal_id);
      const resolvedAnilistId = anilist.anilistId;
      if (!resolvedAnilistId) {
        throw new Error("AniList ID not found");
      }

      const streamInfo = await fetchStreamInfo(resolvedAnilistId);
      const providerEpisodes = streamInfo.episodes || [];
      const providerEpisode = episodeNumber
        ? providerEpisodes.find((entry) => String(entry.number) === String(episodeNumber))
        : providerEpisodes[0];

      if (!providerEpisode) {
        throw new Error(episodeNumber ? `Episode ${episodeNumber} not found for playback` : "Movie stream not available");
      }

      const sourceData = await fetchStreamSources(
        providerEpisode.id,
        getPreferredStreamLanguage(providerEpisode),
      );

      if (requestId !== requestRef.current) return;

      const sources = sourceData.sources || [];
      if (!sources.length) {
        throw new Error("No stream sources returned");
      }

      const defaultIndex = sources.findIndex((source) => source.quality === "default");
      const hdIndex = sources.findIndex((source) => source.quality === "1080p");
      const bestIndex = defaultIndex >= 0 ? defaultIndex : hdIndex;

      setPlayerState({
        label: episodeNumber
          ? `Ep ${episodeNumber} — ${resolvedEpisodeDetail?.title || providerEpisode.title || detail.title}`
          : providerEpisode.title || detail.title_english || detail.title,
        sources,
        activeIndex: bestIndex >= 0 ? bestIndex : 0,
        headers: sourceData.headers || null,
        subtitles: sourceData.subtitles || [],
      });
      setStreamLoading(false);
    } catch (watchError) {
      if (requestId !== requestRef.current) return;
      setLoading(false);
      setStreamLoading(false);
      setError(watchError.message || "Failed to load player.");
    }
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    loadWatchData();

    return () => {
      requestRef.current += 1;
      clearPlayback();
    };
  }, [animeId, episodeNumber]);

  useEffect(() => {
    const video = videoRef.current;
    const activeSource = playerState.sources[playerState.activeIndex];

    if (!video || !activeSource?.url) return undefined;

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
  }, [playerState.activeIndex, playerState.headers, playerState.sources, playerState.subtitles]);

  const poster = getAnimeImage(anime || {});
  const title = anime?.title_english || anime?.title || "OnlyAnime";
  const playbackMeta = episodeNumber
    ? `Episode ${episodeNumber}`
    : (anime?.type === "Movie" ? "Movie" : "Special stream");
  const activeSource = playerState.sources[playerState.activeIndex];

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 panel-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              className="rounded-2xl"
              onClick={() => navigate(`/anime/${animeId}`)}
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
                  Player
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
        {loading ? <PlayerSkeleton /> : null}

        {!loading && (
          <>
            <section className="space-y-4 rounded-[1.75rem] border border-border/70 bg-background/72 p-4 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{playbackMeta}</Badge>
                    {anime?.score ? (
                      <Badge variant="warning">
                        <Star className="mr-1 size-3.5 fill-current" />
                        {anime.score.toFixed(1)}
                      </Badge>
                    ) : null}
                  </div>
                  <h1 className="text-2xl font-black tracking-[-0.05em] text-foreground sm:text-3xl">
                    {playerState.label || title}
                  </h1>
                </div>

                <Button className="rounded-2xl" onClick={loadWatchData} variant="outline">
                  <RefreshCw className="size-4" />
                  Reload Player
                </Button>
              </div>

              <div className="overflow-hidden rounded-[1.25rem] border border-border/70 bg-black">
                <div className="aspect-video">
                  {streamLoading ? (
                    <Skeleton className="h-full w-full rounded-none" />
                  ) : (
                    <video className="h-full w-full" controls playsInline ref={videoRef} />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {streamLoading ? (
                  <>
                    <Skeleton className="h-10 w-24 rounded-full" />
                    <Skeleton className="h-10 w-24 rounded-full" />
                  </>
                ) : null}

                {!streamLoading && error ? (
                  <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                    {error}
                  </div>
                ) : null}

                {!streamLoading && !error
                  ? playerState.sources.map((source, index) => (
                      <Button
                        className="rounded-full"
                        key={`${source.url}-${index}`}
                        onClick={() => setPlayerState((current) => ({ ...current, activeIndex: index }))}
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

            <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
              <div className="space-y-4 rounded-[1.75rem] border border-border/70 bg-card/78 p-4 md:p-5">
                <div className="space-y-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Now Watching
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                    {episodeDetail?.title || title}
                  </h2>
                  {episodeDetail?.title_romanji && episodeDetail.title_romanji !== episodeDetail.title ? (
                    <div className="text-sm text-muted-foreground">{episodeDetail.title_romanji}</div>
                  ) : null}
                </div>

                {episodeDetail?.synopsis || anime?.synopsis ? (
                  <p className="text-sm leading-7 text-muted-foreground">
                    {episodeDetail?.synopsis || anime?.synopsis}
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {anime?.type ? <Badge variant="secondary">{anime.type}</Badge> : null}
                  {anime?.status ? <Badge variant="accent">{anime.status}</Badge> : null}
                  {episodeDetail?.aired ? <Badge variant="secondary">{episodeDetail.aired.split("T")[0]}</Badge> : null}
                  {episodeDetail?.score ? <Badge variant="warning">★ {episodeDetail.score}</Badge> : null}
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button className="rounded-2xl" onClick={() => navigate(`/anime/${animeId}`)} variant="outline">
                    <Play className="size-4" />
                    Back To Details
                  </Button>
                </div>
              </div>

              <aside className="space-y-4 rounded-[1.75rem] border border-border/70 bg-card/78 p-4 md:p-5">
                <div className="overflow-hidden rounded-[1.5rem] border border-border/70 bg-background/55">
                  <img
                    alt={title}
                    className="aspect-[3/4] w-full object-cover"
                    src={poster}
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-lg font-semibold text-foreground">{title}</div>
                  <div className="text-sm text-muted-foreground">
                    {episodeNumber ? `Watching episode ${episodeNumber}.` : "Watching movie stream."}
                  </div>
                </div>
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
