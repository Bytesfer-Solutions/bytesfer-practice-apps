"""The real model for the tool loop: Gemini function calling (on your computer only, 18+)."""
from google import genai
from google.genai import types

MODEL = "gemini-3.5-flash-lite"


class GeminiToolModel:
    name = MODEL

    def __init__(self):
        self.client = genai.Client()   # reads GEMINI_API_KEY from the environment

    def next_step(self, system, messages, tools):
        contents = []
        for m in messages:
            if m["role"] == "user":
                part = types.Part.from_text(text=m["text"])
            elif m["role"] == "model":
                part = types.Part.from_function_call(name=m["call"]["name"], args=m["call"]["args"])
            else:
                part = types.Part.from_function_response(name=m["name"], response={"result": m["result"]})
            contents.append(types.Content(role="user" if m["role"] != "model" else "model", parts=[part]))
        config = types.GenerateContentConfig(
            system_instruction=system,
            tools=[types.Tool(function_declarations=tools)],
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True))
        reply = self.client.models.generate_content(model=MODEL, contents=contents, config=config)
        if reply.function_calls:
            call = reply.function_calls[0]
            return {"call": {"name": call.name, "args": dict(call.args or {})}}
        return {"text": reply.text}
