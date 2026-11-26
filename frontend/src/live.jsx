// Live prices and pop-up messages. One WebSocket for the whole app.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useAuth } from "./auth";

const LiveContext = createContext({ prices: {}, info: {}, stocks: [], toasts: [], notify: () => {} });

// Open a WebSocket with a one-time ticket (the login token never goes in the address)
export async function openSocket(query = "") {
  const { ticket } = await api("/auth/ws-ticket", { method: "POST" });
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return new WebSocket(`${scheme}://${window.location.host}/ws?ticket=${encodeURIComponent(ticket)}${query}`);
}

export function LiveProvider({ children }) {
  const { user } = useAuth();
  const [prices, setPrices] = useState({});
  const [info, setInfo] = useState({});
  const [stocks, setStocks] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [connected, setConnected] = useState(false);
  const listeners = useRef(new Set());

  const notify = useCallback((text, kind = "info") => {
    const id = Date.now() + Math.random();
    setToasts((old) => [...old.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((old) => old.filter((t) => t.id !== id)), 6000);
  }, []);

  const dismiss = (id) => setToasts((old) => old.filter((t) => t.id !== id));

  // Pages can listen for personal events (order filled, alert) to refresh their data
  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  function readSnapshot(data) {
    setPrices(data.prices || {});
    setInfo({
      source: data.source,
      delayed: data.delayed,
      market_open: data.market_open,
      market_reason: data.market_reason,
      next_open: data.next_open,
      updated_at: data.updated_at,
    });
  }

  useEffect(() => {
    if (!user) return;
    let socket;
    let timer;
    let stopped = false;
    let tries = 0;

    api("/market/quotes")
      .then((data) => {
        setStocks(data.stocks);
        readSnapshot(data);
      })
      .catch(() => {});

    async function connect() {
      try {
        socket = await openSocket();
      } catch {
        if (!stopped) timer = setTimeout(connect, Math.min(15000, 2000 * ++tries));
        return;
      }
      socket.onopen = () => {
        tries = 0;
        setConnected(true);
      };
      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === "prices") readSnapshot(data);
        else if (data.message) {
          notify(data.message, data.type === "alert" ? "alert" : "order");
          listeners.current.forEach((fn) => fn(data));
        }
      };
      socket.onclose = () => {
        setConnected(false);
        if (!stopped) timer = setTimeout(connect, Math.min(15000, 2000 * ++tries));
      };
    }
    connect();

    return () => {
      stopped = true;
      clearTimeout(timer);
      if (socket) socket.close();
    };
  }, [user, notify]);

  return (
    <LiveContext.Provider value={{ prices, info, stocks, toasts, notify, dismiss, subscribe, connected }}>
      {children}
    </LiveContext.Provider>
  );
}

export const useLive = () => useContext(LiveContext);

// Run a callback when an order fills or an alert fires for this user
export function useLiveEvents(callback) {
  const { subscribe } = useLive();
  const saved = useRef(callback);
  saved.current = callback;
  useEffect(() => subscribe((event) => saved.current(event)), [subscribe]);
}
