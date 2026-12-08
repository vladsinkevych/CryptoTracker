(function () {
  "use strict";

  const { createStore, combineReducers } = window.Redux;
  const initData = window.__SSR_STATE__ || {};

  const initMarket = {
    coins: [],
    page: 1,
    perPage: 6,
    hasMore: true,
    vsCurrency: "USD",
    fiatRates: { USD: 1, UAH: 41.5, EUR: 0.92 },
    globalStats: { totalMcapUsd: 3280000000000, mcapChange24h: 2.14, btcDominance: 56.4 },
    isLoading: false,
    isLoadingMore: false,
    error: null,
    searchQuery: "",
    sortBy: "mcap",
    sortAsc: false
  };

  function marketReducer(state = initMarket, action) {
    switch (action.type) {
      case "MARKET_FETCH_START":
        return { ...state, isLoading: !action.append, isLoadingMore: Boolean(action.append), error: null };
      case "MARKET_FETCH_SUCCESS":
        return {
          ...state,
          isLoading: false,
          isLoadingMore: false,
          error: null,
          coins: action.append
            ? [...state.coins, ...action.payload.coins.filter((c) => !state.coins.some((old) => old.id === c.id))]
            : action.payload.coins,
          page: action.payload.page,
          hasMore: action.payload.hasMore,
          fiatRates: action.payload.fiatRates || state.fiatRates,
          globalStats: action.payload.globalStats || state.globalStats
        };
      case "MARKET_FETCH_ERROR":
        return { ...state, isLoading: false, isLoadingMore: false, error: action.payload };
      case "MARKET_SET_CURRENCY":
        return { ...state, vsCurrency: action.payload };
      case "MARKET_SET_SEARCH":
        return { ...state, searchQuery: action.payload };
      case "MARKET_SET_SORT":
        return { ...state, sortBy: action.payload, sortAsc: state.sortBy === action.payload ? !state.sortAsc : false };
      default:
        return state;
    }
  }

  function streamReducer(state = { enabled: true, connected: false, ticks: {} }, action) {
    switch (action.type) {
      case "STREAM_STATUS":
        return { ...state, connected: action.payload };
      case "STREAM_TOGGLE":
        return { ...state, enabled: !state.enabled };
      case "STREAM_TICK": {
        const { id, price, basePrice, change24h, vol } = action.payload;
        const prev = state.ticks[id];
        const prevPrice = prev ? prev.price : basePrice;
        const numPrice = Number(price);
        if (!Number.isFinite(numPrice) || numPrice <= 0) return state;

        const nextChange = change24h !== undefined && Number.isFinite(Number(change24h))
          ? Number(change24h)
          : prev ? prev.change24h : undefined;
        const nextVol = vol !== undefined && Number.isFinite(Number(vol))
          ? Number(vol)
          : prev ? prev.vol : undefined;

        if (prevPrice !== undefined && numPrice === Number(prevPrice) && nextChange === (prev && prev.change24h)) {
          return state;
        }
        const dir = prevPrice === undefined || numPrice >= Number(prevPrice) ? "up" : "down";
        return {
          ...state,
          ticks: {
            ...state.ticks,
            [id]: {
              price: numPrice,
              change24h: nextChange,
              vol: nextVol,
              dir,
              seq: (prev ? prev.seq : 0) + 1
            }
          }
        };
      }
      default:
        return state;
    }
  }

  function chartReducer(state = { days: "7", series: [], isLoading: false, error: null }, action) {
    switch (action.type) {
      case "CHART_FETCH_START":
        return { ...state, days: action.payload.days, isLoading: true, error: null };
      case "CHART_FETCH_SUCCESS":
        return { ...state, isLoading: false, error: null, series: action.payload };
      case "CHART_FETCH_ERROR":
        return { ...state, isLoading: false, error: action.payload };
      default:
        return state;
    }
  }

  const initGeo = {
    status: "idle",
    regionName: "Європа / Україна",
    errorMsg: null
  };

  function geoReducer(state = initGeo, action) {
    switch (action.type) {
      case "GEO_START":
        return { ...state, status: "loading", errorMsg: null };
      case "GEO_SUCCESS":
        return { ...state, status: "success", ...action.payload, errorMsg: null };
      case "GEO_ERROR":
        return { ...state, status: "error", errorMsg: action.payload };
      default:
        return state;
    }
  }

  const initChat = {
    htmlChunks: [],
    commentsPage: 1,
    commentsTotalPages: 1,
    commentsLoading: false,
    commentsError: null
  };

  function chatReducer(state = initChat, action) {
    switch (action.type) {
      case "API_COMMENTS_START":
        return { ...state, commentsLoading: true, commentsError: null };
      case "API_COMMENTS_SUCCESS":
        return {
          ...state,
          commentsLoading: false,
          commentsError: null,
          htmlChunks: action.append
            ? [action.payload.html, ...state.htmlChunks]
            : [action.payload.html],
          commentsPage: action.payload.page,
          commentsTotalPages: action.payload.totalPages
        };
      case "API_COMMENTS_ERROR":
        return { ...state, commentsLoading: false, commentsError: action.payload };
      default:
        return state;
    }
  }

  function watchlistReducer(state = { items: [], isLoading: false, error: null }, action) {
    switch (action.type) {
      case "WATCHLIST_START":
        return { ...state, isLoading: true, error: null };
      case "WATCHLIST_SUCCESS":
        return { ...state, isLoading: false, error: null, items: action.payload };
      case "WATCHLIST_ERROR":
        return { ...state, isLoading: false, error: action.payload };
      default:
        return state;
    }
  }

  function authReducer(state = { session: initData.currentUser || null }, action) {
    if (action && action.type === "AUTH_UPDATE_AVATAR" && state.session) {
      return {
        ...state,
        session: {
          ...state.session,
          avatar: action.payload
        }
      };
    }
    return state;
  }

  window.CTStore = createStore(
    combineReducers({
      market: marketReducer,
      stream: streamReducer,
      chart: chartReducer,
      geo: geoReducer,
      chat: chatReducer,
      watchlist: watchlistReducer,
      auth: authReducer
    })
  );
})();
