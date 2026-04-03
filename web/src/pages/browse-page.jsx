import { startTransition, useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { AnimeCard } from "@/components/anime-card";
import { HeroCarousel } from "@/components/hero-carousel";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PRESETS, fetchAnimeList, fetchCurrentSeason, fetchGenres } from "@/lib/api";
import { getPageNumbers } from "@/lib/utils";
import {
  applyPreset,
  setGenre,
  setPage,
  setScrollPosition,
  setSearchDraft,
  setSortBy,
  setSortDir,
  setStatus,
  setType,
  submitSearch,
} from "@/store/browse-slice";

const typeOptions = [
  { label: "All Types", value: "all" },
  { label: "TV", value: "tv" },
  { label: "Movie", value: "movie" },
  { label: "OVA", value: "ova" },
  { label: "ONA", value: "ona" },
  { label: "Special", value: "special" },
];

const statusOptions = [
  { label: "All Status", value: "all" },
  { label: "Airing", value: "airing" },
  { label: "Completed", value: "complete" },
  { label: "Upcoming", value: "upcoming" },
];

const sortOptions = [
  { label: "Popularity", value: "popularity" },
  { label: "Score", value: "score" },
  { label: "Rank", value: "rank" },
  { label: "Title", value: "title" },
  { label: "Release Date", value: "start_date" },
];

const orderOptions = [
  { label: "Ascending", value: "asc" },
  { label: "Descending", value: "desc" },
];

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 10 }, (_, index) => (
        <Card className="overflow-hidden border-border/70 bg-card/80" key={index}>
          <Skeleton className="aspect-[3/4] rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
            <div className="flex gap-2">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function FilterFields({
  genre,
  genres,
  onGenreChange,
  onSortByChange,
  onSortDirChange,
  onStatusChange,
  onTypeChange,
  sortBy,
  sortDir,
  status,
  type,
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Select onValueChange={onGenreChange} value={genre || "all"}>
        <SelectTrigger>
          <SelectValue placeholder="All Genres" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Genres</SelectItem>
          {genres.map((entry) => (
            <SelectItem key={entry.mal_id} value={String(entry.mal_id)}>
              {entry.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select onValueChange={onTypeChange} value={type || "all"}>
        <SelectTrigger>
          <SelectValue placeholder="All Types" />
        </SelectTrigger>
        <SelectContent>
          {typeOptions.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select onValueChange={onStatusChange} value={status || "all"}>
        <SelectTrigger>
          <SelectValue placeholder="All Status" />
        </SelectTrigger>
        <SelectContent>
          {statusOptions.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select onValueChange={onSortByChange} value={sortBy}>
          <SelectTrigger>
            <SelectValue placeholder="Sort By" />
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select onValueChange={onSortDirChange} value={sortDir}>
          <SelectTrigger>
            <SelectValue placeholder="Order" />
          </SelectTrigger>
          <SelectContent>
            {orderOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function BrowsePage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const browse = useSelector((state) => state.browse);
  const recentItems = useSelector((state) => state.recent.items);

  const [anime, setAnime] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [listBusy, setListBusy] = useState(false);
  const [pagination, setPagination] = useState({ totalPages: 1, totalItems: 0 });
  const [genres, setGenres] = useState([]);
  const [heroSlides, setHeroSlides] = useState([]);
  const [heroLoading, setHeroLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const listRequestRef = useRef(0);
  const restoredScrollRef = useRef(false);

  const sectionTitle = browse.query ? `Search Results for "${browse.query}"` : PRESETS[browse.tab]?.title || "Custom Browse";
  const pages = getPageNumbers(browse.page, pagination.totalPages);

  useEffect(() => {
    if (restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: browse.scrollY || 0, behavior: "auto" });
    });
  }, [browse.scrollY]);

  useEffect(() => {
    const controller = new AbortController();

    fetchGenres({ signal: controller.signal })
      .then((data) => {
        setGenres(data.data || []);
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setGenres([]);
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setHeroLoading(true);

    fetchCurrentSeason({ signal: controller.signal })
      .then((data) => {
        const slides = [...(data.data || [])]
          .sort((left, right) => {
            const leftPopularity = left.popularity || Number.MAX_SAFE_INTEGER;
            const rightPopularity = right.popularity || Number.MAX_SAFE_INTEGER;
            if (leftPopularity !== rightPopularity) return leftPopularity - rightPopularity;
            return (right.members || 0) - (left.members || 0);
          })
          .slice(0, 5);

        setHeroSlides(slides);
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setHeroSlides([]);
        }
      })
      .finally(() => {
        setHeroLoading(false);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++listRequestRef.current;

    setListLoading(true);
    setListError("");
    setListBusy(false);

    fetchAnimeList(
      {
        page: browse.page,
        limit: 20,
        sortBy: browse.sortBy,
        sortDir: browse.sortDir,
        query: browse.query,
        genre: browse.genre,
        type: browse.type,
        status: browse.status,
      },
      { signal: controller.signal },
    )
      .then((data) => {
        if (requestId !== listRequestRef.current) return;
        setAnime(data.data || []);
        setPagination({
          totalPages: data.pagination?.last_visible_page || 1,
          totalItems: data.pagination?.items?.total || (data.data || []).length,
        });
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (requestId !== listRequestRef.current) return;
        if (error.status === 429 || error.status === 503) {
          setListBusy(true);
          return;
        }

        setAnime([]);
        setPagination({ totalPages: 1, totalItems: 0 });
        setListError(error.message || "Failed to load anime.");
      })
      .finally(() => {
        if (requestId === listRequestRef.current) {
          setListLoading(false);
        }
      });

    return () => controller.abort();
  }, [browse.genre, browse.page, browse.query, browse.sortBy, browse.sortDir, browse.status, browse.type]);

  function openAnime(animeId) {
    dispatch(setScrollPosition(window.scrollY));
    navigate(`/anime/${animeId}`);
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const filterFieldProps = {
    genre: browse.genre,
    genres,
    onGenreChange: (value) => {
      dispatch(setGenre(value === "all" ? "" : value));
      scrollToTop();
    },
    onTypeChange: (value) => {
      dispatch(setType(value === "all" ? "" : value));
      scrollToTop();
    },
    onStatusChange: (value) => {
      dispatch(setStatus(value === "all" ? "" : value));
      scrollToTop();
    },
    onSortByChange: (value) => {
      dispatch(setSortBy(value));
      scrollToTop();
    },
    onSortDirChange: (value) => {
      dispatch(setSortDir(value));
      scrollToTop();
    },
    sortBy: browse.sortBy,
    sortDir: browse.sortDir,
    status: browse.status,
    type: browse.type,
  };

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 panel-blur">
        <div className="mx-auto max-w-[1440px] space-y-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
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
                  Stream Anime Cleanly
                </div>
              </div>
            </Link>

            <div className="w-[128px] shrink-0 sm:w-[140px]">
              <ThemeToggle />
            </div>
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {Object.entries(PRESETS).map(([key, preset]) => (
              <Button
                className="shrink-0 rounded-full bg-background/60"
                key={key}
                onClick={() => {
                  startTransition(() => {
                    dispatch(applyPreset(key));
                  });
                  scrollToTop();
                }}
                size="sm"
                variant={browse.tab === key ? "default" : "ghost"}
              >
                {preset.title.replace(" Anime", "")}
              </Button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 pb-12 pt-4 sm:gap-8 sm:px-6 sm:pt-5 lg:px-8">
        <HeroCarousel loading={heroLoading} onOpen={openAnime} slides={heroSlides} />

        {recentItems.length ? (
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div className="space-y-2">
                <Badge className="w-fit text-[10px]" variant="secondary">
                  Continue
                </Badge>
                <h2 className="text-2xl font-black tracking-[-0.05em] text-foreground sm:text-3xl">
                  Recently Viewed
                </h2>
              </div>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2">
              {recentItems.map((item) => (
                <button
                  className="group w-40 shrink-0 overflow-hidden rounded-[1.5rem] border border-border/70 bg-card/75 text-left transition hover:border-primary/30 hover:bg-card"
                  key={item.malId}
                  onClick={() => openAnime(item.malId)}
                  type="button"
                >
                  <div className="aspect-[3/4] overflow-hidden bg-background/60">
                    <img
                      alt={item.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                      src={item.poster}
                    />
                  </div>
                  <div className="space-y-2 p-3">
                    <div className="line-clamp-2 text-sm font-semibold text-foreground">{item.title}</div>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {item.type ? <span>{item.type}</span> : null}
                      {item.status ? <span>{item.status}</span> : null}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <div className="space-y-3">
          <Card className="surface-grid panel-blur rounded-[2rem] border-border/70 bg-card/78 p-4 md:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end">
              <div className="flex-1 space-y-3">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  <SlidersHorizontal className="size-4" />
                  Browse Anime
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Input
                    className="h-12 rounded-2xl bg-background/65"
                    onChange={(event) => dispatch(setSearchDraft(event.target.value))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        dispatch(submitSearch());
                        scrollToTop();
                      }
                    }}
                    placeholder="Search anime title..."
                    value={browse.searchDraft}
                  />
                  <Button
                    className="h-12 rounded-2xl px-5 sm:w-auto"
                    onClick={() => {
                      dispatch(submitSearch());
                      scrollToTop();
                    }}
                  >
                    <Search className="size-4" />
                    Search
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-3 lg:hidden">
                <Button className="flex-1 rounded-2xl bg-background/65" onClick={() => setFiltersOpen(true)} variant="outline">
                  <SlidersHorizontal className="size-4" />
                  Filters
                </Button>
                <div className="rounded-full border border-border/70 bg-background/65 px-4 py-2 text-sm font-semibold text-muted-foreground">
                  {pagination.totalItems.toLocaleString()}
                </div>
              </div>
            </div>
          </Card>

          <Card className="hidden rounded-[2rem] border-border/70 bg-card/72 p-4 panel-blur lg:block">
            <FilterFields {...filterFieldProps} />
          </Card>
        </div>

        <section className="space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <Badge className="w-fit text-[10px]" variant="secondary">
                Browse
              </Badge>
              <h2 className="text-3xl font-black tracking-[-0.06em] text-foreground sm:text-4xl">
                {sectionTitle}
              </h2>
            </div>
            <div className="hidden w-fit rounded-full border border-border/70 bg-background/60 px-4 py-2 text-sm font-semibold text-muted-foreground lg:block">
              {pagination.totalItems.toLocaleString()} titles
            </div>
          </div>

          {listLoading ? <GridSkeleton /> : null}

          {!listLoading && listError ? (
            <Card className="rounded-[2rem] border-red-500/20 bg-red-500/10 p-6 text-red-200">
              {listError}
            </Card>
          ) : null}

          {!listLoading && listBusy && !anime.length ? (
            <Card className="rounded-[2rem] border-border/70 bg-card/72 p-10 text-center text-muted-foreground">
              Anime service is busy for a moment. The page will be more stable after the current requests cool down.
            </Card>
          ) : null}

          {!listLoading && !listError && !listBusy && !anime.length ? (
            <Card className="rounded-[2rem] border-border/70 bg-card/72 p-10 text-center text-muted-foreground">
              No anime found. Try a different search or filter.
            </Card>
          ) : null}

          {!listLoading && anime.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
              {anime.map((entry) => (
                <AnimeCard anime={entry} key={entry.mal_id} onOpen={openAnime} />
              ))}
            </div>
          ) : null}

          {pagination.totalPages > 1 ? (
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {browse.page > 1 ? (
                <Button onClick={() => {
                  dispatch(setPage(browse.page - 1));
                  scrollToTop();
                }} size="sm" variant="outline">
                  Prev
                </Button>
              ) : null}

              {pages.map((entry, index) =>
                entry === "…" ? (
                  <span className="px-2 py-2 text-sm text-muted-foreground" key={`ellipsis-${index}`}>
                    {entry}
                  </span>
                ) : (
                  <Button
                    key={entry}
                    onClick={() => {
                      dispatch(setPage(entry));
                      scrollToTop();
                    }}
                    size="sm"
                    variant={entry === browse.page ? "default" : "outline"}
                  >
                    {entry}
                  </Button>
                ),
              )}

              {browse.page < pagination.totalPages ? (
                <Button onClick={() => {
                  dispatch(setPage(browse.page + 1));
                  scrollToTop();
                }} size="sm" variant="outline">
                  Next
                </Button>
              ) : null}
            </div>
          ) : null}
        </section>
      </main>

      <Dialog onOpenChange={setFiltersOpen} open={filtersOpen}>
        <DialogContent className="w-[min(96vw,540px)] rounded-[1.75rem] p-0 lg:hidden">
          <div className="space-y-5 p-5">
            <DialogHeader>
              <DialogTitle className="text-foreground">Browse Filters</DialogTitle>
              <DialogDescription>
                Adjust genres, type, status, and sorting for phone browsing.
              </DialogDescription>
            </DialogHeader>

            <FilterFields {...filterFieldProps} />

            <Button className="w-full rounded-2xl" onClick={() => setFiltersOpen(false)}>
              Apply Filters
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
