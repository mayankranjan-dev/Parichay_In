"""Local errand extraction and stable scheduling. All locations are user supplied."""

import itertools
import re
from collections import Counter
from datetime import time
from typing import Annotated, Literal
from uuid import uuid4

from pydantic import BaseModel, Field, StringConstraints

Text = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=12000)
]
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]


class RequestText(BaseModel):
    text: Text
    language: Literal["en-IN", "hi-IN"] = "en-IN"
    use_ai: bool = False


class Point(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class Task(BaseModel):
    id: str = Field(default_factory=lambda: uuid4().hex, min_length=1, max_length=80)
    label: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
    ]
    destination: Short = ""
    category: Literal[
        "", "bank", "cafe", "atm", "pharmacy", "restaurant", "grocery", "hospital"
    ] = ""
    near: Short = ""
    travel: Literal["", "walking"] = ""
    point: Point | None = None
    appointment: str = Field(default="", pattern=r"^(?:|(?:[01]\d|2[0-3]):[0-5]\d)$")
    requirement: Short = ""
    needs_time: bool = False
    after: list[Short] = Field(default_factory=list, max_length=40)
    local: bool = False
    completed: bool = False


class Schedule(BaseModel):
    tasks: list[Task] = Field(min_length=1, max_length=40)


class Review(BaseModel):
    intent: Literal["add", "next", "complete", "nearby"] = "add"
    query: str = ""
    tasks: list[Task] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
CLOCK = re.compile(
    r"(?<!\w)(\d{1,2})(?::(\d{2}))?\s*(am|pm|बजे|baje)?(?!\w)", re.IGNORECASE
)
SPLIT = re.compile(
    r"(?:[;\n।]+|(?:,\s*)?(?:\b(?:and then|then|phir|fir|aur|and)\b|और|फिर)\s+|,\s+(?=[a-zA-Z]))",
    re.IGNORECASE,
)
PLACE = re.compile(r"(?:\b(?:from|at|to|near|in)\s+)(?!\d)(.+)$", re.IGNORECASE)
HINDI_PLACE = re.compile(r"^(.+?)\s+(?:से|पर|में|se|par|mein|me)\s+", re.IGNORECASE)
START = re.compile(
    r"^(?:(?:right now |currently )?i(?: am|'m) (?:currently )?(?:at|near|in)|"
    r"(?:i(?: am|'m) )?starting (?:at|from))\s+(.+?)"
    r"(?:\s*[,.;]\s*(?:and\s+)?|\s+(?:and(?: then)?|then)\s+)"
    r"(?=(?:i\b|please\b|plan\b|go\b|visit\b|buy\b|find\b|need\b|stop\b|first\b))",
    re.IGNORECASE,
)
GENERIC_PLACE = {
    "bank": "bank",
    "cafe": "cafe",
    "cafés": "cafe",
    "cafes": "cafe",
    "café": "cafe",
    "coffee shop": "cafe",
    "atm": "atm",
    "pharmacy": "pharmacy",
    "chemist": "pharmacy",
    "restaurant": "restaurant",
    "grocery store": "grocery",
    "supermarket": "grocery",
    "hospital": "hospital",
}
WALK = re.compile(
    r"\s+(?:within|in)\s+walking distance(?:\s+(?:of|from)\s+(.+))?$|\s+(?:on foot|by walking)$",
    re.IGNORECASE,
)
TASK_LEAD = re.compile(
    r"^(?:(?:i (?:need|want) to|need to|please|first)\s+)+", re.IGNORECASE
)


def apply_place(task: Task, value: str) -> None:
    value = value.strip(" ,.")
    if walking := WALK.search(value):
        task.travel = "walking"
        task.near = (walking[1] or "")[:300]
        value = value[: walking.start()]
    item, _, anchor = (
        re.split(r"(\s+near\s+)", value, maxsplit=1, flags=re.IGNORECASE)
        if re.search(r"\s+near\s+", value, re.IGNORECASE)
        else (value, "", "")
    )
    item = re.sub(
        r"^(?:(?:a|an|the|nearest|closest|nearby)\s+)+|\s+(?:first|next|afterwards?)$",
        "",
        item,
        flags=re.IGNORECASE,
    )
    if kind := GENERIC_PLACE.get(item.casefold()):
        task.category = kind
        task.near = (task.near or anchor)[:300]
        action = re.split(
            r"\s+(?:at|from|near|to|in)\s+",
            TASK_LEAD.sub("", task.label),
            maxsplit=1,
            flags=re.IGNORECASE,
        )[0]
        useful_action = re.match(
            r"^(?:buy|get|pick up|withdraw|deposit|collect|eat|have)\b",
            action,
            re.IGNORECASE,
        )
        task.label = (
            action[:1].upper() + action[1:]
            if useful_action
            and action.casefold() not in ("get", "buy", "collect", "have", "eat")
            else f"Visit {'an' if kind == 'atm' else 'a'} {item}"
        )
        return
    task.destination = value[:300]


def parse_task(clause: str) -> Task:
    clause = clause.strip(" ,.")
    if len(clause) > 500:
        raise ValueError("Split long instructions into tasks of up to 500 characters.")
    task = Task(label=clause)
    location_text = clause
    requirement = re.search(
        r"\s+(?:with|bring|carrying|लेकर|lekar)\s+(.+)$", clause, re.IGNORECASE
    )
    if requirement:
        task.requirement = requirement[1][:300]
        location_text = clause[: requirement.start()]
    for match in CLOCK.finditer(clause.translate(DIGITS)):
        hour, minute = int(match[1]), int(match[2] or 0)
        suffix = (match[3] or "").lower()
        if not (suffix or match[2]) or minute > 59 or hour > 23:
            continue
        if suffix in ("am", "pm"):
            if not 1 <= hour <= 12:
                continue
            hour = hour % 12 + 12 * (suffix == "pm")
        elif suffix in ("बजे", "baje") and 1 <= hour <= 12:
            if re.search(r"शाम|रात|shaam|raat", clause, re.IGNORECASE):
                hour = hour % 12 + 12
            elif re.search(r"सुबह|subah", clause, re.IGNORECASE):
                hour %= 12
            else:
                continue
        task.appointment = time(hour, minute).strftime("%H:%M")
        location_text = re.sub(
            r"\s+(?:at|by)\s*$", "", location_text[: match.start()], flags=re.IGNORECASE
        )
        break
    if not task.appointment and re.search(
        r"(?:\b(?:at|by)\s+\d|\d\s*(?:बजे|baje|am\b|pm\b))",
        clause.translate(DIGITS),
        re.IGNORECASE,
    ):
        task.needs_time = True
    location_text = TASK_LEAD.sub("", location_text)
    place = PLACE.search(location_text) or HINDI_PLACE.search(location_text)
    if place:
        apply_place(task, place[1])
    elif direct := re.fullmatch(
        r"(?:visit|find|stop by)\s+(.+)", location_text, re.IGNORECASE
    ):
        apply_place(task, direct[1])
    return task


def extract(text: str, commands: bool = True) -> Review:
    if commands:
        if re.fullmatch(
            r"(?:what(?:'s| is) next|next(?: task| destination)?|agla(?: kaam)?|अगला(?: काम)?)[?।.! ]*",
            text,
            re.IGNORECASE,
        ):
            return Review(intent="next")
        complete = re.fullmatch(
            r"(?:complete|finish|mark done|poora karo|पूरा करो)(?:\s+(.+))?",
            text,
            re.IGNORECASE,
        )
        if complete:
            return Review(intent="complete", query=(complete[1] or "").strip())
        nearby = re.fullmatch(
            r"(?:find nearby|nearby|aas paas|आस पास)\s+(.+)", text, re.IGNORECASE
        )
        if nearby:
            return Review(intent="nearby", query=nearby[1])
    start = ""
    if origin := START.match(text.replace("’", "'")):
        start = origin[1].strip()[:300]
        text = text[origin.end() :]
    tasks = []
    originals = []
    for phrase in SPLIT.split(text):
        phrase = phrase.strip(" ,.")
        if not phrase:
            continue
        pair = re.split(
            r"\s+(before|after)\s+", phrase, maxsplit=1, flags=re.IGNORECASE
        )
        if len(pair) == 3 and not re.match(r"\d", pair[2]):
            first, second = parse_task(pair[0]), parse_task(pair[2])
            if pair[1].lower() == "after":
                first, second = second, first
            second.after.append(first.id)
            tasks.extend([first, second])
            originals.extend(
                [pair[0], pair[2]]
                if pair[1].lower() == "before"
                else [pair[2], pair[0]]
            )
        else:
            tasks.append(parse_task(phrase))
            originals.append(phrase)
    if not 1 <= len(tasks) <= 40:
        raise ValueError("Provide between 1 and 40 short errands.")
    # Explicit sequential connectors preserve their adjacent task relationship.
    for (previous, previous_text), (current, current_text) in itertools.pairwise(
        zip(tasks, originals, strict=True)
    ):
        connector = r"and then|then|phir|fir|फिर"
        if re.search(r"\bafterwards?$", current_text, re.IGNORECASE):
            connector += "|and"
        transition = (
            re.escape(previous_text)
            + rf"\s*[,;]?\s*(?:{connector})\s+"
            + re.escape(current_text)
        )
        if (
            re.search(transition, text, re.IGNORECASE)
            and previous.id not in current.after
        ):
            current.after.append(previous.id)
    if start:
        for task in tasks:
            if task.category and not (task.near or task.after):
                task.near = start
    return Review(tasks=tasks)


def schedule(tasks: list[Task]) -> Review:
    if any(t.needs_time and not t.appointment for t in tasks):
        raise ValueError("Confirm the appointment time or mark the time as flexible.")
    ids = {task.id for task in tasks}
    if len(ids) != len(tasks):
        raise ValueError("Task IDs must be unique.")
    if any(dep not in ids for task in tasks for dep in task.after):
        raise ValueError("A prerequisite is missing. Review the task order.")
    done: set[str] = set()
    ordered: list[Task] = []
    while len(ordered) < len(tasks):
        ready = [t for t in tasks if t.id not in done and done.issuperset(t.after)]
        if not ready:
            raise ValueError(
                "Task ordering contains a cycle. Review the prerequisites."
            )
        # Keep manual positions for flexible tasks. Order available appointments by time.
        choice = ready[0]
        if choice.appointment:
            choice = min(
                (t for t in ready if t.appointment), key=lambda t: t.appointment
            )
        ordered.append(choice)
        done.add(choice.id)
    warnings = []
    times = [t.appointment for t in ordered if t.appointment]
    if any(n > 1 for n in Counter(times).values()):
        warnings.append("Two appointments share a time.")
    if times != sorted(times):
        warnings.append("A prerequisite conflicts with the appointment order.")
    if len(ordered) > 1:
        warnings.append(
            "Travel and task durations are unknown. Check appointment feasibility."
        )
    return Review(tasks=ordered, warnings=warnings)
