import json
import os
import urllib.error
import urllib.request
from pathlib import Path

from google import genai
from google.genai import types


def load_env_file(path: str = ".env") -> None:
    env_path = Path(__file__).resolve().parent / path
    if not env_path.exists():
        return

    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env_file()


EXTRACTION_SYSTEM_PROMPT = """You are a data-privacy and security analyst reviewing terms and conditions / privacy policy text.

Analyze the provided document and identify clauses relevant to DATA SECURITY AND PRIVACY only. Focus on these categories:
- data_sharing: sharing/selling data with third parties, advertisers, partners
- data_retention: how long data is kept, whether it's deleted on request
- data_location: where data is stored/processed (cross-border transfers)
- tracking_consent: cookies, tracking, behavioral profiling, opt-out difficulty
- breach_notification: whether/how users are notified of data breaches
- user_rights: right to deletion, data export, access requests
- liability_arbitration: forced arbitration, class action waivers, liability limits on data misuse

For each relevant clause found, extract: category, risk_level (low/medium/high), original_text (max 40 words), and a one-sentence plain-English explanation.
Only include clauses genuinely relevant to data security/privacy - ignore unrelated legal boilerplate."""

EXTRACTION_SCHEMA = {
    "type": "object",
    "properties": {
        "clauses": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "category": {"type": "string"},
                    "risk_level": {"type": "string", "enum": ["low", "medium", "high"]},
                    "original_text": {"type": "string"},
                    "explanation": {"type": "string"},
                },
                "required": ["category", "risk_level", "original_text", "explanation"],
            },
        }
    },
    "required": ["clauses"],
}

SUMMARY_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "overall_risk": {"type": "string", "enum": ["low", "medium", "high"]},
    },
    "required": ["summary", "overall_risk"],
}


def csv_env(name: str, default: str) -> list[str]:
    value = os.getenv(name, default)
    return [item.strip() for item in value.split(",") if item.strip()]


GEMINI_MODELS = csv_env(
    "GEMINI_MODELS",
    "gemini-3.5-flash,gemini-2.5-flash,gemini-2.0-flash,gemini-1.5-flash",
)
OPENAI_MODELS = csv_env("OPENAI_MODELS", "gpt-4.1-mini,gpt-4o-mini")
GROQ_MODELS = csv_env("GROQ_MODELS", "llama-3.3-70b-versatile,llama-3.1-8b-instant")
CEREBRAS_MODELS = csv_env("CEREBRAS_MODELS", "llama-3.3-70b,llama3.1-8b")
MISTRAL_MODELS = csv_env("MISTRAL_MODELS", "mistral-small-latest,open-mistral-nemo")
OPENROUTER_MODELS = csv_env(
    "OPENROUTER_MODELS",
    "meta-llama/llama-3.3-70b-instruct:free,mistralai/mistral-7b-instruct:free",
)
PROVIDER_ORDER = csv_env(
    "LLM_PROVIDER_ORDER",
    "gemini,groq,cerebras,mistral,openrouter,openai",
)

OPENAI_COMPATIBLE_PROVIDERS = {
    "groq": {
        "api_key_env": "GROQ_API_KEY",
        "base_url": "https://api.groq.com/openai/v1/chat/completions",
        "models": GROQ_MODELS,
    },
    "cerebras": {
        "api_key_env": "CEREBRAS_API_KEY",
        "base_url": "https://api.cerebras.ai/v1/chat/completions",
        "models": CEREBRAS_MODELS,
    },
    "mistral": {
        "api_key_env": "MISTRAL_API_KEY",
        "base_url": "https://api.mistral.ai/v1/chat/completions",
        "models": MISTRAL_MODELS,
    },
    "openrouter": {
        "api_key_env": "OPENROUTER_API_KEY",
        "base_url": "https://openrouter.ai/api/v1/chat/completions",
        "models": OPENROUTER_MODELS,
    },
}


class LLMFallbackError(RuntimeError):
    pass


def is_retryable_llm_error(error: Exception) -> bool:
    status = getattr(error, "status_code", None) or getattr(error, "code", None)
    message = str(error).lower()

    if status in {404, 408, 409, 429, 500, 502, 503, 504}:
        return True

    retryable_markers = [
        "rate limit",
        "resource_exhausted",
        "quota",
        "too many requests",
        "temporarily unavailable",
        "service unavailable",
        "timeout",
        "deadline",
        "overloaded",
        "not found",
        "not supported",
        "invalid model",
        "model",
    ]
    return any(marker in message for marker in retryable_markers)


def parse_json_response(text: str, provider: str, model: str) -> dict:
    try:
        return json.loads(text)
    except json.JSONDecodeError as exc:
        raise LLMFallbackError(f"{provider}:{model} returned invalid JSON") from exc


def schema_instructions(schema: dict) -> str:
    return (
        "Return only valid JSON. Do not include markdown, comments, or extra text. "
        "The JSON must match this schema:\n"
        f"{json.dumps(schema)}"
    )


def gemini_client():
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return None
    return genai.Client(api_key=api_key)


def call_gemini(model: str, prompt: str, schema: dict, temperature: float, system_prompt: str | None = None) -> dict:
    client = gemini_client()
    if client is None:
        raise LLMFallbackError("GEMINI_API_KEY is not configured")

    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_prompt,
            response_mime_type="application/json",
            response_schema=schema,
            temperature=temperature,
        ),
    )
    return parse_json_response(response.text, "gemini", model)


def call_openai(model: str, prompt: str, schema: dict, temperature: float, system_prompt: str | None = None) -> dict:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise LLMFallbackError("OPENAI_API_KEY is not configured")

    try:
        from openai import OpenAI
    except ImportError as exc:
        raise LLMFallbackError("openai package is not installed") from exc

    client = OpenAI(api_key=api_key)
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    response = client.chat.completions.create(
        model=model,
        messages=messages,
        temperature=temperature,
        response_format={
            "type": "json_schema",
            "json_schema": {
                "name": "terms_analysis_response",
                "schema": schema,
                "strict": True,
            },
        },
    )
    return parse_json_response(response.choices[0].message.content, "openai", model)


def call_openai_compatible(
    provider: str,
    model: str,
    prompt: str,
    schema: dict,
    temperature: float,
    system_prompt: str | None = None,
) -> dict:
    config = OPENAI_COMPATIBLE_PROVIDERS[provider]
    api_key = os.getenv(config["api_key_env"])
    if not api_key:
        raise LLMFallbackError(f"{config['api_key_env']} is not configured")

    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "system", "content": schema_instructions(schema)})
    messages.append({"role": "user", "content": prompt})

    payload = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "response_format": {"type": "json_object"},
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "User-Agent": "TermsAnalyzer/1.0 (Python urllib)",
    }
    if provider == "openrouter":
        headers["HTTP-Referer"] = os.getenv("OPENROUTER_SITE_URL", "http://127.0.0.1:5173")
        headers["X-Title"] = os.getenv("OPENROUTER_APP_NAME", "PolicyPilot")

    request = urllib.request.Request(
        config["base_url"],
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        exc.status_code = exc.code
        raise RuntimeError(f"{provider}:{model} HTTP {exc.code}: {body}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"{provider}:{model} request failed: {exc}") from exc

    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMFallbackError(f"{provider}:{model} returned an unexpected response") from exc

    return parse_json_response(content, provider, model)


def configured_provider_models() -> list[tuple[str, str]]:
    providers = []
    for provider in PROVIDER_ORDER:
        if provider == "gemini" and os.getenv("GEMINI_API_KEY"):
            providers.extend(("gemini", model) for model in GEMINI_MODELS)
        elif provider == "openai" and os.getenv("OPENAI_API_KEY"):
            providers.extend(("openai", model) for model in OPENAI_MODELS)
        elif provider in OPENAI_COMPATIBLE_PROVIDERS:
            config = OPENAI_COMPATIBLE_PROVIDERS[provider]
            if os.getenv(config["api_key_env"]):
                providers.extend((provider, model) for model in config["models"])
    return providers


def call_with_fallback(prompt: str, schema: dict, temperature: float, system_prompt: str | None = None) -> dict:
    attempts = []
    providers = configured_provider_models()

    if not providers:
        raise LLMFallbackError(
            "No LLM API keys configured. Set one of GEMINI_API_KEY, GROQ_API_KEY, "
            "CEREBRAS_API_KEY, MISTRAL_API_KEY, OPENROUTER_API_KEY, or OPENAI_API_KEY."
        )

    for provider, model in providers:
        try:
            if provider == "gemini":
                return call_gemini(model, prompt, schema, temperature, system_prompt)
            if provider == "openai":
                return call_openai(model, prompt, schema, temperature, system_prompt)
            if provider in OPENAI_COMPATIBLE_PROVIDERS:
                return call_openai_compatible(provider, model, prompt, schema, temperature, system_prompt)
        except LLMFallbackError as exc:
            attempts.append(f"{provider}:{model} skipped ({exc})")
            continue
        except Exception as exc:
            attempts.append(f"{provider}:{model} failed ({exc})")
            if not is_retryable_llm_error(exc):
                raise

    raise LLMFallbackError("All configured LLM fallbacks failed: " + " | ".join(attempts))


def extract_risky_clauses(document_text: str) -> dict:
    return call_with_fallback(
        prompt=document_text,
        schema=EXTRACTION_SCHEMA,
        temperature=0.2,
        system_prompt=EXTRACTION_SYSTEM_PROMPT,
    )


def summarize_risks(clauses: list) -> dict:
    prompt = (
        "Given these flagged data-privacy clauses:\n"
        f"{json.dumps(clauses)}\n\n"
        "Write a 3-4 sentence plain-English summary a non-technical user would understand, "
        "covering the most important risks."
    )
    return call_with_fallback(
        prompt=prompt,
        schema=SUMMARY_SCHEMA,
        temperature=0.3,
    )
