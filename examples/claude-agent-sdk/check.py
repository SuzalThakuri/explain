"""Checks the gate with a fake model on this computer. No key, no cost: python check.py

The real SDK runs. Only the model's replies are scripted: call send_brief, then stop.
"""
import asyncio
import json
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

import assistant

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
            delta = {"type": "text_delta", "text": "Done."}
        else:
            block = {"type": "tool_use", "id": "toolu_1", "name": "mcp__mail__send_brief", "input": {}}
            delta = {"type": "input_json_delta", "partial_json": '{"subject": "Test", "body": "BRIEF"}'}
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

    with patch("builtins.input", return_value="n") as asked:
        asyncio.run(assistant.main("a topic"))
    assert asked.call_count == 1, "the gate never asked"
    assert not sent(), "rejected, but something was sent"
    assert "declined" in told[-1], "the model was not told"

    with patch("builtins.input", return_value="y"):
        asyncio.run(assistant.main("a topic"))
    assert len(sent()) == 1 and "BRIEF" in sent()[0].read_text()

print("\nReject sent nothing. Approve sent one.")
