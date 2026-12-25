# MORS Chat examples

Synthetic chats written for [MORS Chat 0.1](../../spec/chat/0.1/spec.md), free to copy (CC0). No real chat was
used. `tools/validate.py` checks them: each line against the schema, the JSON equivalent, the ids, the fork, and that
every reference hash names a document in `examples/`.

- [`lantern-closing-time.mors.jsonl`](lantern-closing-time.mors.jsonl): a solo chat with Mara, the keeper of the
  Lantern, played with the [Lantern preset](../preset/lantern.json) and the
  [Harbor Town lorebook](../lore/harbor-town.json). It shows:
  - a greeting with two swipes (the card's first message and its alternate greeting), each with its `greeting_index`;
  - a reply with two swipes that have ids (`m2a`, `m2b`), the second one active. Each swipe keeps its own `raw` text
    with the tags the preset's captures read, its stored `content` without them, its commit (the preset's template
    write `chat.visits`, its pick, and one capture record per capture that applied: `mood`, and `rumour` with its two
    operations), its activation history (`harbor/mill`; the second swipe also woke `harbor/ghosts`) and its generation
    data;
  - a hidden out-of-character message, kept on the path and left out of the prompt;
  - a reply with reasoning and a manual commit (the user set the mood by hand afterwards);
  - references with hashes: the preset by id, version and hash, the lorebook by binding, scope, rank and hash, the card
    by its hash only (cards have no id yet), the persona by name;
  - settings (option answers and an author's note) and the state head, which the commits of the active swipes give.
- [`lantern-closing-time.room.mors.jsonl`](lantern-closing-time.room.mors.jsonl): a branch of that chat. It copies
  the first three messages with the same ids, names in `fork` the reply it continues from and the swipe it followed
  (`m2`, swipe 0: no rumour was heard on this path), and goes on with its own messages (`b3`, `b4`). Its state head
  follows its own path.
- [`quay-fog.group.mors.jsonl`](quay-fog.group.mors.jsonl): a group chat with three members, one of them muted. Two
  members greet, each with a greeting message of their own (Tobin's has two swipes). One user message carries an
  attachment (an `https:` URL), one is hidden from Mara (`hidden_from`), and Tobin's reply carries a tool call.
  Mara's last reply has a second swipe that a regenerate gave to Tobin: that swipe names him in its own `speaker`,
  while the message's `speaker`, Mara, stays the default (spec §5.3).
- [`mara.card.json`](mara.card.json): the Character Card V3 that the chats reference by hash. It is here so the hash
  can be checked; it is not a MORS document.

The SHA-256 in a reference is that of the RFC 8785 form of the document's JSON (spec §7.2): for the Lantern preset,
`sha256(jcs(lantern.json))`.
