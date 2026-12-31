import io
import sys
from pathlib import Path
from unittest.mock import patch

import torch
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import app as ai_app


class _FakeClipModel:
    def encode_image(self, tensor):
        return torch.tensor([[3.0, 4.0]])

    def encode_text(self, tokens):
        return torch.tensor([[0.0, 5.0]])


class _FakeBoxes:
    def __init__(self):
        self.cls = [torch.tensor([0])]
        self.conf = [torch.tensor([0.92])]

    def __iter__(self):
        class _Item:
            def __init__(self, c, s):
                self.cls = [c]
                self.conf = [s]

        yield _Item(torch.tensor(0), torch.tensor(0.92))


class _FakeYoloResult:
    names = {0: "person"}
    boxes = _FakeBoxes()


class _FakeYoloModel:
    def predict(self, *args, **kwargs):
        return [_FakeYoloResult()]


def test_encode_text_validation_and_normalization():
    client = ai_app.app.test_client()

    bad = client.post("/ai/encode-text", json={"query": "   "})
    assert bad.status_code == 400

    with patch.object(
        ai_app,
        "get_clip_bundle",
        return_value=(_FakeClipModel(), lambda img: torch.zeros((3, 224, 224)), lambda q: q),
    ):
        ok = client.post("/ai/encode-text", json={"query": "sunset beach"})
        assert ok.status_code == 200
        data = ok.get_json()
        assert data["embedding"] == [0.0, 1.0]


def test_analyze_search_validation_and_output():
    client = ai_app.app.test_client()

    bad = client.post("/ai/analyze-search")
    assert bad.status_code == 400

    buf = io.BytesIO()
    Image.new("RGB", (32, 32), color=(255, 0, 0)).save(buf, format="JPEG")
    buf.seek(0)

    with (
        patch.object(
            ai_app,
            "get_clip_bundle",
            return_value=(_FakeClipModel(), lambda img: torch.zeros((3, 224, 224)), lambda q: q),
        ),
        patch.object(ai_app, "get_yolo_model", return_value=_FakeYoloModel()),
    ):
        ok = client.post(
            "/ai/analyze-search",
            data={"image": (buf, "test.jpg")},
            content_type="multipart/form-data",
        )
        assert ok.status_code == 200
        data = ok.get_json()
        assert abs(data["clip_embedding"][0] - 0.6) < 1e-5
        assert abs(data["clip_embedding"][1] - 0.8) < 1e-5
        assert data["tags"] == ["person"]
        assert data["objects"][0]["label"] == "person"
