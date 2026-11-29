"""Small, user-triggered searches of mapped places and walking routes."""

import json
import math
import re
from functools import lru_cache
from threading import Lock
from time import monotonic
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, ValidationError

from .planning import Point, Short

router = APIRouter()
PHOTON = "https://photon.komoot.io/api/"
FOOT = "https://routing.openstreetmap.de/routed-foot/table/v1/driving/"
USER_AGENT = "PARICHAY-In (https://github.com/mayankranjan-dev/Parichay_In)"
CATEGORIES = {
    "bank": ("bank", "amenity:bank"),
    "cafe": ("cafe", "amenity:cafe"),
    "atm": ("atm", "amenity:atm"),
    "pharmacy": ("pharmacy", "amenity:pharmacy"),
    "restaurant": ("restaurant", "amenity:restaurant"),
    "grocery": ("supermarket", "shop:supermarket"),
    "hospital": ("hospital", "amenity:hospital"),
}
WALK_LIMIT = 1500
_lock = Lock()
_last_route = -10.0


class PlaceSearch(BaseModel):
    category: str
    anchor: Short
    walking: bool = False
    origin: Point | None = None


class Option(BaseModel):
    name: str
    area: str
    point: Point
    meters: int


class Options(BaseModel):
    anchor: str
    places: list[Option]
    distance: str


def fetch(url: str) -> dict:
    try:
        req = Request(
            url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
        )
        with urlopen(req, timeout=5) as res:
            value = json.loads(res.read(350_000))
        if isinstance(value, dict):
            return value
    except (OSError, ValueError):
        pass
    raise HTTPException(
        503, "Place data is temporarily unavailable. Try again or open Google Maps."
    )


def mapped(params: dict) -> list[tuple[dict, Point]]:
    data = fetch(PHOTON + "?" + urlencode(params))
    rows = []
    for feature in data.get("features", []):
        try:
            props = feature["properties"]
            lon, lat = feature["geometry"]["coordinates"]
            if isinstance(props.get("name"), str) and props["name"].strip():
                rows.append((props, Point(lat=lat, lon=lon)))
        except (AttributeError, KeyError, TypeError, ValueError, ValidationError):
            continue
    return rows


def straight_line(a: Point, b: Point) -> int:
    lat1, lat2 = map(math.radians, (a.lat, b.lat))
    dy, dx = map(math.radians, (b.lat - a.lat, b.lon - a.lon))
    distance = (
        math.sin(dy / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dx / 2) ** 2
    )
    return round(12_742_000 * math.asin(min(1, math.sqrt(distance))))


def normalized(text: str) -> str:
    return " ".join(re.findall(r"\w+", text.casefold()))


@lru_cache(maxsize=128)
def resolve(anchor: str) -> tuple[str, Point]:
    rows = mapped({"q": anchor, "limit": 4})
    if not rows:
        raise HTTPException(
            404,
            "I couldn't locate that starting point. Add a more specific place or address.",
        )
    exact = [row for row in rows if normalized(row[0]["name"]) == normalized(anchor)]
    candidates = exact or rows
    props, point = candidates[0]
    if any(straight_line(point, other) > 10_000 for _, other in candidates[1:]):
        raise HTTPException(
            422, "Which city or neighborhood is your starting point in?"
        )
    return props["name"], point


def walking_distances(origin: Point, options: list[Option]) -> list[int | None]:
    global _last_route
    coords = ";".join(
        f"{p.lon:.5f},{p.lat:.5f}" for p in [origin, *(item.point for item in options)]
    )
    params = urlencode({"sources": 0, "annotations": "distance"})
    with _lock:
        now = monotonic()
        if now - _last_route < 1:
            raise HTTPException(429, "Walk lookup is busy. Try again in a moment.")
        _last_route = now
    data = fetch(f"{FOOT}{coords}?{params}")
    try:
        source = data["sources"][0]["distance"]
        distances = data["distances"][0][1:]
        ends = data["destinations"][1:]
        if (
            data["code"] != "Ok"
            or len(ends) != len(options)
            or len(distances) != len(options)
        ):
            raise ValueError
        if source > 150:
            return [None] * len(options)
        return [
            round(distance)
            if distance is not None
            and 0 <= distance <= WALK_LIMIT
            and end["distance"] <= 150
            else None
            for distance, end in zip(distances, ends, strict=True)
        ]
    except (KeyError, IndexError, TypeError, ValueError, OverflowError) as exc:
        raise HTTPException(
            503, "Walking routes are unavailable. Check the route in Google Maps."
        ) from exc


@lru_cache(maxsize=256)
def nearby(category: str, lat: float, lon: float, walking: bool) -> tuple[Option, ...]:
    origin = Point(lat=lat, lon=lon)
    radius = WALK_LIMIT if walking else 3500
    dy = radius / 111_000
    dx = min(180, dy / max(0.01, math.cos(math.radians(lat))))
    bounds = (
        max(-180, lon - dx),
        max(-90, lat - dy),
        min(180, lon + dx),
        min(90, lat + dy),
    )
    query, tag = CATEGORIES[category]
    rows = mapped(
        {
            "q": query,
            "osm_tag": tag,
            "lat": lat,
            "lon": lon,
            "bbox": ",".join(f"{value:.6f}" for value in bounds),
            "limit": 15,
        }
    )
    options = []
    for props, point in rows:
        distance = straight_line(origin, point)
        name = props["name"].strip()[:150]
        if distance > radius or any(
            normalized(option.name) == normalized(name)
            and straight_line(option.point, point) < 60
            for option in options
        ):
            continue
        area = ", ".join(
            dict.fromkeys(
                props[key].strip()
                for key in ("street", "locality", "district", "city")
                if isinstance(props.get(key), str) and props[key].strip()
            )
        )[:145]
        options.append(Option(name=name, area=area, point=point, meters=distance))
    options.sort(key=lambda item: item.meters)
    if walking and options:
        options = [
            item.model_copy(update={"meters": distance})
            for item, distance in zip(
                options, walking_distances(origin, options), strict=True
            )
            if distance is not None
        ]
        options.sort(key=lambda item: item.meters)
    return tuple(options[:4])


@router.post("/places/nearby", response_model=Options)
def search(body: PlaceSearch, response: Response):
    response.headers["Cache-Control"] = "no-store"
    if body.category not in CATEGORIES or not body.anchor:
        raise HTTPException(422, "Choose a place category and starting point.")
    anchor, point = (body.anchor, body.origin) if body.origin else resolve(body.anchor)
    return Options(
        anchor=anchor,
        places=list(
            nearby(
                body.category, round(point.lat, 5), round(point.lon, 5), body.walking
            )
        ),
        distance="walking" if body.walking else "straight-line",
    )
