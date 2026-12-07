"""Tests for the settings per environment (the lesson's Challenge)."""
import pytest

from settings import load_settings


def test_development_is_the_default():
    settings = load_settings({})
    assert (settings["env"], settings["routing"], settings["cache_ttl_s"]) == ("development", "cheap", 0)


def test_numbers_can_be_overridden_and_must_be_numbers():
    assert load_settings({"HELPDESK_ENV": "staging", "HELPDESK_RATE_LIMIT": "20"})["rate_limit"] == 20
    with pytest.raises(ValueError, match="HELPDESK_CACHE_TTL_S must be a number"):
        load_settings({"HELPDESK_ENV": "staging", "HELPDESK_CACHE_TTL_S": "one hour"})


def test_an_unknown_environment_does_not_start():
    with pytest.raises(ValueError, match="HELPDESK_ENV must be one of"):
        load_settings({"HELPDESK_ENV": "prod"})


def test_production_needs_the_real_models_key():
    with pytest.raises(ValueError, match="set GEMINI_API_KEY"):
        load_settings({"HELPDESK_ENV": "production"})
    assert load_settings({"HELPDESK_ENV": "production", "GEMINI_API_KEY": "not-real"})["strong_model"] == "llm"


def test_routing_can_be_switched_off_but_not_misspelt():
    assert load_settings({"HELPDESK_ENV": "staging", "HELPDESK_ROUTING": "cheap"})["routing"] == "cheap"
    with pytest.raises(ValueError, match="routing must be cheap or cascade"):
        load_settings({"HELPDESK_ENV": "staging", "HELPDESK_ROUTING": "cascde"})
