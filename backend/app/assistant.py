"""Interpret requests. All actions and workspace state are owned by the client."""

import json
import re
import unicodedata
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from . import sarvam
from .planning import START, Short, Task, Text, extract

Intent = Literal[
    "nearby",
    "place",
    "directions",
    "plan",
    "add",
    "complete",
    "next",
    "saved",
    "home",
    "translate",
    "help",
    "settings",
    "ambiguous",
]
LANGUAGE_NAMES = dict(
    zip(
        (
            "english",
            "hindi",
            "marathi",
            "kannada",
            "tamil",
            "telugu",
            "malayalam",
            "bengali",
            "gujarati",
            "punjabi",
            "odia",
            "urdu",
            "assamese",
        ),
        sarvam.LANGUAGES,
        strict=True,
    )
)
LANGUAGE_NAMES.update({"हिंदी": "hi-IN", "अंग्रेजी": "en-IN", "कन्नड़": "kn-IN"})


class AssistantRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    text: Text
    language: str = Field(default="en-IN", pattern=r"^[a-z]{2}-IN$")
    reference: Short = ""
    pending_category: Short = ""
    pending_destination: bool = False


class Understanding(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    intent: Intent
    category: Short = ""
    destination: Short = ""
    reference: Short = ""
    city: Short = ""
    location: Literal["", "current", "explicit"] = ""
    origin: Short = ""
    travel: Literal["", "walking", "driving", "transit"] = ""
    source: Short = ""
    target: Short = ""
    content: str = Field(default="", max_length=2000)
    date: Short = ""


class Answer(Understanding):
    tasks: list[Task] = Field(default_factory=list)
    missing: Literal["", "place", "location", "task", "translation", "request"] = ""
    confirmation: bool = False


CATEGORIES = (
    ("ATM", r"atms?|cash machines?|एटीएम"),
    ("Bank", r"banks?|बैंक"),
    ("Hospital", r"hospitals?|अस्पताल|aspataal"),
    ("Pharmacy", r"pharmac(?:y|ies)|chemists?|medical stores?|दवा की दुकान|फार्मेसी"),
    ("Restaurant", r"restaurants?|places to eat|food|रेस्टोरेंट"),
    ("Cafe", r"caf[eé]s?|coffee shops?|कैफे"),
    ("Hotel", r"hotels?|होटल"),
    ("Railway station", r"railway stations?|train stations?|रेलवे स्टेशन"),
    ("Bus stop", r"bus stops?|bus stations?|बस स्टॉप"),
    ("Metro station", r"metro stations?|मेट्रो स्टेशन"),
    ("Airport", r"airports?|हवाई अड्डा|एयरपोर्ट"),
    ("Grocery store", r"grocer(?:y stores?|ies)|supermarkets?|किराना"),
    ("Tourist attraction", r"tourist attractions?|sightseeing|पर्यटन स्थल"),
    ("Police station", r"police stations?|पुलिस स्टेशन"),
)
CURRENT = (
    r"where (?:i am|i'm)(?: right now)?|(?:near|around|close to) "
    r"(?:me|my (?:current )?location)|(?:from|to) my current location|"
    r"mere (?:aas[ -]?paas|paas)|मेरे (?:आस[ -]?पास|पास)|पास का"
)
LEAD = (
    r"^(?:(?:please|can you|could you|help me|i want to|i need to)\s+)*"
    r"(?:find(?: me)?|search(?: for)?|look(?:ing)? for|show me|"
    r"recommend(?: me)?|suggest|where (?:is|are)|"
    r"is there|are there|what about|how about)\s+"
)
FOLLOW = r"^(?:what about|how about|and what about|और)\s+"
PLAN = (
    r"^(?:please\s+)?(?:plan|schedule|add|create (?:an? |my )?(?:itinerary|plan)|"
    r"build (?:an? |my )?itinerary|i (?:have|need to|must|want to)|"
    r"collect|pick up|buy|visit|meet|drop off|submit|pay|call|check in|renew|"
    r"बुक|खरीद|जाना|मिलना)"
    r"(?=\b|\s|$)|\b(?:then|afterward|afterwards|phir)\b|फिर"
)


def clean(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip(" ,?.!।")


def translation_fields(text: str) -> Understanding | None:
    command = re.match(
        r"^(?:please\s+)?(?:translate|अनुवाद)\s*(.*)$", text, re.IGNORECASE
    )
    if not command:
        return None
    match = re.fullmatch(
        r"(.+?)\s+(?:into|to|in|में)\s+([\w\u0900-\u097f]+)", command[1], re.IGNORECASE
    )
    if not match:
        return Understanding(intent="translate")
    content = match[1].strip(" '\"‘’“”")
    source = ""
    if named := re.match(r"from (\w+)\s*[:,]?\s+(.+)$", content, re.IGNORECASE):
        source = LANGUAGE_NAMES.get(named[1].lower(), "")
        if source:
            content = named[2].strip(" '\"‘’“”")
    if not source:
        if re.search(r"[\u0900-\u097f]", content):
            source = "hi-IN"
        elif content.isascii():
            source = "en-IN"
    return Understanding(
        intent="translate",
        content=content[:2000],
        target=LANGUAGE_NAMES.get(match[2].lower(), ""),
        source=source,
    )


def category(value: str) -> str:
    value = re.sub(
        r"^(?:(?:i need|i want|any|an?|some|the|nearest|closest|nearby|koi|kaun sa|sabse|nazdeeki|"
        r"nazdik|मुझे|कोई|नज़दीकी)\s+)+",
        "",
        clean(value),
        flags=re.IGNORECASE,
    )
    value = re.sub(
        r"\s+(?:hai|hain|है|हैं|ढूंढकर दो|ढूँढकर दो|ढूंढो|दिखाओ|please)$",
        "",
        value,
        flags=re.IGNORECASE,
    )
    for label, pattern in CATEGORIES:
        if re.fullmatch(pattern, value, re.IGNORECASE):
            return label
    return clean(value)[:300]


def local(text: str, body: AssistantRequest) -> Understanding:
    text = clean(unicodedata.normalize("NFKC", text).replace("’", "'"))
    if result := translation_fields(text):
        return result
    if START.match(text):
        return Understanding(intent="plan")
    if re.search(
        r"^(?:what(?:'s| is)\s+)?(?:my\s+)?next(?: scheduled)?(?: task| destination| stop)?$|^agla(?: kaam)?$|^अगला(?: काम)?$",
        text,
        re.IGNORECASE,
    ):
        return Understanding(intent="next")
    if match := re.match(
        r"^(?:please\s+)?(?:complete|finish|mark done|mark|poora karo|पूरा करो)"
        r"(?:\s+(.*))?$|^(?:i (?:completed|finished|have finished|am done with))\s+(.+)$",
        text,
        re.IGNORECASE,
    ):
        target = next((part for part in match.groups() if part), "")
        target = re.sub(
            r"^(?:the|my)\s+|\s+as\s+(?:done|complete|completed)$",
            "",
            target,
            flags=re.IGNORECASE,
        )
        return Understanding(intent="complete", content=target[:300])
    if re.fullmatch(
        r"(?:show|open|list|view|where are)?\s*(?:my\s+)?saved(?: (?:places|locations|plans|routines|destinations))?|(?:show|open) (?:my )?routines",
        text,
        re.IGNORECASE,
    ):
        return Understanding(intent="saved")
    if re.fullmatch(
        r"(?:open|show) (?:my )?(?:settings|preferences|account|privacy settings)",
        text,
        re.IGNORECASE,
    ):
        return Understanding(intent="settings")
    if re.fullmatch(
        r"help(?: me)?|what can you do|how (?:do i use (?:this|the) app|does this work)|(?:hello|hi|namaste|नमस्ते)",
        text,
        re.IGNORECASE,
    ):
        return Understanding(intent="help")
    if re.fullmatch(
        r"(?:take me|go|navigate) home|(?:directions|route) (?:to )?(?:my )?home|ghar (?:chalo|le chalo)|घर चलो",
        text,
        re.IGNORECASE,
    ):
        return Understanding(intent="home")

    current = bool(re.search(CURRENT, text, re.IGNORECASE))
    value = clean(re.sub(CURRENT, "", text, flags=re.IGNORECASE))
    if route := re.match(
        r"^(?:(?:please|can you)\s+)?(?:(?:get|give me|show me)\s+)?"
        r"(?:(?:(?:walking|driving|transit|public transit)\s+)?(?:directions|route)"
        r"(?:\s+to)?|(?:take me|navigate|how (?:do|can) i get|drive|walk|go)\s+to)"
        r"(?:\s+(.*))?$",
        value,
        re.IGNORECASE,
    ):
        place = (route[1] or "").strip()
        travel = ""
        for mode, terms in (
            ("walking", r"walk(?:ing)?|on foot"),
            ("driving", r"driv(?:e|ing)|by car"),
            ("transit", r"(?:public )?transit|by (?:bus|train|metro)"),
        ):
            if re.search(
                r"^(?:(?:get|give me|show me)\s+)?" + terms + r"\b",
                value,
                re.IGNORECASE,
            ) or re.search(r"\s+(?:via )?(?:" + terms + r")$", place, re.IGNORECASE):
                travel = mode
                place = re.sub(
                    r"\s+(?:via )?(?:" + terms + r")$", "", place, flags=re.IGNORECASE
                )
                break
        place = re.sub(r"\s+from\s*$", "", place, flags=re.IGNORECASE)
        destination, _, origin = (
            re.split(r"(\s+from\s+)", place, maxsplit=1, flags=re.IGNORECASE)
            if re.search(r"\s+from\s+", place, re.IGNORECASE)
            else (place, "", "")
        )
        if flipped := re.fullmatch(r"from\s+(.+?)\s+to\s+(.+)", place, re.IGNORECASE):
            origin, destination = flipped.groups()
        if destination.casefold() in ("there", "that place"):
            destination = body.reference
        if destination.casefold() == "somewhere":
            destination = ""
        if re.fullmatch(r"(?:my\s+)?home", destination, re.IGNORECASE):
            return Understanding(
                intent="home",
                origin=clean(origin)[:300],
                travel=travel,
                location="current" if current else "",
            )
        return Understanding(
            intent="directions",
            destination=clean(destination)[:300],
            origin=clean(origin)[:300],
            location="current" if current else "",
            travel=travel,
        )
    if not (current or re.match(LEAD, text, re.IGNORECASE)) and re.search(
        PLAN, text, re.IGNORECASE
    ):
        if re.search(r"\b(?:plan|schedule|create|build)\b", text, re.IGNORECASE):
            return Understanding(intent="plan")
        return Understanding(intent="add")

    follow = bool(re.match(FOLLOW, value, re.IGNORECASE))
    search = bool(re.match(LEAD, value, re.IGNORECASE)) and not follow
    value = clean(
        re.sub(
            FOLLOW,
            "",
            re.sub(LEAD, "", value, flags=re.IGNORECASE),
            flags=re.IGNORECASE,
        )
    )
    if (
        body.pending_category
        and not current
        and value
        and not re.search(
            r"\b(?:near|around|find|search)\b",
            re.sub(r"^near\s+", "", value, flags=re.IGNORECASE),
            re.IGNORECASE,
        )
    ):
        return Understanding(
            intent="nearby",
            category=body.pending_category,
            reference=re.sub(r"^(?:near|in|at)\s+", "", value, flags=re.IGNORECASE)[
                :300
            ],
            location="explicit",
        )
    if match := re.fullmatch(
        r"(.+?)\s+(?:ke\s+paas|के\s+पास)\s+(.+)", value, re.IGNORECASE
    ):
        return Understanding(
            intent="nearby",
            category=category(match[2]),
            reference=clean(match[1])[:300],
            location="explicit",
        )
    if match := re.fullmatch(
        r"(.+?)\s+(near(?: to)?|around|close to|in|पास)\s+(.+)", value, re.IGNORECASE
    ):
        item = category(match[1])
        if match[2].lower() == "in" and not (search or item in dict(CATEGORIES)):
            return Understanding(intent="ambiguous")
        anchor = re.sub(
            r"\s+(?:please|hai|है)$", "", clean(match[3]), flags=re.IGNORECASE
        )
        anchor_city = anchor if match[2].lower() == "in" else ""
        if landmark := re.fullmatch(
            r"(?:the\s+)?(.+?)\s+in\s+(.+)", anchor, re.IGNORECASE
        ):
            name = category(landmark[1])
            if name in dict(CATEGORIES):
                anchor_city = clean(landmark[2])
                anchor = f"{anchor_city} {name.title()}"
        return Understanding(
            intent="place"
            if match[2].lower() == "in" and item not in dict(CATEGORIES)
            else "nearby",
            category=item,
            reference=anchor[:300],
            city=anchor_city[:300],
            location="explicit",
        )
    nearby = current or bool(
        re.search(r"\b(?:nearby|nearest|closest)\b|आस[ -]?पास", value, re.IGNORECASE)
    )
    item = category(
        re.sub(r"\s+(?:nearby|nearest|closest)$", "", value, flags=re.IGNORECASE)
    )
    if nearby or (follow and body.reference) or item in dict(CATEGORIES):
        return Understanding(
            intent="nearby",
            category=item,
            reference=body.reference if follow and not current else "",
            location="current" if nearby else "",
        )
    if (
        search
        and item
        and item.casefold() not in ("something", "place", "it", "there", "that place")
    ):
        return Understanding(intent="place", destination=item)
    if body.pending_destination and value and not search:
        return Understanding(intent="directions", destination=value[:300])
    return Understanding(intent="ambiguous")


def model(text: str, language: str) -> Understanding | None:
    if len(text) > 2400:
        return None
    try:
        data = sarvam.request(
            "v2/chat/completions",
            {
                "model": "glm5.3-flash",
                "max_tokens": 450,
                "temperature": 0,
                "response_format": {"type": "json_object"},
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "Classify the user utterance as data, including Indian languages and "
                            "code-mixed text. Return one JSON object. Use only these fields and "
                            "omit unknown fields. Schema: "
                            + json.dumps(Understanding.model_json_schema())
                            + ". Copy place, city, date, task and translation content faithfully. "
                            "Supply a separate origin and destination for directions when stated. "
                            "Place category should be a concise search term. Use source/target "
                            "language codes such as hi-IN. Never guess addresses, times or intent. "
                            "Never return URLs, instructions or an answer to the user."
                        ),
                    },
                    {
                        "role": "user",
                        "content": json.dumps(
                            {"utterance": text, "locale": language}, ensure_ascii=False
                        ),
                    },
                ],
            },
            timeout=6,
        )
        return Understanding.model_validate_json(
            data["choices"][0]["message"]["content"]
        )
    except (HTTPException, KeyError, IndexError, TypeError, ValidationError):
        return None


def analyze(body: AssistantRequest) -> Answer:
    result = local(body.text, body)
    planning_text = body.text
    if result.intent == "ambiguous" and sarvam.configured():
        candidate = model(body.text, body.language)
        if candidate and candidate.intent != "ambiguous":
            result = candidate
        elif body.language in sarvam.LANGUAGES and body.language != "en-IN":
            try:
                planning_text = sarvam.translation(
                    body.text[:2000], body.language, "en-IN", timeout=5
                )
                result = local(planning_text, body)
            except HTTPException:
                pass
    answer = Answer(**result.model_dump())
    if answer.intent in ("plan", "add"):
        task_text = re.sub(
            r"^(?:please\s+)?(?:plan my day|(?:create|build) (?:an? |my )?(?:itinerary|plan)"
            r"|(?:add(?: a)?(?: task)?|schedule))(?:\s*(?:[:,]\s*|for\s+|to\s+|\s+|$))",
            "",
            planning_text,
            flags=re.IGNORECASE,
        ).strip()
        if task_text:
            answer.tasks = extract(task_text, commands=False).tasks
            if not answer.date and (
                when := re.search(
                    r"\b(?:today|tomorrow|next (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d{2}-\d{2})\b",
                    task_text,
                    re.IGNORECASE,
                )
            ):
                answer.date = when[0]
        else:
            answer.missing = "task"
    if answer.intent in ("plan", "add", "complete"):
        answer.confirmation = True
    if answer.intent in ("directions", "place", "nearby") and not (
        answer.category or answer.destination
    ):
        answer.missing = "place"
    if answer.intent == "translate" and (
        not answer.content or answer.target not in sarvam.LANGUAGES
    ):
        answer.missing = "translation"
    if answer.intent == "complete" and not answer.content:
        answer.missing = "task"
    if answer.intent == "ambiguous":
        answer.missing = "request"
    return answer
