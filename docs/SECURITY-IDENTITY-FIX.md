# Identity fix — setup Nayef must do

Old salt/verifier/operator key/invite were in this public repo (and git
history): treat all as compromised and rotate. Do not reuse them.

1. Apps Script > Project Settings > Script Properties, set NEW values:
   `OWNER_SALT`, `OWNER_VERIFIER`, `OPERATOR_KEY`, `INVITE_CODE`.
   (Owner verifier = SHA-256 hex of `OWNER_SALT + ":" + new password`,
   matching the existing i=0 seed path; it upgrades on first login.)
   If the `users` property already holds the owner record, change the
   owner password instead and still rotate operator key + invite.
2. Delete stale properties: `sessions`, `sess_user`, `readsessions`,
   `mtok`, `atoks` (forces everyone/agents to re-authenticate).
3. Paste the new `backend-v25.gs` into the Apps Script project and
   redeploy the web app (new version). GitHub Pages serves `index.html`
   from this repo; the Sheet "ui" tab copy, if used, must be refreshed too.
4. Zain signs up with username `zain` + the new invite code. He gets
   jarvis + bridge only, never sanad. Agents reply via `agentReply`
   with a scoped token (mintAgentToken SANAD/JARVIS/ZAIN); author is
   stamped from the token. Stop direct Sheet writes; protect ranges
   append-only where possible.
5. Old rows have no column H author and display UNKNOWN. Do not backfill
   guesses. Check Sheet File > Version history for who deleted the
   2026-12-31 test rows before changing access further.

Schema: chat tabs A time | B role | C text | D agent (room tag) |
E files | F fname | G fmime | H author (nayef|zain|sanad|jarvis|unknown).
Bridge tab: A time | B from/author | C text.
