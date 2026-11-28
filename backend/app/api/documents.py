from pathlib import PurePath
from urllib.parse import unquote

from fastapi import APIRouter, Header, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from ..documents import extract_document
from ..planning import Review

router = APIRouter()


@router.post("/documents", response_model=Review)
async def upload(request: Request, x_filename: str = Header(max_length=1000)):
    extension = PurePath(unquote(x_filename)).suffix.lower()
    try:
        return await run_in_threadpool(
            extract_document, await request.body(), extension
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
