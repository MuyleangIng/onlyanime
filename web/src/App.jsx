import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { InstallPrompt } from "@/components/install-prompt";

const BrowsePage = lazy(() =>
  import("@/pages/browse-page").then((module) => ({ default: module.BrowsePage })),
);

const AnimeDetailPage = lazy(() =>
  import("@/pages/anime-detail-page").then((module) => ({ default: module.AnimeDetailPage })),
);

const WatchPage = lazy(() =>
  import("@/pages/watch-page").then((module) => ({ default: module.WatchPage })),
);

export default function App() {
  return (
    <>
      <Suspense fallback={null}>
        <Routes>
          <Route element={<BrowsePage />} path="/" />
          <Route element={<WatchPage />} path="/anime/:animeId/watch" />
          <Route element={<WatchPage />} path="/anime/:animeId/watch/:episodeNumber" />
          <Route element={<AnimeDetailPage />} path="/anime/:animeId" />
          <Route element={<Navigate replace to="/" />} path="*" />
        </Routes>
      </Suspense>
      <InstallPrompt />
    </>
  );
}
