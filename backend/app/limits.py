from collections import OrderedDict, deque
from time import monotonic

from starlette.responses import JSONResponse

from .documents import MAX_FILE


class RequestLimits:
    """Bound incoming bytes before JSON parsing. Buckets are ephemeral per worker."""

    def __init__(self, app):
        self.app = app
        self.buckets = OrderedDict()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        client = (scope.get("client") or ("local",))[0]
        now = monotonic()
        bucket = self.buckets.setdefault(client, deque())
        self.buckets.move_to_end(client)
        if len(self.buckets) > 4096:
            self.buckets.popitem(last=False)
        while bucket and bucket[0] <= now - 60:
            bucket.popleft()
        if len(bucket) >= 30:
            return await JSONResponse(
                {"detail": "Too many requests. Retry in a minute."},
                status_code=429,
                headers={"Retry-After": "60"},
            )(scope, receive, send)
        bucket.append(now)
        limit = {"/api/documents": MAX_FILE, "/api/speech/transcribe": 1_000_000}.get(
            scope["path"], 256_000
        )
        body = bytearray()
        while True:
            chunk = await receive()
            if chunk["type"] == "http.disconnect":
                return
            block = chunk.get("body", b"")
            if len(body) + len(block) > limit:
                return await JSONResponse(
                    {"detail": "Request exceeds the allowed size."}, status_code=413
                )(scope, receive, send)
            body.extend(block)
            if not chunk.get("more_body"):
                break
        consumed = False

        async def replay():
            nonlocal consumed
            if consumed:
                return await receive()
            consumed = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        return await self.app(scope, replay, send)
