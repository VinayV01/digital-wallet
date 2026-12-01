// Thin REST client: adds the JWT, refreshes it once on 401, and normalises errors.
export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "");
const KEY = "dw_session";

export const session = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || null;
    } catch {
      return null;
    }
  },
  set(value) {
    localStorage.setItem(KEY, JSON.stringify(value));
  },
  clear() {
    localStorage.removeItem(KEY);
  },
};

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let refreshing = null;

async function refreshAccess() {
  const s = session.get();
  if (!s?.refresh) return false;
  if (!refreshing) {
    refreshing = fetch(`${API_URL}/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: s.refresh }),
    })
      .then(async (r) => {
        if (!r.ok) return false;
        const data = await r.json();
        session.set({ ...s, access: data.access, refresh: data.refresh || s.refresh });
        return true;
      })
      .catch(() => false)
      .finally(() => setTimeout(() => (refreshing = null), 0));
  }
  return refreshing;
}

function expireSession() {
  session.clear();
  if (!window.location.pathname.startsWith("/login")) {
    window.location.assign("/login?expired=1");
  }
}

export async function api(path, { method = "GET", body, auth = true, retry = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const s = session.get();
  if (auth && s?.access) headers.Authorization = `Bearer ${s.access}`;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  }

  if (res.status === 401 && auth && retry) {
    if (await refreshAccess()) return api(path, { method, body, auth, retry: false });
    expireSession();
    throw new ApiError("Your session has expired. Please sign in again.", 401);
  }

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }
  if (!res.ok) {
    throw new ApiError(data?.detail || `Request failed (${res.status})`, res.status, data);
  }
  return data;
}
