(function () {
  "use strict";

  const { createContext, useContext, useState, useEffect, useCallback } = React;

  const RouterContext = createContext({
    pathname: "/",
    search: "",
    navigate: () => {}
  });

  const PATH_ALIASES = {
    "/index.html": "/",
    "/coin.html": "/coin",
    "/auth.html": "/auth"
  };

  function cleanPath(pathStr) {
    if (!pathStr) return "/";
    return PATH_ALIASES[pathStr] || pathStr;
  }

  function RouterProvider({ initialPathname = "/", children }) {
    const [loc, setLoc] = useState(() => ({
      pathname: cleanPath(window.location.pathname || initialPathname),
      search: window.location.search || ""
    }));

    useEffect(() => {
      const onPop = () => {
        setLoc({
          pathname: cleanPath(window.location.pathname),
          search: window.location.search || ""
        });
      };
      window.addEventListener("popstate", onPop);
      return () => window.removeEventListener("popstate", onPop);
    }, []);

    const navigate = useCallback((toUrl) => {
      const target = new URL(toUrl, window.location.origin);
      const path = cleanPath(target.pathname);
      const search = target.search || "";
      window.history.pushState({}, "", path + search);
      setLoc({ pathname: path, search });
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, []);

    return (
      <RouterContext.Provider value={{ pathname: loc.pathname, search: loc.search, navigate }}>
        {children}
      </RouterContext.Provider>
    );
  }

  function useRouter() {
    return useContext(RouterContext);
  }

  function Link({ to, className, style, children, ...rest }) {
    const { navigate } = useRouter();
    const handleClick = (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      navigate(to);
    };
    return (
      <a href={to} className={className} style={style} onClick={handleClick} {...rest}>
        {children}
      </a>
    );
  }

  function Switch({ routes }) {
    const { pathname } = useRouter();
    const match = routes.find((r) => r.path === pathname) || routes[0];
    return match ? match.render() : null;
  }

  window.CTRouter = {
    RouterProvider,
    useRouter,
    Link,
    Switch
  };
})();
