"""Start the service: HELPDESK_ENV=staging uvicorn main:app --port 8000"""
import logging

from settings import build_app, load_settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
settings = load_settings()
logging.getLogger("helpdesk.service").info("environment %s, routing %s", settings["env"], settings["routing"])
app = build_app(settings)
