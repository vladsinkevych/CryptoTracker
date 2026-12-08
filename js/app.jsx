(function () {
  "use strict";

  const { useState, useEffect } = React;
  const { RouterProvider, Switch } = window.CTRouter;

  function getSlotHtml(slotId) {
    const el = document.getElementById(slotId);
    return el ? el.innerHTML : "";
  }

  function AuthView({ initialHtml, watchlist, auth }) {
    const [html, setHtml] = useState(initialHtml);
    const C = window.CTComponents;

    useEffect(() => {
      if (html) return;
      fetch("/auth")
        .then((res) => res.text())
        .then((pageText) => {
          const doc = new DOMParser().parseFromString(pageText, "text/html");
          const slot = doc.getElementById("ssr-auth-slot");
          if (slot) setHtml(slot.innerHTML);
        })
        .catch(() => {});
    }, [html]);

    return (
      <>
        {html && <div dangerouslySetInnerHTML={{ __html: html }} />}
        <C.WatchlistBox watchlist={watchlist} auth={auth} />
      </>
    );
  }

  function App({ topHtml, authHtml }) {
    const store = window.CTStore;
    const [state, setState] = useState(() => store.getState());

    useEffect(() => {
      const unsubscribe = store.subscribe(() => setState(store.getState()));
      window.CTApi.loadMarket(1, false);
      window.CTApi.loadChat(1, false);
      window.CTApi.startStream();
      return unsubscribe;
    }, [store]);

    const C = window.CTComponents;
    const routes = [
      {
        path: "/",
        render: () => (
          <>
            <C.LocationBar geo={state.geo} />
            <C.SummaryCards market={state.market} stream={state.stream} />
            <C.MarketTable market={state.market} stream={state.stream} dispatch={store.dispatch} />
            <div className="two-col-grid">
              <C.PortfolioCalc market={state.market} stream={state.stream} />
              <C.LiveChat chat={state.chat} auth={state.auth} />
            </div>
          </>
        )
      },
      {
        path: "/coin",
        render: () => <C.CoinPage state={state} />
      },
      {
        path: "/auth",
        render: () => <AuthView initialHtml={authHtml} watchlist={state.watchlist} auth={state.auth} />
      }
    ];

    return (
      <>
        <a href="#main-content" className="skip-link">
          Перейти до основного вмісту
        </a>
        <C.Header state={state} />
        <main id="main-content" className="container" role="main">
          {topHtml && <div dangerouslySetInnerHTML={{ __html: topHtml }} />}
          <Switch routes={routes} />
        </main>
        <C.Footer />
      </>
    );
  }

  function initApp() {
    const rootEl = document.getElementById("root");
    if (!rootEl) return;
    const initialRoute = rootEl.getAttribute("data-initial-route") || "/";
    const topHtml = getSlotHtml("ssr-top-slot");
    const authHtml = getSlotHtml("ssr-auth-slot");

    ReactDOM.createRoot(rootEl).render(
      <RouterProvider initialPathname={initialRoute}>
        <App topHtml={topHtml} authHtml={authHtml} />
      </RouterProvider>
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }
})();
