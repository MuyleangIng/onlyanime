import { z } from "zod";

const STORAGE_KEY = "onlyanime-app-state-v2";

const persistedStateSchema = z.object({
  browse: z.object({
    tab: z.string().optional(),
    page: z.number().optional(),
    query: z.string().optional(),
    searchDraft: z.string().optional(),
    genre: z.string().optional(),
    type: z.string().optional(),
    status: z.string().optional(),
    sortBy: z.string().optional(),
    sortDir: z.string().optional(),
    scrollY: z.number().optional(),
  }).partial().optional(),
  preferences: z.object({
    theme: z.enum(["system", "light", "dark"]).optional(),
  }).partial().optional(),
  recent: z.object({
    items: z.array(
      z.object({
        malId: z.number(),
        title: z.string(),
        poster: z.string().optional(),
        type: z.string().nullable().optional(),
        status: z.string().nullable().optional(),
        score: z.number().nullable().optional(),
      }).passthrough(),
    ).max(10).optional(),
  }).partial().optional(),
}).partial();

export function loadPersistedState() {
  if (typeof window === "undefined") return undefined;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;

    const parsed = persistedStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function savePersistedState(state) {
  if (typeof window === "undefined") return;

  const snapshot = {
    browse: state.browse,
    preferences: state.preferences,
    recent: {
      items: state.recent.items.slice(0, 10),
    },
  };

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
}
