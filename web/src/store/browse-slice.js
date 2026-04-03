import { createSlice } from "@reduxjs/toolkit";
import { PRESETS } from "@/lib/api";

const initialState = {
  tab: "popular",
  page: 1,
  query: "",
  searchDraft: "",
  genre: "",
  type: "",
  status: "",
  sortBy: "popularity",
  sortDir: "asc",
  scrollY: 0,
};

function markCustomBrowse(state) {
  state.tab = "custom";
  state.page = 1;
  state.scrollY = 0;
}

const browseSlice = createSlice({
  name: "browse",
  initialState,
  reducers: {
    applyPreset(state, action) {
      const preset = PRESETS[action.payload];
      if (!preset) return;

      state.tab = action.payload;
      state.page = 1;
      state.query = "";
      state.searchDraft = "";
      state.genre = "";
      state.type = preset.type;
      state.status = preset.status;
      state.sortBy = preset.sortBy;
      state.sortDir = preset.sortDir;
      state.scrollY = 0;
    },
    setSearchDraft(state, action) {
      state.searchDraft = action.payload;
    },
    submitSearch(state) {
      const trimmed = state.searchDraft.trim();
      state.page = 1;
      state.query = trimmed;
      state.scrollY = 0;

      if (trimmed) {
        state.tab = "custom";
      }
    },
    setGenre(state, action) {
      markCustomBrowse(state);
      state.genre = action.payload;
    },
    setType(state, action) {
      markCustomBrowse(state);
      state.type = action.payload;
    },
    setStatus(state, action) {
      markCustomBrowse(state);
      state.status = action.payload;
    },
    setSortBy(state, action) {
      markCustomBrowse(state);
      state.sortBy = action.payload;
    },
    setSortDir(state, action) {
      markCustomBrowse(state);
      state.sortDir = action.payload;
    },
    setPage(state, action) {
      state.page = action.payload;
      state.scrollY = 0;
    },
    setScrollPosition(state, action) {
      state.scrollY = Math.max(0, Number(action.payload) || 0);
    },
  },
});

export const {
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
} = browseSlice.actions;

export default browseSlice.reducer;
