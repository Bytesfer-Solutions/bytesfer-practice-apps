"""Start the MCP server for Asha over stdio and call its tools, as an MCP host would."""
import asyncio
import sys

from mcp import Client, StdioServerParameters


def show(label, result):
    print(f"{label}: is_error={result.is_error} |", result.content[0].text.replace("\n", " "))


async def main():
    params = StdioServerParameters(command=sys.executable, args=["mcp_server.py"],
                                   env={"BYTESFER_USER": "asha@example.com"})
    async with Client(params) as client:
        tools = await client.list_tools()
        print("Tools:", [t.name for t in tools.tools])
        show("Own order", await client.call_tool("get_order", {"order_id": "BSO-1042"}))
        show("Ravi's order", await client.call_tool("get_order", {"order_id": "BSO-1044"}))
        show("Bad id", await client.call_tool("get_order", {"order_id": "1042"}))
        show("Refund", await client.call_tool("request_refund", {"order_id": "BSO-1042", "reason": "wrong course"}))


asyncio.run(main())
