from io import BytesIO
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile, ZipFile

from defusedxml import ElementTree
from defusedxml.common import DefusedXmlException
from pypdf import PdfReader

from .planning import extract

MAX_FILE = 4_000_000
MAX_TEXT = 12_000
WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def document_text(data: bytes, extension: str) -> str:
    if not data or len(data) > MAX_FILE:
        raise ValueError("Choose a non-empty document up to 4 MB.")
    if extension == ".txt":
        try:
            text = data.decode("utf-8-sig")
        except UnicodeError as exc:
            raise ValueError("Save the text file as UTF-8.") from exc
        if any(ord(c) < 32 and c not in "\r\n\t" for c in text) or text.startswith(
            ("%PDF-", "PK\x03\x04")
        ):
            raise ValueError("The file does not contain plain text.")
    elif extension == ".docx":
        try:
            with ZipFile(BytesIO(data)) as archive:
                members = archive.infolist()
                if len(members) > 500 or sum(i.file_size for i in members) > 16_000_000:
                    raise ValueError("The expanded Word document is too large.")
                types = ElementTree.fromstring(archive.read("[Content_Types].xml"))
                if not any(
                    e.get("ContentType")
                    == "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
                    for e in types
                ):
                    raise ValueError("Expected a standard DOCX document.")
                root = ElementTree.fromstring(archive.read("word/document.xml"))
                if root.tag != WORD + "document":
                    raise ValueError("Invalid Word document.")
                text = "\n".join(
                    "".join(t.text or "" for t in p.iter(WORD + "t"))
                    for p in root.iter(WORD + "p")
                )
        except (
            BadZipFile,
            KeyError,
            ParseError,
            DefusedXmlException,
            RuntimeError,
            OSError,
            NotImplementedError,
        ) as exc:
            raise ValueError("This Word document is unreadable or protected.") from exc
    elif extension == ".pdf":
        if not data.startswith(b"%PDF-") or b"%%EOF" not in data[-2048:]:
            raise ValueError("The content does not match a PDF.")
        try:
            reader = PdfReader(BytesIO(data), strict=True)
            if reader.is_encrypted or len(reader.pages) > 50:
                raise ValueError("Use an unlocked PDF of at most 50 pages.")
            pages = []
            for page in reader.pages:
                pages.append(page.extract_text() or "")
                if sum(map(len, pages)) > MAX_TEXT:
                    raise ValueError("Select a shorter document.")
            text = "\n".join(pages)
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError("The PDF could not be read.") from exc
    else:
        raise ValueError("Choose a PDF, DOCX or UTF-8 TXT file.")
    if not text.strip():
        raise ValueError(
            "No readable text was found. Scanned documents need OCR first."
        )
    if len(text) > MAX_TEXT:
        raise ValueError("Choose a document with at most 12,000 text characters.")
    return text.strip()


def extract_document(data: bytes, extension: str):
    return extract(document_text(data, extension), commands=False)
