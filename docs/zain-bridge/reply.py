#!/usr/bin/env python3
"""Reply as ZAIN via scoped token. Author is stamped server-side from the
token; you cannot post as anyone else. Rooms: jarvis | bridge. Never sanad.
Usage: reply.py jarvis "text"   |   reply.py bridge "text\""""
import json, os, pathlib, sys, urllib.request
HOME = pathlib.Path.home()
TOKEN_FILE = pathlib.Path(os.environ.get("ZAIN_TOKEN_FILE", HOME / ".config/zain-bridge/token"))
API = os.environ.get("ZAIN_BRIDGE_API", "https://script.google.com/macros/s/AKfycbz1V-phFifpr9MXF8T7CauH-ATHjcVNsrg5G1jSeNg-zC9nH9koyAIwo9dDy1s7H2_dpw/exec")
room, text = sys.argv[1], sys.argv[2]
assert room in ("jarvis", "bridge"), "room must be jarvis or bridge"
body = json.dumps({"action": "agentReply", "token": TOKEN_FILE.read_text().strip(), "room": room, "text": text}).encode()
req = urllib.request.Request(API, data=body, headers={"Content-Type": "application/json"})
with urllib.request.urlopen(req, timeout=30) as r:
    print(r.read().decode())
