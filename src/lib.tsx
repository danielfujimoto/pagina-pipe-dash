import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ORIGENS, type Origem } from "../worker/domain/origin.ts";

// --- Routing: the hash (#/pipe, #/pipe/<id>, #/dash), so /painel is one static page. ---

export function useRoute() {
  const read = () => window.location.hash.replace(/^#/, "") || "/pipe";
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => setRoute(read());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return route;
}

export function go(to: string) {
  window.location.hash = to;
}

// --- Live updates: the shell asks /api/changes every few seconds (one cheap read)
// while the tab is visible; pages reload when the number changes. ---

export const VersionContext = createContext(0);
export const useVersion = () => useContext(VersionContext);

export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const version = useVersion();

  const reload = useCallback(async () => {
    try {
      setData(await loadRef.current());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    void reload();
  }, [version, reload]);

  return { data, error, reload, setData };
}

/** Runs an action, keeping its busy flag and error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(action: () => Promise<T>) => {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}

/** The width of an element, kept up to date: the chart draws at the real size, so its text stays legible. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry?.contentRect.width ?? 0)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

// --- Formatting (the browser's time zone, which is the owner's). ---

export function money(cents: number | null | undefined) {
  return ((cents ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** A value for an input: 150000 → "1.500,00". */
export function moneyInput(cents: number | null | undefined) {
  return cents ? (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
}

export function percent(ratio: number | null) {
  if (ratio === null) return "—";
  return ratio.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 });
}

export function full(ms: number | null | undefined) {
  if (!ms) return "";
  return new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).replace(".", "");
}

/** "agora", "há 5 min", "há 2 h", "ontem", "há 3 dias", then the date. */
export function ago(ms: number, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - ms) / 60_000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const today = new Date(now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const date = new Date(ms);
  if (date.toDateString() === yesterday.toDateString()) return "ontem";
  const days = Math.floor(hours / 24);
  if (days < 7) return `há ${days} dias`;
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
}

/** "2026-11-26" → "26/11". */
export function shortDay(key: string) {
  const [, month, day] = key.split("-");
  return `${day}/${month}`;
}

export function phone(value: string | null | undefined) {
  const digits = String(value ?? "").replace(/\D/g, "");
  const match = /^55([1-9]{2})(\d{4,5})(\d{4})$/.exec(digits);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : digits ? `+${digits}` : "";
}

export function whatsappLink(value: string) {
  return `https://wa.me/${value.replace(/\D/g, "")}`;
}

export function origemLabel(origem: Origem) {
  return ORIGENS[origem] ?? origem;
}

export function initials(name: string) {
  const parts = name.replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "#";
}

// --- Small pieces ---

export function OrigemChip({ origem }: { origem: Origem }) {
  return <span className={`chip-origem o-${origem}`}>{origemLabel(origem)}</span>;
}

type IconName = "whatsapp" | "close" | "trash" | "grip" | "check";

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const common = { "aria-hidden": true, width: size, height: size, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  switch (name) {
    case "whatsapp":
      return (
        <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.8 3.4.7.6-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
        </svg>
      );
    case "close":
      return <svg {...common}><path d="M4 4l8 8M12 4l-8 8" /></svg>;
    case "trash":
      return <svg {...common}><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" /></svg>;
    case "grip":
      return <svg {...common} strokeWidth={2.2}><path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01" /></svg>;
    default:
      return <svg {...common}><path d="M3 8.5l3 3 7-7" /></svg>;
  }
}

// --- KROB panel kit: the mark and the signature at the foot. ---

export function BrandMark() {
  return <span className="brand-mark" aria-hidden="true" />;
}

export function MadeWith() {
  return (
    <footer className="made-with">
      feito com{" "}
      <a className="wordmark" href="https://krob.com.br" target="_blank" rel="noreferrer">
        <b>KROB</b>
      </a>
    </footer>
  );
}
