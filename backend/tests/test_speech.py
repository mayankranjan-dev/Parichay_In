from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app


class SpeechTests(TestCase):
    def setUp(self):
        self.client = TestClient(app)

    @patch.dict("os.environ", {"SARVAM_API_KEY": ""})
    def test_keyless(self):
        self.assertEqual(
            self.client.get("/api/speech/providers").json(), {"sarvam": False}
        )
        response = self.client.post("/api/speech/transcribe?language=hi-IN")
        self.assertEqual(response.status_code, 503)

    @patch.dict("os.environ", {"SARVAM_API_KEY": "test-fixture"})
    @patch("app.api.speech.transcribe", return_value="Collect my parcel")
    def test_recording_validation(self, transcribe):
        url = "/api/speech/transcribe?language=en-IN"
        headers = {"content-type": "audio/webm"}
        self.assertEqual(
            self.client.post(url, content=b"invalid", headers=headers).status_code, 415
        )
        self.assertEqual(
            self.client.post(
                url, content=b"x" * 1_000_001, headers=headers
            ).status_code,
            413,
        )
        recording = b"\x1a\x45\xdf\xa3fixture"
        response = self.client.post(url, content=recording, headers=headers)
        self.assertEqual(response.json(), {"text": "Collect my parcel"})
        transcribe.assert_called_once_with(
            recording, "en-IN", "audio/webm", "test-fixture"
        )
