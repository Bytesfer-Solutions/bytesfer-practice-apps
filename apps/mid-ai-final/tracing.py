"""Tracing with OpenTelemetry: one span per request, a child span per step. Never the question's text."""
from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor

tracer = trace.get_tracer("helpdesk")


def setup_tracing(exporter):
    """Send every finished span to exporter. Safe to call more than once in one process."""
    provider = trace.get_tracer_provider()
    if not isinstance(provider, TracerProvider):
        provider = TracerProvider(resource=Resource.create({"service.name": "helpdesk"}))
        trace.set_tracer_provider(provider)
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    return provider
