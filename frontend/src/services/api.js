const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const inflightGet = new Map();

export class ApiError extends Error {
  constructor(message, status = 0, detail = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function request(path, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_BASE}${path}`, { ...options, signal: controller.signal });
    let body;
    try { body = await response.json(); } catch { body = null; }
    if (!response.ok) {
      const detail = body?.detail || body?.message;
      throw new ApiError(typeof detail === "string" ? detail : `Request failed (${response.status}).`, response.status, body);
    }
    if (body === null) throw new ApiError("The server returned an unreadable response.", response.status);
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === "AbortError") throw new ApiError("The request timed out. Please try again.");
    throw new ApiError("Could not reach the RITU-AI backend. Check that it is running and try again.");
  } finally { clearTimeout(timer); }
}

function get(path, timeoutMs) {
  if (inflightGet.has(path)) return inflightGet.get(path);
  const pending = request(path, {}, timeoutMs).finally(() => inflightGet.delete(path));
  inflightGet.set(path, pending);
  return pending;
}

export const api = {
  health: () => get("/health", 5000),
  environment: (latitude, longitude) => {
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return Promise.reject(new ApiError("Valid latitude and longitude are required."));
    }
    const query = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) });
    return get(`/environment?${query}`);
  },
  seasonal: (month) => {
    if (!Number.isInteger(month) || month < 1 || month > 12) return Promise.reject(new ApiError("Month must be between 1 and 12."));
    return get(`/seasonal?month=${encodeURIComponent(month)}`);
  },
  seasonalKnowledge: (ritu) => get(`/seasonal-knowledge?ritu=${encodeURIComponent(ritu)}`),
  chat: (payload) => request("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }, 120000),
};

export const API_BASE_URL = API_BASE;
