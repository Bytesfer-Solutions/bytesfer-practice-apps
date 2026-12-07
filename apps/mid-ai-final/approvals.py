"""Actions that wait for a support lead: queue them, then decide each one exactly once."""
import json
from datetime import date

REFUND_DAYS = 7


def queue_approval(conn, session, tool, args):
    cursor = conn.execute(
        "INSERT INTO approvals (tool, args, email, status) VALUES (?, ?, ?, 'pending')",
        (tool, json.dumps(args), session["email"]))
    conn.commit()
    return cursor.lastrowid


def refund_problem(order, today):
    """Why this order cannot be refunded (from the refunds document), or None."""
    if order is None:
        return "the order does not exist"
    if order["status"] != "Paid":
        return f"the order is {order['status']}, not Paid"
    if order["total_inr"] == 0:
        return "free courses cannot be refunded"
    if (today - date.fromisoformat(order["placed_on"])).days > REFUND_DAYS:
        return "the payment is older than 7 days"
    return None


def close(conn, approval_id, status, lead):
    conn.execute("UPDATE approvals SET status = ?, decided_by = ? WHERE id = ?", (status, lead, approval_id))
    conn.commit()


def decide(conn, approval_id, lead, approve, today):
    row = conn.execute("SELECT * FROM approvals WHERE id = ?", (approval_id,)).fetchone()
    if row is None or row["status"] != "pending":
        return {"error": f"Request {approval_id} is not waiting for a decision."}
    if not approve:
        close(conn, approval_id, "rejected", lead)
        return {"status": "rejected", "reason": "rejected by the support lead"}
    args = json.loads(row["args"])
    order = conn.execute("SELECT * FROM orders WHERE order_id = ? AND email = ?",
                         (args["order_id"], row["email"])).fetchone()
    problem = refund_problem(order, today)
    if problem:
        close(conn, approval_id, "rejected", lead)
        return {"status": "rejected", "reason": problem}
    conn.execute("UPDATE orders SET status = 'Refund requested' WHERE order_id = ?", (order["order_id"],))
    close(conn, approval_id, "approved", lead)
    return {"status": "approved", "order_id": order["order_id"]}


def decide_as(conn, approval_id, person, approve, today):
    """decide(), but only for a support lead, and never on their own request."""
    if person.get("role") != "support_lead":
        return {"error": "Only a support lead can decide refund requests."}
    row = conn.execute("SELECT email FROM approvals WHERE id = ?", (approval_id,)).fetchone()
    if row is not None and row["email"] == person["email"]:
        return {"error": "You cannot decide your own request."}
    return decide(conn, approval_id, person["email"], approve, today)
