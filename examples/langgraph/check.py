"""Checks the gate with a fake search and model. No keys, no network: python check.py"""
import sqlite3
import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import assistant


def fake(reply):
    return lambda **_: SimpleNamespace(invoke=lambda _: reply)


def run(*argv, answer):
    with patch("sys.argv", ["assistant.py", *argv]), patch("builtins.input", side_effect=[answer]):
        assistant.main()


page = {"title": "A page", "url": "https://example.com", "content": "Text"}
assistant.TavilySearch = fake({"results": [page]})
assistant.ChatAnthropic = fake(SimpleNamespace(text="BRIEF"))

with tempfile.TemporaryDirectory() as folder:
    assistant.HERE = Path(folder)
    sent = lambda: list(Path(folder, "outbox").glob("*.txt"))

    run("a topic", answer="n")
    assert not sent(), "rejected, but something was sent"

    run("a topic", answer="y")
    assert len(sent()) == 1 and "BRIEF" in sent()[0].read_text()

    try:  # stop the program while it waits, then answer from a fresh start
        run("a topic", answer=KeyboardInterrupt)
    except KeyboardInterrupt:
        pass
    assert len(sent()) == 1, "sent without an answer"
    query = "SELECT thread_id FROM checkpoints ORDER BY checkpoint_id DESC LIMIT 1"
    (thread,) = sqlite3.connect(Path(folder, "research.db")).execute(query).fetchone()
    run("--resume", thread, answer="y")
    assert len(sent()) == 2

print("\nReject sent nothing. Approve sent one. A stopped run was answered later.")
