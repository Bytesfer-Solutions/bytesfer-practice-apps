"""Ask about an order as a logged-in learner: python ask_order.py asha@example.com "Where is BSO-1042?" """
import os
import sys

from agent import run_agent
from db import connect


def make_tool_model():
    if os.environ.get("HELPDESK_MODEL") == "llm":
        from gemini_tool_model import GeminiToolModel   # the real model, on your computer only
        return GeminiToolModel()
    from practice_tool_model import PracticeToolModel
    return PracticeToolModel()


if __name__ == "__main__":
    email, question = sys.argv[1], " ".join(sys.argv[2:])
    result = run_agent(question, connect(), {"email": email}, make_tool_model())
    for message in result["trace"]:
        if message["role"] == "model":
            print("  call:", message["call"]["name"], message["call"]["args"])
        elif message["role"] == "tool":
            print("  result:", message["result"])
    print(result["answer"], f"(steps: {result['steps']})")
