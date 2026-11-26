// One function for all calls to the backend. It adds the login token for us.

const store = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode: keep going without saving */
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

export const storage = store;
export const getToken = () => store.get("token");
export const setToken = (token) => (token ? store.set("token", token) : store.remove("token"));

export async function api(path, { method = "GET", body, raw = false } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;

  let response;
  try {
    response = await fetch("/api" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Cannot reach the server. Check your connection and try again.");
  }

  // Token expired or account disabled: go back to the login page
  if (response.status === 401 && !path.startsWith("/auth/login")) {
    setToken(null);
    if (!window.location.pathname.startsWith("/login")) window.location.href = "/login";
  }
  if (raw) return response;

  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorText(data, response.status));
  return data;
}

// The server sends errors as text, or as a list when a form field is wrong.
function errorText(data, status) {
  const detail = data && data.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    const field = detail[0].loc ? detail[0].loc[detail[0].loc.length - 1] : "";
    return `Check ${field ? `"${field}"` : "the form"}: ${detail[0].msg}`;
  }
  if (status >= 500) return "The server had a problem. Please try again in a moment.";
  return "Something went wrong";
}
