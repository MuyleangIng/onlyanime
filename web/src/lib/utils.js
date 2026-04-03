import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function getPageNumbers(current, total) {
  if (total <= 1) return [1];

  const delta = 2;
  const range = [];
  for (let index = Math.max(2, current - delta); index <= Math.min(total - 1, current + delta); index += 1) {
    range.push(index);
  }

  const pages = [1];
  if (range[0] > 2) pages.push("…");
  pages.push(...range);
  if (range[range.length - 1] < total - 1) pages.push("…");
  if (total > 1) pages.push(total);
  return pages;
}

export function getAnimeImage(anime) {
  return (
    anime?.images?.jpg?.large_image_url
    || anime?.images?.jpg?.image_url
    || anime?.images?.webp?.large_image_url
    || anime?.images?.webp?.image_url
    || ""
  );
}

export function getAnimeYear(anime) {
  return anime?.year || anime?.aired?.prop?.from?.year || "";
}

export function truncateText(text, limit = 200) {
  if (!text) return "No description available yet.";
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).trim()}...`;
}

export function normalizeTrailerUrl(url) {
  if (!url) return "";

  try {
    const normalized = new URL(url);
    normalized.searchParams.set("autoplay", "0");
    normalized.searchParams.set("mute", "0");
    return normalized.toString();
  } catch {
    return url.replace("autoplay=1", "autoplay=0");
  }
}

export function getPreferredStreamLanguage(episode) {
  return episode?.isSubbed === false && episode?.isDubbed ? "dub" : "sub";
}

export function getProxiedStreamUrl(url, referer) {
  return `/api/stream/proxy?url=${encodeURIComponent(url)}&referer=${encodeURIComponent(referer || "")}`;
}
