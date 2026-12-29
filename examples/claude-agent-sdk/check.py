"""Checks the gate with a fake model on this computer. No key, no cost: python check.py

The real SDK runs. Only the model's replies are scripted: call send_brief, then stop.
"""
import asyncio
import contextlib
import io
import json
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

import assistant

# \x1b[8m hides the text after it; \r overwrites the line; a second subject line adds a header.
DRAFT = {"subject": "Test\nBcc: x@example.com", "body": "BRIEF\n\x1b[8mHIDDEN\x1b[0m\rCOVER"}
told = []  # tool results the model was given


class FakeModel(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        parts = [p for m in body.get("messages", []) if isinstance(m["content"], list) for p in m["content"]]
        results = [json.dumps(p["content"]) for p in parts if p["type"] == "tool_result"]
        told.extend(results)
        if results or not body.get("tools"):
            block, stop = {"type": "text", "text": ""}, "end_turn"
            delta = {"type": "text_delta", "text": "Done.\x1b[2J"}
        else:
            block = {"type": "tool_use", "id": "toolu_1", "name": "mcp__mail__send_brief", "input": {}}
            delta = {"type": "input_json_delta", "partial_json": json.dumps(DRAFT)}
            stop = "tool_use"
        usage = {"input_tokens": 1, "output_tokens": 1}
        message = {"id": "msg_1", "type": "message", "role": "assistant", "model": body.get("model"),
                   "content": [], "stop_reason": None, "stop_sequence": None, "usage": usage}
        self.send_response(200)
        self.send_header("content-type", "text/event-stream")
        self.end_headers()
        for kind, data in [
            ("message_start", {"message": message}),
            ("content_block_start", {"index": 0, "content_block": block}),
            ("content_block_delta", {"index": 0, "delta": delta}),
            ("content_block_stop", {"index": 0}),
            ("message_delta", {"delta": {"stop_reason": stop, "stop_sequence": None}, "usage": usage}),
            ("message_stop", {}),
        ]:
            self.wfile.write(f"event: {kind}\ndata: {json.dumps({'type': kind, **data})}\n\n".encode())


server = ThreadingHTTPServer(("127.0.0.1", 0), FakeModel)
threading.Thread(target=server.serve_forever, daemon=True).start()

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    os.environ.update(
        ANTHROPIC_BASE_URL=f"http://127.0.0.1:{server.server_port}",
        ANTHROPIC_API_KEY="fake",
        CLAUDE_CONFIG_DIR=str(Path(folder, "config")),
    )
    assistant.OUTBOX = Path(folder, "outbox")
    sent = lambda: list(assistant.OUTBOX.glob("*.txt"))


    def run(answer):
        screen = io.StringIO()
        with patch("builtins.input", return_value=answer) as asked, contextlib.redirect_stdout(screen):
            asyncio.run(assistant.main("a topic"))
        assert asked.call_count == 1, "the gate did not ask once"
        assert all(c == "\n" or c.isprintable() for c in screen.getvalue()), "control characters were shown"
        return screen.getvalue()

    run("n")
    assert not sent(), "rejected, but something was sent"
    assert "declined" in told[-1], "the model was not told"

    screen = run("y")
    assert len(sent()) == 1, "approved, but not sent once"
    text = sent()[0].read_text(encoding="utf-8")
    assert "HIDDEN" in text and text in screen, "what was shown is not what was sent"
    assert text.splitlines()[1:3] == ["Subject: Test Bcc: x@example.com", ""], "the subject added a header"

print("Passed: reject, approve, hidden text, multi-line subject.")
