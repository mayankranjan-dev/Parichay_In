import json
import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.assistant import AssistantRequest, analyze
from app.main import app


class AssistantTests(unittest.TestCase):
    def parse(self, text, **fields):
        with patch.dict(os.environ, {"SARVAM_API_KEY": ""}):
            return analyze(AssistantRequest(text=text, **fields))

    def test_place_requests_and_explicit_location_precedence(self):
        for text, item, anchor in (
            ("Find ATMs near Pune Airport.", "ATM", "Pune Airport"),
            ("ATMs near airport in Pune where I am right now.", "ATM", "Pune Airport"),
            (
                "Pune airport ke paas kaun sa sabse nazdeeki ATM hai?",
                "ATM",
                "Pune airport",
            ),
            (
                "Could you find bike repairs near the railway station in Surat?",
                "bike repairs",
                "Surat Railway Station",
            ),
        ):
            with self.subTest(text=text):
                result = self.parse(text)
                self.assertEqual(
                    (result.intent, result.category, result.reference, result.location),
                    ("nearby", item, anchor, "explicit"),
                )
        result = self.parse("Show me Cubbon Park in Bengaluru")
        self.assertEqual(
            (result.intent, result.category, result.city),
            ("place", "Cubbon Park", "Bengaluru"),
        )

    def test_current_location_and_session_follow_up(self):
        for text, item in (
            ("Mere aas paas koi pharmacy hai?", "Pharmacy"),
            ("मुझे पास का अस्पताल ढूंढकर दो।", "Hospital"),
            ("Find a restaurant near my current location.", "Restaurant"),
            ("I need a laundromat nearby", "laundromat"),
        ):
            with self.subTest(text=text):
                result = self.parse(text, reference="Pune Airport")
                self.assertEqual(
                    (result.intent, result.category, result.location, result.reference),
                    ("nearby", item, "current", ""),
                )
        result = self.parse("What about pharmacies?", reference="Pune Airport")
        self.assertEqual(
            (result.category, result.reference), ("Pharmacy", "Pune Airport")
        )
        result = self.parse("Near Salt Lake", pending_category="ATM")
        self.assertEqual((result.category, result.reference), ("ATM", "Salt Lake"))

    def test_directions_and_workspace_actions(self):
        result = self.parse("Take me to Pune railway station")
        self.assertEqual(
            (result.intent, result.destination), ("directions", "Pune railway station")
        )
        result = self.parse("Walking directions from Fort to Gateway of India")
        self.assertEqual(
            (result.travel, result.origin, result.destination),
            ("walking", "Fort", "Gateway of India"),
        )
        result = self.parse(
            "Get directions to Cubbon Park from my current location by metro"
        )
        self.assertEqual(
            (result.location, result.travel, result.destination),
            ("current", "transit", "Cubbon Park"),
        )
        self.assertEqual(self.parse("What is my next task?").intent, "next")
        self.assertEqual(self.parse("Take me home").intent, "home")
        self.assertEqual(self.parse("Show my saved routines").intent, "saved")
        self.assertEqual(self.parse("Open privacy settings").intent, "settings")
        self.assertEqual(self.parse("What can you do?").intent, "help")
        self.assertEqual(self.parse("Go to there").missing, "place")
        self.assertEqual(self.parse("Do that please").missing, "request")
        result = self.parse("I have finished the clinic visit")
        self.assertEqual(
            (result.intent, result.content, result.confirmation),
            ("complete", "clinic visit", True),
        )

    def test_translation_and_plan_preview(self):
        result = self.parse("Translate 'Where is the bus stop?' into Kannada.")
        self.assertEqual(
            (result.intent, result.source, result.target, result.content),
            ("translate", "en-IN", "kn-IN", "Where is the bus stop?"),
        )
        result = self.parse(
            "I have a meeting at 10 AM and need to visit a bank afterward."
        )
        self.assertTrue(result.confirmation)
        self.assertEqual(len(result.tasks), 2)
        self.assertEqual(result.tasks[0].appointment, "10:00")
        self.assertEqual(result.tasks[1].after, [result.tasks[0].id])
        self.assertEqual(self.parse("Plan my day").missing, "task")

    def test_schema_validation_and_multilingual_provider_fallback(self):
        with (
            patch("app.assistant.sarvam.configured", return_value=True),
            patch("app.assistant.sarvam.request") as upstream,
            patch(
                "app.assistant.sarvam.translation",
                return_value="Find a cafe near Marina Beach",
            ) as translate,
        ):
            upstream.return_value = {
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "intent": "directions",
                                    "destination": "Example",
                                    "url": "https://example.com",
                                }
                            )
                        }
                    }
                ]
            }
            self.assertEqual(
                analyze(AssistantRequest(text="Do that please")).intent, "ambiguous"
            )
            upstream.side_effect = HTTPException(429, "Rate limited")
            result = analyze(AssistantRequest(text="அருகில் உணவகம்", language="ta-IN"))
            self.assertEqual(
                (result.category, result.reference), ("Cafe", "Marina Beach")
            )
            translate.assert_called_once()
            upstream.reset_mock()
            self.assertEqual(
                analyze(AssistantRequest(text="Find ATMs near Pune Airport")).intent,
                "nearby",
            )
            upstream.assert_not_called()

    def test_api_rejects_invalid_payload(self):
        client = TestClient(app)
        self.assertEqual(
            client.post(
                "/api/assistant", json={"text": "hi", "coordinates": [1, 2]}
            ).status_code,
            422,
        )
        self.assertEqual(
            client.post("/api/assistant", json={"text": " "}).status_code, 422
        )
