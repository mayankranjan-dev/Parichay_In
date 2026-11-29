import base64
import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from fastapi import HTTPException

SYNTHESIS = (
    "en-IN",
    "hi-IN",
    "mr-IN",
    "kn-IN",
    "ta-IN",
    "te-IN",
    "ml-IN",
    "bn-IN",
    "gu-IN",
    "pa-IN",
    "od-IN",
)
LANGUAGES = (*SYNTHESIS, "ur-IN", "as-IN")


def configured() -> bool:
    return bool(os.getenv("SARVAM_API_KEY", "").strip())


def request(path: str, body: dict, *, timeout: int = 15) -> dict:
    key = os.getenv("SARVAM_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Sarvam is unavailable.")
    req = Request(
        "https://api.sarvam.ai/" + path,
        data=json.dumps(body).encode(),
        headers={"api-subscription-key": key, "Content-Type": "application/json"},
    )
    try:
        with urlopen(req, timeout=timeout) as response:
            data = json.loads(response.read(2_000_000))
        if not isinstance(data, dict):
            raise TypeError
        return data
    except HTTPError as exc:
        if exc.code == 429:
            raise HTTPException(429, "Sarvam is busy. Try again shortly.") from exc
        raise HTTPException(502, "Sarvam could not complete the request.") from exc
    except (OSError, ValueError, TypeError) as exc:
        raise HTTPException(
            502, "Sarvam could not complete the request. Try again."
        ) from exc


def translation(text: str, source: str, target: str, *, timeout: int = 15) -> str:
    result = request(
        "translate",
        {
            "input": text,
            "source_language_code": source,
            "target_language_code": target,
            "model": "sarvam-translate:v1",
        },
        timeout=timeout,
    ).get("translated_text")
    if not isinstance(result, str) or not result.strip():
        raise HTTPException(502, "Sarvam did not return a translation.")
    return result


def synthesis(text: str, language: str) -> bytes:
    result = request(
        "text-to-speech",
        {
            "text": text,
            "language_code": language,
            "model": "bulbul:v3",
            "speaker": "shubh",
            "output_audio_codec": "wav",
        },
    ).get("audios")
    try:
        return base64.b64decode(result[0], validate=True)
    except (IndexError, TypeError, ValueError) as exc:
        raise HTTPException(502, "Sarvam did not return playable audio.") from exc
