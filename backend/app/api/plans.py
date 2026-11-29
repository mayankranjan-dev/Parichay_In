import json
from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel

from ..assistant import Answer, AssistantRequest, analyze
from ..planning import (
    RequestText,
    Review,
    Schedule,
    Text,
    extract,
    parse_task,
    schedule,
)
from ..providers import ask, configured

router = APIRouter()


@router.post("/assistant", response_model=Answer)
def assistant_request(body: AssistantRequest, response: Response):
    response.headers["Cache-Control"] = "no-store"
    try:
        return analyze(body)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/extract", response_model=Review)
def extract_request(body: RequestText):
    try:
        result = extract(body.text)
        if body.use_ai and result.intent == "add":
            output = json.loads(
                ask(
                    "Return a JSON array of 1 to 40 verbatim task clauses copied from the input, in original order. Do not translate or add facts.",
                    body.text,
                )
            )
            if (
                not isinstance(output, list)
                or not 1 <= len(output) <= 40
                or any(
                    not isinstance(s, str) or not s.strip() or s not in body.text
                    for s in output
                )
            ):
                raise ValueError(
                    "Provider returned invalid task clauses. Retry with local parsing."
                )
            result = Review(tasks=[parse_task(s) for s in output])
        return result
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/itinerary", response_model=Review)
def generate(body: Schedule):
    try:
        return schedule(body.tasks)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("/capabilities")
def capabilities():
    return {"language_provider": configured()}


class Translation(BaseModel):
    text: Text
    target: Literal["English", "Hindi"]


@router.post("/translate")
def translate(body: Translation):
    if not configured():
        raise HTTPException(503, "Translation requires a configured language provider.")
    try:
        return {
            "text": ask(
                "Translate the user's text into "
                + body.target
                + ". Return only the translation.",
                body.text,
            )
        }
    except ValueError as exc:
        raise HTTPException(502, str(exc)) from exc
