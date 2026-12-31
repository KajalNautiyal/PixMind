import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from privacy_scanner import scan_text_for_privacy


def test_empty_or_clean_text_returns_no_findings():
    assert scan_text_for_privacy("")["is_sensitive"] is False
    assert scan_text_for_privacy("   ")["findings"] == []
    res = scan_text_for_privacy("Happy birthday Goa beach sunset 2026")
    assert res["is_sensitive"] is False


def test_detects_and_redacts_pan_and_aadhaar():
    res = scan_text_for_privacy("Income Tax PAN ABCDE1234F and Aadhaar 1234 5678 9012")
    assert res["is_sensitive"] is True
    by_type = {f["type"]: f for f in res["findings"]}
    assert "pan" in by_type
    assert by_type["pan"]["redacted_text"] == "XXXXX1234F"
    assert "aadhaar" in by_type
    assert by_type["aadhaar"]["redacted_text"] == "XXXX XXXX 9012"


def test_16_digit_aadhaar_vid_vs_credit_card_disambiguation():
    vid_res = scan_text_for_privacy("Mera Aadhaar VID 1234 5678 9012 3456")
    vid_types = [f["type"] for f in vid_res["findings"]]
    assert "aadhaar_vid" in vid_types
    assert "credit_card" not in vid_types

    card_res = scan_text_for_privacy("VISA Debit Bank Card 4111-2222-3333-4444")
    card_types = [f["type"] for f in card_res["findings"]]
    assert "credit_card" in card_types
