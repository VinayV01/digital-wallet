import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

export function formatMoney(value, currency = "LRD") {
  const n = Number(value || 0);
  return `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function qs(params) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== "ALL") p.set(k, v);
  });
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Fetch `path` and optionally poll it every `interval` ms (keeps portals in sync). */
export function useApi(path, { interval = 0 } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const pathRef = useRef(path);
  pathRef.current = path;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const d = await api(pathRef.current);
      setData(d);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [path, load]);

  useEffect(() => {
    if (!interval) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load(true);
    }, interval);
    return () => clearInterval(id);
  }, [interval, load]);

  return { data, error, loading, reload: load, setData };
}

export const POLL_MS = 5000;
