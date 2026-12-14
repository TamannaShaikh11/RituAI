const API_BASE = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://aluminum-presence-gay-labels.trycloudflare.com"
).replace(/\/$/, "");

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
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
    });
    let body;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) {
      const detail = body?.detail || body?.message;
      throw new ApiError(
        typeof detail === "string"
          ? detail
          : `Request failed (${response.status}).`,
        response.status,
        body
      );
    }
    if (body === null) {
      throw new ApiError("The server returned an unreadable response.", response.status);
    }
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === "AbortError") {
      throw new ApiError("The request timed out. Please try again.");
    }
    throw new ApiError(
      "Could not reach the RITU-AI backend. Check that it is running and try again."
    );
  } finally {
    clearTimeout(timer);
  }
}

function get(path, timeoutMs) {
  if (inflightGet.has(path)) return inflightGet.get(path);
  const pending = request(path, {}, timeoutMs).finally(() => inflightGet.delete(path));
  inflightGet.set(path, pending);
  return pending;
}

async function getOpenMeteoEnvironment(latitude, longitude) {
  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180
  ) {
    throw new ApiError("Valid latitude and longitude are required.");
  }

  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
    timezone: "auto",
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params}`,
      { signal: controller.signal }
    );
    if (!response.ok) {
      throw new ApiError("The weather provider is temporarily unavailable.", response.status);
    }
    const data = await response.json();
    const current = data?.current;
    if (!current) {
      throw new ApiError("The weather provider returned no current observations.", 502);
    }

    return {
      location: { latitude, longitude },
      environment: {
        temperature_c: current.temperature_2m ?? null,
        humidity_percent: current.relative_humidity_2m ?? null,
        precipitation_mm: current.precipitation ?? null,
        wind_speed_kmh: current.wind_speed_10m ?? null,
      },
      units: data.current_units || {},
      observed_at: current.time || null,
      timezone: data.timezone || null,
      provider: "Open-Meteo",
      retrieved_at: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === "AbortError") {
      throw new ApiError("The weather request timed out. Please try again.");
    }
    throw new ApiError("Could not retrieve current weather from Open-Meteo.");
  } finally {
    clearTimeout(timer);
  }
}

function normalizeChatLanguage(question) {
  const hindiPrefix = "कृपया हिंदी में उत्तर दें। प्रश्न:";
  const hinglishPrefix = "Please answer in Hinglish (Hindi written in Latin script). Question:";

  if (question.startsWith(hindiPrefix)) {
    return { question: question.slice(hindiPrefix.length).trim(), language: "hi" };
  }
  if (question.startsWith(hinglishPrefix)) {
    return { question: question.slice(hinglishPrefix.length).trim(), language: "hinglish" };
  }
  return { question, language: "en" };
}

export const api = {
  health: async () => {
    const result = await get("/health", 5000);
    // The inference service reports "degraded" while approved RAG is unavailable.
    // A loaded model still means the backend connection itself is healthy.
    return {
      ...result,
      backend_status: result.status,
      status: result.model?.loaded === true || result.status === "ok"
        ? "ok"
        : result.status,
    };
  },

  // Weather is fetched directly from Open-Meteo because the active Colab API
  // currently exposes /health and /chat, not /environment.
  environment: getOpenMeteoEnvironment,

  // The six-Ritu calendar is currently calculated locally by rituCalendar.js.
  seasonal: async () => ({ status: "local_calendar_authoritative" }),

  // No approved knowledge endpoint is active on the Colab backend yet.
  // Return an empty result rather than displaying draft records as evidence.
  seasonalKnowledge: async () => ({ count: 0, results: [] }),

  chat: (payload) => {
    const normalized = normalizeChatLanguage(String(payload?.question || "").trim());
    return request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalized),
    }, 120000);
  },
};

export const API_BASE_URL = API_BASE;
