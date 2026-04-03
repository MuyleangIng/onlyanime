import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getAnimeImage, getAnimeYear } from "@/lib/utils";

export function AnimeCard({ anime, onOpen }) {
  const image = getAnimeImage(anime);
  const year = getAnimeYear(anime);
  const popularity = anime.popularity ? `#${anime.popularity}` : null;

  return (
    <button className="group text-left" onClick={() => onOpen(anime.mal_id)} type="button">
      <Card className="overflow-hidden border-border/70 bg-card/86 transition duration-200 group-hover:-translate-y-1.5 group-hover:border-primary/30 group-hover:shadow-2xl group-hover:shadow-primary/10">
        <div className="relative aspect-[3/4] overflow-hidden bg-white/5">
          <img
            alt={anime.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
            loading="lazy"
            src={image}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/10 to-transparent" />
          <div className="absolute left-3 top-3 flex flex-wrap gap-2">
            {popularity ? <Badge variant="accent">{popularity}</Badge> : null}
            {anime.type ? <Badge variant="secondary">{anime.type}</Badge> : null}
          </div>
        </div>

        <div className="space-y-3 p-4">
          <div className="line-clamp-2 text-sm font-semibold leading-6 text-card-foreground">
            {anime.title}
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {year ? <span>{year}</span> : null}
            {anime.status ? <span>{anime.status}</span> : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {anime.score ? (
              <Badge variant="warning">
                <Star className="mr-1 size-3.5 fill-current" />
                {anime.score.toFixed(1)}
              </Badge>
            ) : null}
          </div>
        </div>
      </Card>
    </button>
  );
}
