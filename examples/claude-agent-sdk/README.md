# Research assistant with the Claude Agent SDK

It searches the web, writes a short brief, then asks you before sending. "Sending" writes a file to `outbox/`; no email leaves your computer. Needs Python 3.10 or later.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python check.py                      # tests the gate with a fake model; no key needed
export ANTHROPIC_API_KEY=your-api-key
python assistant.py "solid-state batteries"
```

Keep the key in your shell or a secrets manager, never in the code. The SDK does not read `.env` files by itself.

The `CanUseToolShadowedWarning` about WebSearch and WebFetch is expected: those two are meant to run without asking.

Checked 2026-12-29 on Python 3.12: `check.py` passes against a local stand-in for the model. Not run with a real key or live search.
