import json
import os
from typing import Literal
from urllib.request import Request as UpstreamRequest
from urllib.request import urlopen
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

router = APIRouter()


def transcribe(audio: bytes, locale: str, kind: str, key: str) -> str:
    boundary = uuid4().hex
    fields = {"model": "saaras:v4", "mode": "transcribe", "language_code": locale}
    parts = [
        f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
        for name, value in fields.items()
    ]
    extension = kind.split("/")[1]
    parts.extend(
        [
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="speech.{extension}"\r\nContent-Type: {kind}\r\n\r\n'.encode(),
            audio,
            f"\r\n--{boundary}--\r\n".encode(),
        ]
    )
    request = UpstreamRequest(
        "https://api.sarvam.ai/speech-to-text",
        data=b"".join(parts),
        headers={
            "api-subscription-key": key,
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    try:
        with urlopen(request, timeout=15) as response:
            transcript = json.loads(response.read(65536))["transcript"]
        if not isinstance(transcript, str):
            raise TypeError
        return transcript.strip()[:12000]
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(502, "Sarvam could not transcribe this recording.") from exc


@router.get("/speech/providers")
def providers():
    return {"sarvam": bool(os.getenv("SARVAM_API_KEY", "").strip())}


@router.post("/speech/transcribe")
async def speech(request: Request, language: Literal["en-IN", "hi-IN"]):
    key = os.getenv("SARVAM_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Sarvam transcription is unavailable.")
    kind = request.headers.get("content-type", "").split(";")[0].lower()
    audio = await request.body()
    if not (
        (kind == "audio/webm" and audio.startswith(b"\x1a\x45\xdf\xa3"))
        or (kind == "audio/mp4" and audio[4:8] == b"ftyp")
    ):
        raise HTTPException(415, "Expected a WebM or MP4 audio recording.")
    return {"text": await run_in_threadpool(transcribe, audio, language, kind, key)}
