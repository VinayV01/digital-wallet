import { createContext, useCallback, useContext, useState } from "react";
import { api, session } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => session.get()?.user || null);

  const login = useCallback(async (identifier, password, role) => {
    const data = await api("/auth/login/", {
      method: "POST",
      body: { identifier, password, role },
      auth: false,
    });
    session.set({ access: data.access, refresh: data.refresh, user: data.user });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const s = session.get();
    try {
      if (s?.refresh) await api("/auth/logout/", { method: "POST", body: { refresh: s.refresh }, retry: false });
    } catch {
      /* ignore - we clear the local session anyway */
    }
    session.clear();
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
