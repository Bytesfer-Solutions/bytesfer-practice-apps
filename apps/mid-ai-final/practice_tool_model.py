"""A practice model for the tool loop. Not AI: fixed rules, so tests are repeatable."""
import re


class PracticeToolModel:
    name = "practice-tool-model"

    def next_step(self, system, messages, tools):
        last = messages[-1]
        if last["role"] == "tool":
            result = last["result"]
            if "error" in result:
                return {"text": f"Sorry: {result['error']}"}
            if "pending_approval" in result:
                return {"text": f"I have asked a support lead to approve your refund request "
                                f"(request {result['pending_approval']}). You will get an email when it is decided."}
            if result.get("status") == "Cancelled":
                return {"text": f"Order {result['order_id']} is cancelled."}
            if "orders" in result:
                listed = "; ".join(f"{o['order_id']} {o['status']}" for o in result["orders"])
                return {"text": f"Your recent orders: {listed}."}
            return {"text": f"Order {result['order_id']} ({result['course']}) is {result['status']}."}
        cancel = re.search(r"\bcancel\b.*\b(BSO-\d{4})\b", last["text"], re.IGNORECASE)
        if cancel:
            return {"call": {"name": "cancel_order", "args": {"order_id": cancel.group(1)}}}
        refund = re.search(r"\brefund\b.*\b(BSO-\d{4})\b", last["text"], re.IGNORECASE)
        if refund:
            args = {"order_id": refund.group(1), "reason": last["text"][:200]}
            return {"call": {"name": "request_refund", "args": args}}
        if "my orders" in last["text"].lower():
            return {"call": {"name": "list_my_orders", "args": {}}}
        found = re.search(r"\b[A-Za-z]{3}-\d+\b", last["text"])
        if found:
            return {"call": {"name": "get_order", "args": {"order_id": found.group(0)}}}
        return {"text": "Please tell me your order id, for example BSO-1042."}
