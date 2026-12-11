"""The help desk's order tools as an MCP server, for one learner set by the host (BYTESFER_USER)."""
import os
from contextlib import closing

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

from db import connect
from tools import run_tool


def make_server(session, db_path):
    server = MCPServer("bytesfer-helpdesk", instructions="Order tools for one logged-in Bytesfer Solutions learner.")

    def call(name, args):
        with closing(connect(db_path)) as conn:          # one connection per call: tools run in worker threads
            result = run_tool(conn, session, name, args)  # the same checks, policy and approval as the agent
        if "error" in result:
            raise ToolError(result["error"])
        return result

    @server.tool()
    def get_order(order_id: str) -> dict:
        """Get the status of one of the logged-in learner's orders, by id such as BSO-1042."""
        return call("get_order", {"order_id": order_id})

    @server.tool()
    def list_my_orders() -> dict:
        """List the logged-in learner's five most recent orders, newest first."""
        return call("list_my_orders", {})

    @server.tool()
    def request_refund(order_id: str, reason: str) -> dict:
        """Ask for a refund of one of the learner's orders. A support lead must approve it."""
        return call("request_refund", {"order_id": order_id, "reason": reason})

    return server


server = make_server({"email": os.environ.get("BYTESFER_USER", "")}, os.environ.get("HELPDESK_DB", "helpdesk.db"))

if __name__ == "__main__":
    server.run()   # stdio: the host starts this file and talks over stdin and stdout
