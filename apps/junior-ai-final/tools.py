"""The agent's tools. The learner's email always comes from the session, never from the model."""
import logging
import re
import sqlite3

from approvals import queue_approval

log = logging.getLogger("helpdesk.tools")

TOOL_SCHEMAS = [
    {
        "name": "get_order",
        "description": "Get the status of one of the logged-in learner's orders.",
        "parameters": {"type": "object",
                       "properties": {"order_id": {"type": "string", "description": "Order id like BSO-1042"}},
                       "required": ["order_id"]},
    },
    {
        "name": "list_my_orders",
        "description": "List the logged-in learner's five most recent orders, newest first.",
        "parameters": {"type": "object", "properties": {}, "required": []},
    },
    {
        "name": "request_refund",
        "description": "Ask for a refund of one of the logged-in learner's orders. A support lead must approve it.",
        "parameters": {"type": "object",
                       "properties": {"order_id": {"type": "string", "description": "Order id like BSO-1042"},
                                      "reason": {"type": "string", "description": "The learner's reason, in their words"}},
                       "required": ["order_id", "reason"]},
    },
]

ORDER_ID = re.compile(r"^BSO-\d{4}$")


def get_order(conn, session, order_id):
    row = conn.execute(
        "SELECT order_id, course, seats, total_inr, status, placed_on FROM orders"
        " WHERE order_id = ? AND email = ?", (order_id, session["email"])).fetchone()
    if row is None:
        return {"error": f"No order {order_id} found for your account."}
    return dict(row)


def list_my_orders(conn, session):
    rows = conn.execute(
        "SELECT order_id, course, status, placed_on FROM orders WHERE email = ?"
        " ORDER BY placed_on DESC LIMIT 5", (session["email"],)).fetchall()
    return {"orders": [dict(row) for row in rows]}


TOOLS = {"get_order": get_order, "list_my_orders": list_my_orders}

# What each tool may do: "read" runs at once; "approval" is queued for a support lead.
TOOL_POLICY = {"get_order": "read", "list_my_orders": "read", "request_refund": "approval"}


def check_args(name, args):
    """An error message for bad arguments, or None if they are fine."""
    schema = next((t for t in TOOL_SCHEMAS if t["name"] == name), None)
    if schema is None:
        return f"Unknown tool {name}."
    expected = set(schema["parameters"]["properties"])
    if set(args) != expected:
        allowed = ", ".join(sorted(expected)) or "none"
        return f"{name} needs exactly these arguments: {allowed}."
    if "order_id" in args and not ORDER_ID.fullmatch(str(args["order_id"])):
        return "order_id must look like BSO-1042."
    if "reason" in args and not 1 <= len(str(args["reason"])) <= 200:
        return "reason must be 1 to 200 characters."
    return None


TOOL_DOWN = "The order system is not answering right now. Please try again in a few minutes."


def run_tool(conn, session, name, args):
    problem = check_args(name, args)
    if problem:
        return {"error": problem}
    try:
        if TOOL_POLICY[name] == "approval":
            order = get_order(conn, session, args["order_id"])   # only the learner's own orders
            if "error" in order:
                return order
            return {"pending_approval": queue_approval(conn, session, name, args)}
        return TOOLS[name](conn, session, **args)
    except sqlite3.Error as error:          # the database failed; our own bugs still crash
        log.warning("tool %s failed: %s", name, error)
        return {"error": TOOL_DOWN}
