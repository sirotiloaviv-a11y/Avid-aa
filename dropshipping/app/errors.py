"""Errors that are expected in normal operation and safe to show to the operator."""


class PipelineError(Exception):
    """Base class. Messages must never contain credentials."""


class InvalidAction(PipelineError):
    """The action does not apply to the product's current status."""


class ApprovalRequired(PipelineError):
    """A live action was attempted from somewhere other than Telegram."""


class GuardrailViolation(PipelineError):
    """A spend guardrail refused the action."""


class ExternalApiError(PipelineError):
    """Shopify, Meta or Telegram refused a request or could not be reached."""
