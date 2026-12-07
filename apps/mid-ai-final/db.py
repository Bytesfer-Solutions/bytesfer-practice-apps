"""The help desk's practice orders database (made-up data, practice prices)."""
import sqlite3

SCHEMA = """
CREATE TABLE orders (
    order_id  TEXT PRIMARY KEY,
    email     TEXT NOT NULL,
    course    TEXT NOT NULL,
    seats     INTEGER NOT NULL,
    total_inr INTEGER NOT NULL,
    status    TEXT NOT NULL,
    placed_on TEXT NOT NULL
);
CREATE TABLE approvals (
    id         INTEGER PRIMARY KEY,
    tool       TEXT NOT NULL,
    args       TEXT NOT NULL,
    email      TEXT NOT NULL,
    status     TEXT NOT NULL,
    decided_by TEXT
);
"""

ORDERS = [
    ("BSO-1041", "asha@example.com", "Introduction to Python", 1, 0, "Paid", "2026-11-02"),
    ("BSO-1042", "asha@example.com", "JavaScript for Professionals", 2, 1998, "Paid", "2026-11-20"),
    ("BSO-1043", "asha@example.com", "SOC Analyst: Logs, SIEM and Incident Response", 1, 1999, "Payment failed", "2026-11-22"),
    ("BSO-1044", "ravi@example.com", "Responsive Web Design", 1, 799, "Paid", "2026-11-21"),
    ("BSO-1045", "ravi@example.com", "JavaScript for Professionals", 1, 999, "Refund requested", "2026-11-19"),
]


def connect(path=":memory:"):
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    if not conn.execute("SELECT name FROM sqlite_master WHERE name = 'orders'").fetchone():
        conn.executescript(SCHEMA)
        conn.executemany("INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?)", ORDERS)
        conn.commit()
    return conn
