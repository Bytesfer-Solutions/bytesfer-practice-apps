"""Start the service: uvicorn main:app --port 8000"""
import logging

from app import create_app
from ask import make_model

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
app = create_app(make_model())
