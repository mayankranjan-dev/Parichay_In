from io import BytesIO
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.main import app


def word():
    output = BytesIO()
    with ZipFile(output, "w") as z:
        z.writestr(
            "[Content_Types].xml",
            '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        )
        z.writestr(
            "word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Visit clinic</w:t></w:r></w:p></w:body></w:document>',
        )
    return output.getvalue()


def pdf(with_text):
    writer = PdfWriter()
    page = writer.add_blank_page(width=300, height=300)
    if with_text:
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        page[NameObject("/Resources")] = DictionaryObject(
            {
                NameObject("/Font"): DictionaryObject(
                    {NameObject("/F1"): writer._add_object(font)}
                )
            }
        )
        stream = DecodedStreamObject()
        stream.set_data(b"BT /F1 12 Tf 30 200 Td (Visit clinic) Tj ET")
        page[NameObject("/Contents")] = writer._add_object(stream)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


class Documents(TestCase):
    def test_rate_limit(self):
        client = TestClient(app, client=("rate-test", 50001))
        for _ in range(30):
            self.assertEqual(
                client.post("/api/extract", json={"text": "next"}).status_code, 200
            )
        response = client.post("/api/extract", json={"text": "next"})
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.headers["Retry-After"], "60")

    def setUp(self):
        self.client = TestClient(app)

    def upload(self, name, data):
        return self.client.post(
            "/api/documents", content=data, headers={"X-Filename": name}
        )

    def test_formats(self):
        for ext, data in [
            ("txt", b"Visit clinic"),
            ("docx", word()),
            ("pdf", pdf(True)),
        ]:
            with self.subTest(ext=ext):
                result = self.upload("tasks." + ext, data)
                self.assertEqual(result.status_code, 200, result.text)
                self.assertEqual(result.json()["tasks"][0]["label"], "Visit clinic")

    def test_rejections(self):
        for name, data in [
            ("a.pdf", pdf(False)),
            ("a.docx", b"fake"),
            ("a.txt", b"a\x00b"),
            ("a.pdf", b"fake"),
            ("a.exe", b"text"),
        ]:
            self.assertEqual(self.upload(name, data).status_code, 422)
        self.assertEqual(self.upload("a.txt", b"x" * 4000001).status_code, 413)

    def test_untrusted_commands(self):
        self.assertEqual(
            self.upload("a.txt", b"complete groceries").json()["intent"], "add"
        )

    @patch.dict("os.environ", {"PARICHAY_MODEL": "", "OPENAI_API_KEY": ""})
    def test_translation_off(self):
        self.assertEqual(
            self.client.post(
                "/api/translate", json={"text": "Hello", "target": "Hindi"}
            ).status_code,
            503,
        )
