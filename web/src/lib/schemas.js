import { z } from "zod";

const imageVariantSchema = z.object({
  image_url: z.string().nullish(),
  large_image_url: z.string().nullish(),
}).partial();

const imageSetSchema = z.object({
  jpg: imageVariantSchema.optional(),
  webp: imageVariantSchema.optional(),
}).partial();

const paginationSchema = z.object({
  last_visible_page: z.number().optional(),
  items: z.object({
    total: z.number().optional(),
  }).partial().optional(),
}).partial();

const genreSchema = z.object({
  mal_id: z.number(),
  name: z.string(),
}).passthrough();

const studioSchema = z.object({
  name: z.string(),
}).passthrough();

const relationEntrySchema = z.object({
  mal_id: z.number(),
  name: z.string(),
}).passthrough();

const animeRelationSchema = z.object({
  relation: z.string().optional(),
  entry: z.array(relationEntrySchema).optional(),
}).passthrough();

const airedSchema = z.object({
  string: z.string().nullish(),
  prop: z.object({
    from: z.object({
      year: z.number().nullish(),
    }).partial().nullish(),
  }).partial().nullish(),
}).partial();

const trailerSchema = z.object({
  embed_url: z.string().nullish(),
}).partial();

export const animeSchema = z.object({
  mal_id: z.number(),
  title: z.string(),
  title_english: z.string().nullish(),
  synopsis: z.string().nullish(),
  images: imageSetSchema.optional(),
  type: z.string().nullish(),
  status: z.string().nullish(),
  score: z.number().nullish(),
  popularity: z.number().nullish(),
  members: z.number().nullish(),
  year: z.number().nullish(),
  aired: airedSchema.nullish(),
  genres: z.array(genreSchema).optional(),
  episodes: z.number().nullish(),
  duration: z.string().nullish(),
  rating: z.string().nullish(),
  studios: z.array(studioSchema).optional(),
  trailer: trailerSchema.nullish(),
  relations: z.array(animeRelationSchema).optional(),
}).passthrough();

export const animeListResponseSchema = z.object({
  data: z.array(animeSchema).default([]),
  pagination: paginationSchema.default({}),
}).passthrough();

export const animeDetailResponseSchema = z.object({
  data: animeSchema,
}).passthrough();

export const genreListResponseSchema = z.object({
  data: z.array(genreSchema).default([]),
}).passthrough();

export const animeCharactersResponseSchema = z.object({
  data: z.array(
    z.object({
      character: z.object({
        mal_id: z.number(),
        name: z.string(),
        images: imageSetSchema.optional(),
      }).passthrough(),
    }).passthrough(),
  ).default([]),
}).passthrough();

export const animeEpisodeListResponseSchema = z.object({
  data: z.array(
    z.object({
      mal_id: z.number(),
      title: z.string().nullish(),
    }).passthrough(),
  ).default([]),
  pagination: paginationSchema.default({}),
}).passthrough();

export const animeEpisodeDetailResponseSchema = z.object({
  data: z.object({
    mal_id: z.number().optional(),
    title: z.string().nullish(),
    title_romanji: z.string().nullish(),
    aired: z.string().nullish(),
    score: z.number().nullish(),
    filler: z.boolean().nullish(),
    recap: z.boolean().nullish(),
    synopsis: z.string().nullish(),
  }).passthrough(),
}).passthrough();

export const anilistIdResponseSchema = z.object({
  anilistId: z.number().nullable().optional(),
}).passthrough();

export const streamInfoResponseSchema = z.object({
  episodes: z.array(
    z.object({
      id: z.string(),
      number: z.union([z.number(), z.string()]).nullish(),
      title: z.string().nullish(),
      isSubbed: z.boolean().nullish(),
      isDubbed: z.boolean().nullish(),
    }).passthrough(),
  ).default([]),
}).passthrough();

export const streamSourcesResponseSchema = z.object({
  sources: z.array(
    z.object({
      url: z.string(),
      quality: z.string().nullish(),
      isM3U8: z.boolean().optional(),
    }).passthrough(),
  ).default([]),
  headers: z.record(z.string(), z.any()).nullish(),
  subtitles: z.array(
    z.object({
      kind: z.string().nullish(),
      lang: z.string().nullish(),
      url: z.string(),
    }).passthrough(),
  ).default([]),
}).passthrough();
