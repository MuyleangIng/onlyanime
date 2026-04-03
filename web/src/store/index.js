import { configureStore } from "@reduxjs/toolkit";
import browseReducer from "@/store/browse-slice";
import preferencesReducer from "@/store/preferences-slice";
import recentReducer from "@/store/recent-slice";
import { loadPersistedState, savePersistedState } from "@/store/storage";

const preloadedState = loadPersistedState();

export const store = configureStore({
  reducer: {
    browse: browseReducer,
    preferences: preferencesReducer,
    recent: recentReducer,
  },
  preloadedState,
});

let saveTimer = null;

store.subscribe(() => {
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    savePersistedState(store.getState());
  }, 150);
});
