#!/usr/bin/env python3
"""Generate Zain's scoped token LOCALLY. Token stays in
~/.config/zain-bridge/token (0600) and is never printed.
Only the SHA-256 hash is printed: send ONLY that hash to Nayef/Sanad
for owner-only enrollment (enrollAgentTokenHash, agent=ZAIN)."""
import hashlib, os, pathlib, secrets
d = pathlib.Path.home() / ".config/zain-bridge"
d.mkdir(parents=True, exist_ok=True)
os.chmod(d, 0o700)
token = "a" + secrets.token_hex(32)
f = d / "token"
f.write_text(token)
os.chmod(f, 0o600)
print("token saved:", f, "(0600, not printed)")
print("hash to send Nayef/Sanad:", hashlib.sha256(token.encode()).hexdigest())
