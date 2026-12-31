# The SANAD bridge

How Nayef's SANAD room in the console reaches Sanad, and how his replies come back.
Written 31 December 2026, after the loop was tested end to end.

## What the room is

The SANAD room is the console's built-in `sanad` room. Its messages are not in the main sheet:
they live in a separate spreadsheet, id `1_bQCz44Qn8CuV98rFKKpcgcyY9usdy3vwM_My5ERWnI`,
tab `chat`, columns `time | role | text | agent`.

- The page reads that tab through the Apps Script backend (`action: history`, thread `sanad`).
- When Nayef types, the page posts `action: send` with `agent: sanad`, and the backend appends a
  row with `role: user`.
- Sanad reads and writes the same tab directly through its own Google Drive and Sheets
  connection, which runs on Nayef's account. That is the whole bridge: no relay process on any
  machine of his, no browser left open, and no new credential.

## The loop, on Sanad's side

Sanad runs a Muse scheduled task, **Sanad dashboard bridge**, every 8 minutes. In Muse it sits
under the Main chat with Sanad; "View scheduled task" shows Run history, Run now and Delete.

Each run:

1. read the `chat` tab;
2. take every row with `role: user` newer than the last row it answered;
3. append one row per message: `time` in Africa/Cairo as `yyyy-MM-dd HH:mm:ss`, `role: agent`,
   `text` (its reply), `agent: sanad`.

Rules it was given, and which it restates when asked:

- only answers to messages from that room; nothing else goes in that tab, no greetings, no
  status updates, no messages it starts itself;
- the reply is addressed to Nayef, never to itself; when he asks for specific words it uses them;
- plain text, no markdown or symbols, because the page speaks replies aloud;
- one short question when a message is unclear;
- never rewrites or deletes other rows, and never answers rows older than the point where it was
  switched on (row 47).

## Evidence it works (31 Dec 2026, Africa/Cairo)

| row | who | what |
| --- | --- | --- |
| 46 | Sanad | `SANAD BRIDGE TEST 1`, written by Sanad straight into the tab; the backend and the live page both showed it |
| 47 | room | `[تيست من زين] ...` typed as a room message |
| 48 | Sanad | `BRIDGE OK`, 63 s later, with the Muse chat closed |
| 49 | Sanad | `BRIDGE OK 2`, answering the second test |

The second test was made with the Muse tab closed, so that reply came from the scheduled task and
not from a chat that happened to be open.

## Limits worth knowing

- **Latency up to one interval.** Muse allows about 200 scheduled runs a day, which sets the
  floor at roughly every 7 to 8 minutes. A reply is not instant.
- **No memory between chats.** Sanad reads the room's own history, so recent context is there,
  but nothing from his other Muse chats.
- **The card state is not the bridge.** On the Orrery, SANAD's state is derived from board rows
  and the bridge writes none, so it reads STOOD DOWN until Sanad takes real work on the board.
- The page retries twice, at 30 s and 90 s, while it waits for a reply, so a slow answer can send
  two RETRY mails to Nayef's inbox. That is the page's own behaviour, not the bridge's.

## If it stops

1. Look at the last rows of the tab above. A `role: user` row with no `role: agent` row after it
   means the scheduled task did not run.
2. In Muse, open the Main chat with Sanad, press "View scheduled task" on **Sanad dashboard
   bridge**, and read Run history. "Run now" forces one pass.
3. To change the rules, tell Sanad in the Main chat; it rewrites the task from the chat. If the
   task is ever deleted, ask it to recreate it with the rules above.
