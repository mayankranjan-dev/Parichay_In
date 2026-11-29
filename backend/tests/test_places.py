import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.places import Point, nearby, resolve, walking_distances


def mapped(name, lon, lat=18.58):
    return {"name": name, "city": "Pune"}, Point(lat=lat, lon=lon)


class AirportFlow(unittest.TestCase):
    def setUp(self):
        self.addCleanup(nearby.cache_clear)
        self.addCleanup(resolve.cache_clear)
        self.client = TestClient(app, client=(self._testMethodName, 50000))

    def test_airport_is_an_origin_and_meal_depends_on_the_bank(self):
        response = self.client.post(
            "/api/assistant",
            json={
                "text": (
                    "I am at pune airport and i need to go to bank first "
                    "then buy a meal at a cafe in walking distance"
                )
            },
        )
        self.assertEqual(response.status_code, 200)
        bank, cafe = response.json()["tasks"]
        self.assertEqual(
            (bank["label"], bank["category"], bank["near"], bank["destination"]),
            ("Visit a bank", "bank", "pune airport", ""),
        )
        self.assertEqual(
            (cafe["label"], cafe["category"], cafe["travel"], cafe["after"]),
            ("Buy a meal", "cafe", "walking", [bank["id"]]),
        )
        cafe["destination"] = "Mapped cafe"
        cafe["point"] = {"lon": 73.91, "lat": 18.58}
        review = self.client.post("/api/itinerary", json={"tasks": [cafe, bank]})
        self.assertEqual(review.status_code, 200)
        self.assertEqual(review.json()["tasks"][1]["point"], cafe["point"])

    def test_mapped_options_are_sorted_by_real_walking_distance(self):
        with (
            patch("app.places.mapped") as provider,
            patch("app.places.walking_distances") as routes,
        ):
            provider.side_effect = [
                [mapped("Pune Airport", 73.91)],
                [mapped("Farther Bank", 73.925), mapped("Closer Bank", 73.915)],
                [
                    mapped("Closest on map", 73.916),
                    mapped("Shortest walk", 73.920),
                    mapped("No walking route", 73.921),
                ],
            ]
            banks = self.client.post(
                "/api/places/nearby",
                json={"anchor": "Pune Airport", "category": "bank"},
            )
            self.assertEqual(banks.status_code, 200)
            items = banks.json()["places"]
            self.assertEqual(
                [item["name"] for item in items], ["Closer Bank", "Farther Bank"]
            )
            routes.return_value = [1000, 650, None]
            cafes = self.client.post(
                "/api/places/nearby",
                json={
                    "anchor": items[0]["name"],
                    "origin": items[0]["point"],
                    "category": "cafe",
                    "walking": True,
                },
            )
            self.assertEqual(cafes.status_code, 200)
            self.assertEqual(
                [item["name"] for item in cafes.json()["places"]],
                ["Shortest walk", "Closest on map"],
            )
            self.assertEqual(routes.call_args.args[0].lon, items[0]["point"]["lon"])

    def test_no_route_or_unreliable_snap_is_never_shown_as_walkable(self):
        from app.places import Option

        origin = Point(lat=18.58, lon=73.91)
        options = [Option(name="Cafe", area="", point=origin, meters=100)] * 3
        with (
            patch(
                "app.places.fetch",
                return_value={
                    "code": "Ok",
                    "sources": [{"distance": 0}],
                    "distances": [[0, 1499.5, 1501, 50]],
                    "destinations": [
                        {"distance": 0},
                        {"distance": 20},
                        {"distance": 0},
                        {"distance": 800},
                    ],
                },
            ),
            patch("app.places._last_route", -10.0),
        ):
            self.assertEqual(walking_distances(origin, options), [1500, None, None])

    def test_upstream_unavailable_has_actionable_error(self):
        with patch(
            "app.places.mapped",
            side_effect=HTTPException(503, "Place data is unavailable."),
        ):
            response = self.client.post(
                "/api/places/nearby",
                json={"anchor": "Pune Airport", "category": "bank"},
            )
        self.assertEqual(response.status_code, 503)
