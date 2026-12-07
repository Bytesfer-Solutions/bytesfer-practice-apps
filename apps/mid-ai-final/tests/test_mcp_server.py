"""The MCP server, tested in-process (the lesson's Challenge)."""
import asyncio
import json

from mcp import Client

from db import connect
from mcp_server import make_server


def call(server, name, args):
    async def go():
        async with Client(server) as client:
            return await client.call_tool(name, args)
    return asyncio.run(go())


def test_the_server_offers_exactly_three_tools(tmp_path):
    async def go():
        async with Client(make_server({"email": "asha@example.com"}, tmp_path / "h.db")) as client:
            return [t.name for t in (await client.list_tools()).tools]
    assert sorted(asyncio.run(go())) == ["get_order", "list_my_orders", "request_refund"]


def test_asha_reads_her_own_order(tmp_path):
    result = call(make_server({"email": "asha@example.com"}, tmp_path / "h.db"), "get_order", {"order_id": "BSO-1042"})
    assert not result.is_error
    assert json.loads(result.content[0].text)["status"] == "Paid"


def test_ravis_order_is_not_found_for_asha(tmp_path):
    result = call(make_server({"email": "asha@example.com"}, tmp_path / "h.db"), "get_order", {"order_id": "BSO-1044"})
    assert result.is_error
    assert "No order BSO-1044 found for your account." in result.content[0].text


def test_a_refund_over_mcp_only_queues_a_request(tmp_path):
    db_path = tmp_path / "h.db"
    server = make_server({"email": "asha@example.com"}, db_path)
    result = call(server, "request_refund", {"order_id": "BSO-1042", "reason": "wrong course"})
    assert json.loads(result.content[0].text) == {"pending_approval": 1}
    conn = connect(db_path)
    assert conn.execute("SELECT status FROM orders WHERE order_id = 'BSO-1042'").fetchone()[0] == "Paid"
