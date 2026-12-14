from datetime import datetime, timezone
import os
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="RITU-AI API")

# Month-based prototype mapping.
# These Gregorian month boundaries are approximate and require validation
# against the seasonal framework selected for the project.
RITU_DATA = {
    1: {
        "ritu": "Shishira",
        "season_months": "January–February",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    2: {
        "ritu": "Shishira",
        "season_months": "January–February",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    3: {
        "ritu": "Vasanta",
        "season_months": "March–April",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    4: {
        "ritu": "Vasanta",
        "season_months": "March–April",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    5: {
        "ritu": "Grishma",
        "season_months": "May–June",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    6: {
        "ritu": "Grishma",
        "season_months": "May–June",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    7: {
        "ritu": "Varsha",
        "season_months": "July–August",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    8: {
        "ritu": "Varsha",
        "season_months": "July–August",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    9: {
        "ritu": "Sharad",
        "season_months": "September–October",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    10: {
        "ritu": "Sharad",
        "season_months": "September–October",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    11: {
        "ritu": "Hemanta",
        "season_months": "November–December",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
    12: {
        "ritu": "Hemanta",
        "season_months": "November–December",
        "guna": "Prototype interpretation pending source validation",
        "ahara": "Seasonal food guidance to be added from validated sources",
        "vihara": "Seasonal lifestyle guidance to be added from validated sources",
    },
}

# Add only content checked against the selected source text.
# Do not add generated or unverified citations as source records.
#
# Record structure:
# {
#     "id": "unique-record-id",
#     "ritu": "Vasanta",
#     "concept": "Guna",  # Guna, Ahara, or Vihara
#     "content": "Verified explanation or faithful translation",
#     "source": {
#         "text": "Classical text title",
#         "section": "Section/chapter",
#         "verse": "Verse or passage identifier",
#         "edition_or_translation": "Edition/translator details",
#     },
#     "interpretation_notes": "Notes distinguishing source text from explanation",
#     "validation_status": "reviewed",  # e.g. pending_review / reviewed
# }
SEASONAL_KNOWLEDGE = [
    {
        "id": "test-general-001",
        "ritu": "General",
        "concept": "General",
        "content": "TEST RECORD — replace this with source-verified content.",
        "source": {
            "text": "Pending source selection",
            "section": "Pending",
            "verse": "Pending",
            "edition_or_translation": "Pending"
        },
        "interpretation_notes": "Temporary endpoint test only.",
        "validation_status": "draft"
    }
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"message": "RITU-AI backend is running"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/seasonal")
def get_seasonal(
    month: int | None = Query(default=None, ge=1, le=12)
):
    if month is None:
        month = datetime.now().month

    return {
        "month": month,
        **RITU_DATA[month],
        "status": "prototype_data_pending_source_validation",
    }


@app.get("/seasonal-knowledge")
def get_seasonal_knowledge(
    ritu: str | None = None,
    concept: str | None = Query(
        default=None,
        pattern="^(General|Guna|Ahara|Vihara|Dosha|Ritucharya)$",
    ),
):
    """Return reviewed, source-traceable seasonal knowledge only."""
    # Draft records must never be exposed as verified knowledge.
    results = [
        item for item in SEASONAL_KNOWLEDGE
        if item.get("validation_status") == "reviewed"
    ]

    if ritu:
        results = [
            item for item in results
            if item.get("ritu") == ritu or item.get("ritu") == "General"
        ]

    if concept:
        results = [
            item for item in results
            if item.get("concept") == concept or item.get("concept") == "General"
        ]

    return {"count": len(results), "results": results}


@app.get("/environment")
async def get_environment(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
):
    url = "https://api.open-meteo.com/v1/forecast"

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": [
            "temperature_2m",
            "relative_humidity_2m",
            "precipitation",
            "wind_speed_10m",
        ],
        "timezone": "auto",
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, params=params)
            response.raise_for_status()
            weather = response.json()
    except httpx.HTTPError:
        raise HTTPException(
            status_code=502,
            detail="Environmental data provider is temporarily unavailable.",
        )

    current = weather.get("current")
    if not current:
        raise HTTPException(
            status_code=502,
            detail="The provider did not return current environmental data.",
        )

    return {
        "location": {
            "latitude": latitude,
            "longitude": longitude,
        },
        "environment": {
            "temperature_c": current.get("temperature_2m"),
            "humidity_percent": current.get("relative_humidity_2m"),
            "precipitation_mm": current.get("precipitation"),
            "wind_speed_kmh": current.get("wind_speed_10m"),
        },
        "units": weather.get("current_units", {}),
        "observed_at": current.get("time"),
        "timezone": weather.get("timezone"),
        "provider": "Open-Meteo",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
    }

class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    ritu: str | None = None
    environment: dict[str, Any] | None = None


@app.post("/chat")
async def chat(request: ChatRequest):
    """Forward a chat request to the separately hosted AyurParam inference API.

    Set RITU_AI_INFERENCE_URL to the full inference endpoint URL, and optionally
    RITU_AI_INFERENCE_TOKEN to a shared bearer token. The Colab inference service
    will be implemented as the next integration step.
    """
    inference_url = os.getenv("RITU_AI_INFERENCE_URL")
    if not inference_url:
        raise HTTPException(
            status_code=503,
            detail=(
                "AyurParam inference service is not configured. "
                "Set RITU_AI_INFERENCE_URL after starting the Colab inference API."
            ),
        )

    headers = {}
    inference_token = os.getenv("RITU_AI_INFERENCE_TOKEN")
    if inference_token:
        headers["Authorization"] = f"Bearer {inference_token}"

    payload = {
        "query": request.question,
        "ritu": request.ritu,
        "environment": request.environment,
    }

    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                inference_url,
                json=payload,
                headers=headers,
            )
            response.raise_for_status()
            result = response.json()
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="AyurParam inference timed out. Please try again.",
        )
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"AyurParam inference service returned HTTP {exc.response.status_code}.",
        )
    except (httpx.HTTPError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Could not reach or read a response from the AyurParam inference service.",
        )

    if not isinstance(result, dict) or "answer" not in result:
        raise HTTPException(
            status_code=502,
            detail="AyurParam inference service returned an unexpected response format.",
        )

    return result
