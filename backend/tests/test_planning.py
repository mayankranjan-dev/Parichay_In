import unittest

from fastapi.testclient import TestClient

from app.main import app


class PlanningTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def extract(self, text):
        response = self.client.post("/api/extract", json={"text": text})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_locales(self):
        for source, place in [
            ("Collect parcel from Post Office", "Post Office"),
            ("बैंक से पैसे निकालो फिर दूध खरीदो", "बैंक"),
            ("market se sabzi lo aur parcel collect karo", "market"),
        ]:
            self.assertEqual(self.extract(source)["tasks"][0]["destination"], place)

    def test_sequence(self):
        tasks = self.extract(
            "Collect file from office then visit clinic at 3 pm with ID"
        )["tasks"]
        self.assertEqual(tasks[1]["appointment"], "15:00")
        self.assertEqual(tasks[1]["requirement"], "ID")
        self.assertEqual(tasks[1]["after"], [tasks[0]["id"]])
        response = self.client.post("/api/itinerary", json={"tasks": tasks[::-1]})
        self.assertEqual(response.json()["tasks"], tasks)

    def test_conflict_and_cycle(self):
        tasks = self.extract("Visit clinic at 14:00 and call office at 14:00")["tasks"]
        self.assertTrue(
            self.client.post("/api/itinerary", json={"tasks": tasks}).json()["warnings"]
        )
        tasks[0]["after"] = [tasks[0]["id"]]
        self.assertEqual(
            self.client.post("/api/itinerary", json={"tasks": tasks}).status_code, 422
        )

    def test_commands(self):
        self.assertTrue(self.extract("visit clinic at 5")["tasks"][0]["needs_time"])
        for text, intent in [
            ("next", "next"),
            ("पूरा करो दूध", "complete"),
            ("nearby pharmacy", "nearby"),
        ]:
            self.assertEqual(self.extract(text)["intent"], intent)
        self.assertEqual(
            self.extract("collect groceries")["tasks"][0]["destination"], ""
        )
