"""The same code with three environments, and two broken ones that must not start."""
from settings import load_settings

for env in [{}, {"HELPDESK_ENV": "staging"}, {"HELPDESK_ENV": "staging", "HELPDESK_RATE_LIMIT": "20"},
            {"HELPDESK_ENV": "production", "GEMINI_API_KEY": "prod-key-not-real"},
            {"HELPDESK_ENV": "production"}, {"HELPDESK_ENV": "staging", "HELPDESK_CACHE_TTL_S": "one hour"}]:
    shown = {k: ("(set)" if k == "GEMINI_API_KEY" else v) for k, v in env.items()}   # never print a key
    try:
        s = load_settings(env)
        print(f"{shown}: {s['env']} routing={s['routing']} strong={s['strong_model']} rate_limit={s['rate_limit']} "
              f"cache_ttl_s={s['cache_ttl_s']}")
    except ValueError as error:
        print(f"{shown}: cannot start: {error}")
