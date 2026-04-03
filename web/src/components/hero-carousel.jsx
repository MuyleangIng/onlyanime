import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Play, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getAnimeImage, getAnimeYear, truncateText } from "@/lib/utils";

export function HeroCarousel({ slides, loading, onOpen }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [slides]);

  useEffect(() => {
    if (slides.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % slides.length);
    }, 5500);

    return () => window.clearInterval(timer);
  }, [slides]);

  const slide = slides[index];

  if (loading && !slide) {
    return (
      <section className="hero-shadow relative overflow-hidden rounded-[2rem] border border-border/70 bg-card/80 p-3 sm:p-4 md:p-5">
        <div className="relative min-h-[260px] overflow-hidden rounded-[1.35rem] border border-white/8 bg-white/4 sm:min-h-[420px] md:min-h-[560px]">
          <Skeleton className="absolute inset-0 rounded-none" />
          <div className="relative flex min-h-[260px] flex-col justify-end gap-3 p-3.5 pb-10 sm:min-h-[420px] sm:gap-4 sm:p-6 sm:pb-28 md:min-h-[560px] md:p-10">
            <Skeleton className="h-6 w-32 rounded-full sm:h-7 sm:w-44" />
            <Skeleton className="h-16 w-full max-w-xl sm:h-20 sm:max-w-2xl md:h-28" />
            <Skeleton className="hidden h-5 w-full max-w-3xl sm:block" />
            <Skeleton className="hidden h-5 w-full max-w-2xl sm:block" />
            <div className="flex gap-3">
              <Skeleton className="h-9 w-28 sm:h-11 sm:w-36" />
              <Skeleton className="hidden h-11 w-24 sm:block" />
              <Skeleton className="hidden h-11 w-24 sm:block" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!slide) return null;

  const meta = [slide.type, getAnimeYear(slide), slide.status].filter(Boolean);

  return (
    <section className="hero-shadow relative overflow-hidden rounded-[2rem] border border-border/70 bg-card/80 p-3 sm:p-4 md:p-5">
      <div className="relative min-h-[260px] overflow-hidden rounded-[1.35rem] border border-white/8 bg-black sm:min-h-[420px] md:min-h-[620px]">
        {slides.map((entry, slideIndex) => {
          const isActive = slideIndex === index;
          const entryMeta = [entry.type, getAnimeYear(entry), entry.status].filter(Boolean);

          return (
            <div
              className={`absolute inset-0 transition-opacity duration-700 ease-out ${isActive ? "opacity-100" : "pointer-events-none opacity-0"}`}
              key={entry.mal_id || slideIndex}
            >
              <img
                alt={entry.title || "Featured anime"}
                className={`absolute inset-0 h-full w-full object-cover transition-transform duration-[1600ms] ease-out ${isActive ? "scale-100" : "scale-[1.06]"}`}
                loading={slideIndex === 0 ? "eager" : "lazy"}
                src={getAnimeImage(entry)}
              />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(7,8,12,.96)_0%,rgba(7,8,12,.84)_36%,rgba(7,8,12,.38)_68%,rgba(7,8,12,.14)_100%),linear-gradient(0deg,rgba(7,8,12,.96)_0%,rgba(7,8,12,.28)_54%,rgba(7,8,12,.10)_100%)]" />

              <div className="relative flex min-h-[260px] flex-col justify-between gap-2.5 p-3.5 pb-10 sm:min-h-[420px] sm:gap-6 sm:p-6 sm:pb-28 md:min-h-[620px] md:p-10 md:pb-40">
                <div className="flex justify-end">
                  <div className="flex items-center gap-2">
                    <Button className="size-8 rounded-full border-white/20 bg-black/35 text-white hover:bg-black/55 sm:size-10" onClick={() => setIndex((current) => (current - 1 + slides.length) % slides.length)} size="icon" variant="outline">
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button className="size-8 rounded-full border-white/20 bg-black/35 text-white hover:bg-black/55 sm:size-10" onClick={() => setIndex((current) => (current + 1) % slides.length)} size="icon" variant="outline">
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-5">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <Badge className="text-[10px] text-orange-100" variant="default">
                      OnlyAnime Spotlight
                    </Badge>
                    <Badge className="hidden sm:inline-flex" variant="secondary">{entry.type || "Anime"}</Badge>
                    <Badge variant="warning">
                      <Star className="mr-1 size-3.5 fill-current" />
                      {entry.score ? entry.score.toFixed(1) : "No score"}
                    </Badge>
                  </div>

                  <div className="max-w-3xl space-y-2 sm:space-y-4">
                    <h1 className="line-clamp-4 max-w-[9.5ch] text-[1.8rem] leading-[0.96] font-black tracking-[-0.06em] text-white sm:max-w-[10ch] sm:text-5xl sm:leading-[0.92] sm:line-clamp-none lg:text-7xl">
                      {entry.title_english || entry.title}
                    </h1>
                    <p className="hidden max-w-xl text-sm leading-6 text-slate-200 sm:line-clamp-3 sm:block sm:max-w-3xl sm:text-base sm:leading-7">
                      {truncateText(entry.synopsis, 220)}
                    </p>
                  </div>

                  <div className="hidden flex-wrap gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-300 sm:flex">
                    {entryMeta.map((item) => (
                      <span
                        className="rounded-full border border-white/8 bg-white/6 px-3 py-1.5"
                        key={item}
                      >
                        {item}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button className="h-9 rounded-2xl px-4 text-sm sm:h-12 sm:px-6" onClick={() => onOpen(entry.mal_id)} size="lg">
                      <Play className="size-4 fill-current" />
                      Open Details
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        <div className="absolute inset-x-0 bottom-0 z-10 hidden p-4 sm:block md:p-6">
          <div className="mx-auto flex max-w-full gap-3 overflow-x-auto pb-1">
            {slides.map((entry, slideIndex) => (
              <button
                aria-label={`Show ${entry.title}`}
                className={`group relative h-20 w-32 shrink-0 overflow-hidden rounded-[1.25rem] border transition-all duration-300 md:h-28 md:w-44 ${
                  slideIndex === index
                    ? "border-primary/60 shadow-lg shadow-primary/20"
                    : "border-white/10 opacity-75 hover:opacity-100"
                }`}
                key={`thumb-${entry.mal_id || slideIndex}`}
                onClick={() => setIndex(slideIndex)}
                type="button"
              >
                <img
                  alt={entry.title}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                  src={getAnimeImage(entry)}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 text-left">
                  <div className="line-clamp-2 text-sm font-semibold text-white">
                    {entry.title_english || entry.title}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1.5 p-3 sm:hidden">
          {slides.map((entry, slideIndex) => (
            <button
              aria-label={`Show ${entry.title}`}
              className={`rounded-full transition-all ${slideIndex === index ? "h-1.5 w-5 bg-primary" : "h-1.5 w-1.5 bg-white/35"}`}
              key={`dot-${entry.mal_id || slideIndex}`}
              onClick={() => setIndex(slideIndex)}
              type="button"
            />
          ))}
        </div>
      </div>
    </section>
  );
}
