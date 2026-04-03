import { createSlice } from "@reduxjs/toolkit";

const recentSlice = createSlice({
  name: "recent",
  initialState: {
    items: [],
  },
  reducers: {
    recordRecentAnime(state, action) {
      const item = action.payload;
      if (!item?.malId || !item?.title) return;

      state.items = [
        item,
        ...state.items.filter((entry) => entry.malId !== item.malId),
      ].slice(0, 10);
    },
  },
});

export const { recordRecentAnime } = recentSlice.actions;

export default recentSlice.reducer;
