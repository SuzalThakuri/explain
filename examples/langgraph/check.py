"""Checks the gate with a fake search and model. No keys, no network: python check.py"""
import contextlib
import io
import re
import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import assistant


def fake(reply):
    return lambda **_: SimpleNamespace(invoke=lambda _: reply)


def run(*argv, answer=None):
    """Runs the program and returns what it printed, plus the error that stopped it, if any."""
    screen, stopped = io.StringIO(), None
    with patch("sys.argv", ["assistant.py", *argv]), patch("builtins.input", side_effect=[answer]):
        with contextlib.redirect_stdout(screen):
            try:
                assistant.main()
            except (Exception, KeyboardInterrupt, SystemExit) as error:
                stopped = error
    return screen.getvalue(), stopped


page = {"title": "A page", "url": "https://example.com", "content": "Text"}
assistant.TavilySearch = fake({"results": [page]})
# \x1b[8m hides the text after it; \r returns to the start of the line and overwrites it.
assistant.ChatAnthropic = fake(SimpleNamespace(text="BRIEF\n\x1b[8mHIDDEN\x1b[0m\rCOVER"))

with tempfile.TemporaryDirectory() as folder:
    assistant.HERE = Path(folder)
    outbox = Path(folder, "outbox")
    sent = lambda: sorted(outbox.glob("*.txt")) if outbox.is_dir() else []
    thread = lambda screen: re.search(r"--resume (\w+)", screen)[1]

    screen, _ = run("a topic", answer="n")
    assert "rejected" in screen and not sent(), "rejected, but something was sent"

    screen, _ = run("a topic", answer="y")
    assert len(sent()) == 1, "approved, but not sent once"
    text = sent()[0].read_text(encoding="utf-8")
    assert "HIDDEN" in text and text in screen, "what was shown is not what was sent"
    assert all(c == "\n" or c.isprintable() for c in screen), "control characters were shown"

    # Stop the program while it waits, then answer from a fresh start.
    screen, _ = run("a topic", answer=KeyboardInterrupt)
    assert len(sent()) == 1, "sent without an answer"
    run("--resume", thread(screen), answer="y")
    assert len(sent()) == 2, "the waiting brief was lost"

    # Approve, but the send fails (a file is in the outbox's place). Each retry asks again.
    outbox.rename(Path(folder, "kept"))
    outbox.touch()
    screen, stopped = run("a topic", answer="y")
    assert isinstance(stopped, FileExistsError), stopped
    failed = thread(screen)
    outbox.unlink()
    screen, _ = run("--resume", failed, answer=KeyboardInterrupt)
    assert "may already have gone out" in screen and not sent(), "a retry must ask first"
    screen, _ = run("--resume", failed, answer="y")
    assert len(sent()) == 1 and sent()[0].read_text(encoding="utf-8") in screen
    assert "no brief" in str(run("--resume", failed)[1]), "a finished brief was offered again"

    # The same failure, but this time the person says no.
    outbox.rename(Path(folder, "kept2"))
    outbox.touch()
    failed = thread(run("a topic", answer="y")[0])
    outbox.unlink()
    assert "not sent again" in run("--resume", failed, answer="n")[0] and not sent()
    assert "no brief" in str(run("--resume", failed)[1])

    assert "Usage" in str(run("--resume")[1]), "a missing ID needs a usage line"

print("Passed: reject, approve, hidden text, stopped run, failed send, missing ID.")
