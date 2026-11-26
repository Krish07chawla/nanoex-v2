// Keeps the logged-in user in one place so every page can use it.

import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  // If a token is saved from last time, find out who it belongs to
  useEffect(() => {
    if (!getToken()) return;
    api("/auth/me")
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const data = await api("/auth/login", { method: "POST", body: { email, password } });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  // Returns {pending: true, message} when a trader must wait for approval
  async function register(form) {
    const data = await api("/auth/register", { method: "POST", body: form });
    if (!data.token) return { pending: true, message: data.message };
    setToken(data.token);
    setUser(data.user);
    return { pending: false, user: data.user };
  }

  function logout() {
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export const HOME = { STUDENT: "/app", TRADER: "/app/teach", ADMIN: "/app/admin" };
