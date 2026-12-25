# 0010. MORS Chat: one portable file for a chat

Status: accepted, 2026-12-25 (the draft of the module is for review; its second pass, the same day, applies the
editors' answers to its questions).

**Context.** A long roleplay chat is where a user's work lives, and it is the one thing that does not move between
apps. The editors surveyed how thirteen apps and exports store chats (SillyTavern and a fork of it, RisuAI, Agnai,
Marinara Engine, Lumiverse, Open WebUI, the ChatGPT and Claude data exports, KoboldAI Lite, Talemate, Backyard AI
archives, and hosted services through their converters). SillyTavern's JSON Lines file is the exchange format in
practice: every roleplay app reads it and every converter writes it, but each reads a different part of it.
Swipes and their per-swipe data, branches, group rosters, the state at a fork, the lore that each reply saw, media and
reasoning are lost on the way, in different places in different apps. MORS already decides most of what a message
must hold: the history shape of the conformance cases and of the reference engine (`{swipes, active}`, `raw`,
`commit`, `manual`, `activated`, hidden messages kept on the path), commits per swipe (MORS Preset §9.5), activation
histories recorded with each message (MORS Lore §6.4), ids for every message (MORS Trace 0.3 §2.9). Nothing puts them
in one file with the chat around them.

**Decision.** MORS Chat 0.1 is a module of its own (`spec/chat/0.1/spec.md`), with these decisions:

1. **One document holds one path**: the active path, oldest first, every message with its swipes. A branch is its own,
   self-contained document that copies the shared beginning with the same message ids and names the message (and
   swipe) it continues from in `fork`, by the source chat's id. There is no list of off-path messages in a document;
   a story with all its branches is a bundle. Tree-shaped exports import as one document per leaf path, or drop the
   extra leaves with a report.
2. **Swipes** are grouped on the message (`swipes` with `active`, the shape MORS already uses), with one copy of the
   active text and everything per swipe: commit, activation history, reasoning, attachments, generation data, an
   optional swipe id and an `origin`.
3. **References**, not copies: a `refs` table for the card, personas, the preset and lorebooks (with binding, rank and
   scope), by id and version, or by the SHA-256 of the document's RFC 8785 form. Character cards have no id yet, so a
   card is identified by that hash until MORS gives cards one. Copies travel only in a bundle.
4. **Settings** in the names of the conformance case inputs; option answers and the note's text are engine inputs,
   placements are hints.
5. **State**: the commits sit on the swipes, which makes them the state log; the head snapshot and its owners sit in
   the header, in the shapes of MORS Preset §9 and MORS State 0.1 (draft) §12. No `mors.state` document inside a chat.
6. **Groups**: members with ids and `muted`; a speaker is a member id; the user's persona is recorded per message;
   one greeting message per member; optional `hidden_from` for apps that have it, its meaning left to MORS Agents.
7. **Attachments** per message or swipe, by bundle path, `https:` URL or `data:` URI.
8. **Reasoning and tool calls** per swipe, apart from the final text.
9. **Privacy**: connection data forbidden as in MORS Preset §12; a redacted chat follows MORS Trace 0.3 §3.7.
10. **JSON Lines is the file format** from 0.1, because every app already exports chats that way: line 1 the header,
    then one message per line. The same content as one JSON object is a mechanical equivalent for embedding. A bundle
    is a ZIP with the chat, its branches, its media and optionally the referenced documents.
11. **SillyTavern import and export**, field by field, with an import report; everything unmapped goes to `native`, so
    SillyTavern → MORS → SillyTavern is lossless.
12. `format` and `version`, members outside the schema only in `extensions` and `native`, on the header, messages,
    swipes and attachments.
13. Activation histories per swipe, required on accepted generations of a chat that uses lore.
14. Chat and message ids required; times with an offset; importers report the ids and times they invent.
15. Roles `user`, `assistant`, `system`, `narrator`; `hidden` is separate from the role.
16. Only `edited` and `origin: "edited"` in 0.1; edit history in `extensions`.
17. The greeting is a message with its text stored; the greeting index is a reference only.
18. Chat ids and message ids are the ids traces use; a swipe may name a trace turn.
19. `content` is the stored text, `raw` the reply text before captures; display text is never stored.

**Second pass (2026-12-25).** The editors answered the first draft's fourteen questions as recommended:

- every greeting that opens a chat, one per member that greets, replays before the chat's start-state manual commits,
  which MORS State 0.1 (draft) §8.1 now says;
- `speaker` stays on the message as the default, and a swipe may name its own, for a group regenerate that picked
  another member;
- a card stays identified by the hash of the version a chat used, with its name, until MORS defines card ids (the one
  question left open);
- an imported branch may lack its fork point: it names its source by file name in `fork.source_name`, and an importer
  given the source chat fills `fork.message`;
- until MORS Agents defines `hidden_from` for prompts, a host may leave a message out of the prompt of a member it is
  hidden from;
- `"user"` with a persona per message is enough for 0.1; user members, an ordered list of parts, edit history, lore
  settings as Lore 0.2 inputs and a trace pool are planned or deferred, each until a second app or the next version
  of the module that owns it needs them;
- the working file names stay, with no media type registered in 0.1;
- a MORS chat exported to SillyTavern carries what SillyTavern has no field for in `mors` members, on the header, each
  message and each swipe, so MORS → SillyTavern → MORS keeps every MORS member, the way MORS State carries its records
  in `mors_state`;
- importers mark every alternative they import with `origin: "imported"`, so a host knows it has no activation
  history;
- SillyTavern's tool replies before 1.20, separate hidden messages, fold into the tool calls of the reply they belong
  to, with the lines kept for the way back.

**Consequences.** A chat moves between MORS hosts with its swipes, branches, state and lore timers intact, and an
importer from SillyTavern, the common format, loses nothing on the way back; a MORS chat that goes through SillyTavern
and back loses nothing either. Engines read their inputs from the file without conversion. The draft depends on MORS
State 0.1 only for the extra commit parts; with MORS Preset alone every rule holds. Branch files repeat their shared
beginning, which costs space and buys files that read on their own. The question of an id for character cards stays
open in the specification.
