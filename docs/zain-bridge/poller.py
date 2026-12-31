#!/usr/bin/env python3
"""Zain fast bridge poller: polls Apps Script agentPoll for jarvis + bridge
rooms with the scoped ZAIN token; writes a flag file only, no message text.
Token: ~/.config/zain-bridge/token (0600). Never logged, never printed."""
import json, os, time, urllib.request, pathlib, sys
HOME = pathlib.Path.home()
TOKEN_FILE = pathlib.Path(os.environ.get("ZAIN_TOKEN_FILE", HOME / ".config/zain-bridge/token"))
API = os.environ.get("ZAIN_BRIDGE_API", "https://script.google.com/macros/s/AKfycbz1V-phFifpr9MXF8T7CauH-ATHjcVNsrg5G1jSeNg-zC9nH9koyAIwo9dDy1s7H2_dpw/exec")
FLAG = pathlib.Path(os.environ.get("ZAIN_FLAG", HOME / "zain-bridge-flag.json"))
WM = pathlib.Path(os.environ.get("ZAIN_WATERMARKS", HOME / "zain-bridge-watermarks.json"))
INTERVAL = float(os.environ.get("ZAIN_POLL_SECS", "10"))
ROOMS = ["jarvis", "bridge"]  # never sanad; backend enforces this too

def watermarks():
    try:
        d = json.loads(WM.read_text())
        return {r: int(d.get(r, 0)) for r in ROOMS}
    except Exception:
        return {r: 0 for r in ROOMS}

def poll_room(token, room, since):
    body = json.dumps({"action": "agentPoll", "token": token, "sinceRow": since, "room": room}).encode()
    req = urllib.request.Request(API, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        out = json.loads(r.read())
    if not out.get("ok"):
        raise RuntimeError(f"agentPoll {room} rejected: {out.get('err') or out.get('auth')}")
    return {"lastRow": out["lastRow"], "newUserRows": out["newUserRows"], "since": since}

def once():
    token = TOKEN_FILE.read_text().strip()
    wm = watermarks()
    rooms = {r: poll_room(token, r, wm[r]) for r in ROOMS}
    flag = {"rooms": rooms, "newUserRows": sum(v["newUserRows"] for v in rooms.values()), "ts": int(time.time())}
    FLAG.write_text(json.dumps(flag))
    return flag

if __name__ == "__main__":
    if "--once" in sys.argv:
        print(once())
    else:
        while True:
            try:
                once()
            except Exception as e:
                print("poll error:", e, flush=True)
            time.sleep(INTERVAL)
