import json
import os
from urllib.request import Request as UpstreamRequest
from urllib.request import urlopen
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from .. import sarvam

router = APIRouter()


def transcribe(
    audio: bytes, locale: str, kind: str, key: str, mode: str = "transcribe"
) -> str:
    boundary = uuid4().hex
    fields = {"model": "saaras:v4", "mode": mode, "language_code": locale}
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
    return {
        "sarvam": sarvam.configured(),
        "transcription": sarvam.LANGUAGES,
        "translation": sarvam.LANGUAGES,
        "synthesis": sarvam.SYNTHESIS,
    }


@router.post("/speech/transcribe")
async def speech(request: Request, language: str, codemix: bool = False):
    key = os.getenv("SARVAM_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Sarvam transcription is unavailable.")
    if language not in sarvam.LANGUAGES:
        raise HTTPException(422, "Unsupported transcription language.")
    kind = request.headers.get("content-type", "").split(";")[0].lower()
    audio = await request.body()
    if not (
        (kind == "audio/webm" and audio.startswith(b"\x1a\x45\xdf\xa3"))
        or (kind == "audio/wav" and audio[:4] == b"RIFF" and audio[8:12] == b"WAVE")
        or (kind == "audio/mp4" and audio[4:8] == b"ftyp")
    ):
        raise HTTPException(415, "Expected a WebM or MP4 audio recording.")
    args = (audio, language, kind, key)
    if codemix:
        args = (*args, "codemix")
    return {"text": await run_in_threadpool(transcribe, *args)}


class TranslationRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    source: str
    target: str


@router.post("/speech/translate")
def translate(body: TranslationRequest):
    if (
        body.source not in sarvam.LANGUAGES
        or body.target not in sarvam.LANGUAGES
        or body.source == body.target
    ):
        raise HTTPException(422, "Choose two different supported languages.")
    return {"text": sarvam.translation(body.text, body.source, body.target)}


class SynthesisRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    language: str


@router.post("/speech/synthesize")
def synthesize(body: SynthesisRequest):
    if body.language not in sarvam.SYNTHESIS:
        raise HTTPException(422, "Sarvam playback is unavailable in this language.")
    return Response(
        sarvam.synthesis(body.text, body.language),
        media_type="audio/wav",
        headers={"Cache-Control": "no-store"},
    )
