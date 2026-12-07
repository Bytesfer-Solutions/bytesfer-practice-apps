"""A release smoke test against a running service: the checks a container must pass before it gets traffic."""
import sys

import httpx2

CHECKS = [
    ("health", "GET", "/health", None, lambda b: b == {"status": "ok"}),
    ("a grounded answer", "POST", "/ask", {"question": "How long is a password reset link valid?"},
     lambda b: b.get("citations") == ["login-and-account#forgot-password-1"]),
    ("a refusal", "POST", "/ask", {"question": "Do you offer placement support?"}, lambda b: b.get("status") == "dont_know"),
    ("reviews are shipped", "GET", "/reviews/python-for-beginners", None, lambda b: len(b.get("reviews", [])) >= 1),
    ("usage", "GET", "/usage", None, lambda b: "tokens_left" in b),
]


def main(base_url):
    failed = 0
    with httpx2.Client(base_url=base_url, timeout=10, headers={"X-Learner-Id": "smoke-test"}) as client:
        for name, method, path, body, ok in CHECKS:
            try:
                response = client.request(method, path, json=body)
                passed = response.status_code == 200 and ok(response.json())
            except httpx2.HTTPError:
                passed = False
            failed += not passed
            print(f"{'PASS' if passed else 'FAIL'}  {name}")
    print("Smoke test passed" if not failed else f"Smoke test FAILED: {failed} check(s)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"))
