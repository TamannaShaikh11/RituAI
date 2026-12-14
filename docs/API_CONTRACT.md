# RITU-AI frontend API contract audit

Audited from `backend/.venv/main.py` in this workspace on 2026-12-13. That file is under the Python virtual environment directory; it is the only FastAPI source found. This document records the existing implementation and the additional backend capabilities the frontend needs. It does not claim those capabilities exist.

The frontend base URL is `VITE_API_BASE_URL`, defaulting to `http://127.0.0.1:8000`.

## Existing endpoints

| Method and path | Request | Response / behavior | Frontend use |
| --- | --- | --- | --- |
| `GET /health` | No body | `{ "status": "ok" }` | Connection state indicator |
| `GET /environment?latitude={number}&longitude={number}` | Latitude `[-90,90]`; longitude `[-180,180]` | `location.{latitude,longitude}`, `environment.{temperature_c,humidity_percent,precipitation_mm,wind_speed_kmh}`, `units`, `observed_at`, `timezone`, `provider`, `retrieved_at` | Real current measurements. Provider is Open-Meteo. No baseline/history returned. Provider errors produce HTTP 502. |
| `GET /seasonal?month={1..12}` | Optional month; if omitted, server month | `month`, `ritu`, `season_months`, `guna`, `ahara`, `vihara`, `status` | Health check only. `status` is `prototype_data_pending_source_validation`; prototype prose is not rendered as approved evidence. Its whole-month mapping does not match the frontend midpoint calendar exactly. |
| `GET /seasonal-knowledge?ritu={name}&concept={name}` | Optional Ritu and one optional concept: `General`, `Guna`, `Ahara`, `Vihara`, `Dosha`, `Ritucharya` | `{ "count": number, "results": [record] }`. Record fields include `id`, `ritu`, `concept`, `content`, `source`, `interpretation_notes`, `validation_status`. The handler returns only records with `validation_status == "reviewed"`. | One request per selected Ritu; records are filtered into the eight stage views. Empty results remain explicit. A backend `reviewed` status is not represented as expert approval because the response has no `expert_approval` field. |
| `POST /chat` | `{ "question": string (1..2000 chars), "ritu": string|null, "environment": object|null }` | A JSON object with required `answer`; service errors include 503 if `RITU_AI_INFERENCE_URL` is unset, 504 on timeout, and 502 on provider errors or invalid response. | Session conversation through FastAPI. Optional `evidence` or `safety` response fields are not part of the current documented schema and are only shown if supplied in structured form. |

## Not implemented in the inspected backend

- `POST /weather` does not exist. The frontend uses the existing `GET /environment` contract.
- Historical/default weather baseline and measured-vs-baseline comparison are not returned.
- No rule-engine Guna interpretation or environmental–seasonal alignment endpoint exists.
- The `/seasonal` month mapping is marked prototype and does not expose configured transition dates.
- No Ritu Sandhi transition endpoint or transition dates are returned. The frontend uses the specified mid-month calendar boundaries locally (15th of Jan, Mar, May, Jul, Sep, Nov); this midpoint interpretation should be confirmed by the project owner/backend configuration.
- `/chat` does not declare a `language` request field, validated evidence schema, or safety decision field. The frontend preserves the request shape and prefixes the question with a language instruction for Hindi/Hinglish. Explicit language, safety, and evidence fields should be added to a versioned backend contract for reliable behavior.
- The knowledge response has no `expert_approval`, `claim_scope`, Sanskrit original, translator, publisher, edition, or `source_url` guarantee. The UI only renders supplied source fields and never fabricates missing citation details.

## Suggested backend contract additions

Before the frontend can expose these as computed backend results, define versioned schemas for: `POST /weather` (or formally adopt `/environment`), an approved rule-engine interpretation/alignment result, configured seasonal boundary dates and Sandhi state, a historical baseline with its period/provider, and `/chat` language + structured evidence + explicit safety outcome. Include explicit approval/review states and citations in evidence records. Do not treat the current prototype fields as approved content.
