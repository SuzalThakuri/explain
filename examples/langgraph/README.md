# Research assistant with LangGraph

Search, draft, wait for a person, send. "Sending" writes a file to `outbox/`; no email leaves your computer. Needs Python 3.11 or later.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python check.py                      # tests the gate with fake services; no keys needed
export ANTHROPIC_API_KEY=your-api-key
export TAVILY_API_KEY=your-tavily-key
python assistant.py "solid-state batteries"
```

Each brief gets an ID. Close the terminal at the question and answer later with `python assistant.py --resume <ID>`. If sending fails after you approve, the same command asks you again, because the message may already have gone out. Briefs waiting for an answer are stored unencrypted in `research.db`.

Keep keys in your shell or a secrets manager, never in the code.

Checked 2026-12-29 on Python 3.12: `check.py` passes with a stand-in for search and the model. Not run with real keys.
