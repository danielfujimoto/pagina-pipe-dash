import { useEffect, useRef, useState } from "react";
import { api } from "./api.ts";
import { BrandMark, MadeWith, useRoute, VersionContext } from "./lib.tsx";
import { DashPage } from "./pages/Dash.tsx";
import { LoginPage } from "./pages/Login.tsx";
import { PipePage } from "./pages/Pipe.tsx";

export function App() {
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    api<{ authed: boolean }>("/auth/me").then(
      ({ authed: yes }) => setAuthed(yes),
      () => setAuthed(false),
    );
    const onUnauthorized = () => setAuthed(false);
    window.addEventListener("painel:unauthorized", onUnauthorized);
    return () => window.removeEventListener("painel:unauthorized", onUnauthorized);
  }, []);

  if (authed === null) return null;
  if (!authed) return <LoginPage onDone={() => setAuthed(true)} />;
  return <Shell />;
}

/** Every 5 s while the tab is visible (every 30 s when it isn't), one cheap read: did anything change? */
function useVersionPoll() {
  const [version, setVersion] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    let timer: number | undefined;
    let stopped = false;
    const tick = async () => {
      try {
        const { v } = await api<{ v: number }>("/api/changes");
        if (last.current !== null && v !== last.current) setVersion((value) => value + 1);
        last.current = v;
      } catch {
        // the next tick retries
      }
      if (!stopped) timer = window.setTimeout(tick, document.visibilityState === "visible" ? 5_000 : 30_000);
    };
    void tick();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timer);
      void tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return version;
}

const NAV = [
  { to: "/pipe", label: "Pipe" },
  { to: "/dash", label: "Dash" },
];

function Shell() {
  const route = useRoute();
  const version = useVersionPoll();
  const section = route.startsWith("/dash") ? "/dash" : "/pipe";

  const logout = async () => {
    await api("/auth/logout", { body: {} }).catch(() => null);
    window.location.reload();
  };

  return (
    <VersionContext.Provider value={version}>
      <header className="header">
        <div className="header-inner">
          <a className="brand" href="#/pipe">
            <BrandMark />
            Página, pipe e dash
          </a>
          <nav className="tabs" aria-label="Seções">
            {NAV.map((item) => (
              <a key={item.to} href={`#${item.to}`} aria-current={section === item.to ? "page" : undefined}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="header-end">
            <a className="btn ghost sm" href="/" target="_blank" rel="noreferrer">
              Ver a página
            </a>
            <button type="button" className="btn ghost sm" onClick={() => void logout()}>
              Sair
            </button>
          </div>
        </div>
      </header>
      {section === "/dash" ? <DashPage /> : <PipePage openId={/^\/pipe\/([\w-]+)$/.exec(route)?.[1] ?? null} />}
      <MadeWith />
    </VersionContext.Provider>
  );
}
