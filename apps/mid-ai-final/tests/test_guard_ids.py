"""Indian ID numbers are personal data too (the lesson's Challenge)."""
from guard_output import check_output, redact


def test_a_pan_is_redacted():
    assert redact("My PAN is ABCDE1234F.") == "My PAN is [PAN removed]."


def test_an_aadhaar_style_number_is_redacted_whole():
    assert redact("Aadhaar 2345 6789 0123 and 234567890123.") == "Aadhaar [Aadhaar removed] and [Aadhaar removed]."


def test_course_codes_coupons_and_order_ids_stay():
    text = "PY101 with WELCOME10 on order BSO-1042."
    assert check_output(text) == (text, [])


def test_a_redaction_is_reported_as_a_problem():
    assert check_output("PAN ABCDE1234F")[1] == ["personal data removed"]
