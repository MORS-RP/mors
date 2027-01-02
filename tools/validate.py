#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
# Copyright 2026 The MORS contributors
"""Repository checks for MORS: schemas, examples, fixtures, links.

Usage: python3 tools/validate.py            (from the repository root; needs `jsonschema`)
Exit code 0 when everything passes, 1 otherwise.
"""
import glob
import hashlib
import json
import os
import re
import sys

from jsonschema import Draft202012Validator

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ID_BASE = "https://mors-rp.org/schemas/"
CONNECTION_NAMES = {"api_key", "apiKey", "secret_key", "access_token", "password", "proxy", "proxy_password",
                    "reverse_proxy", "endpoint", "custom_url", "api_url", "base_url"}
problems = []


def author_data(pointer, key):
    """Keys a creator chooses are not checked: Preset §12 (placement-switch cases, inside a variable's default) and
    Lore §3.2 (inside `book.state` and an entry's `activation.when`); State §17.2 adds entry `effects` values, and a
    `mors.state` document holds only chat values (§12)."""
    parts = pointer.split("/")[1:]
    if len(parts) >= 2 and parts[-2] == "cases" and "placement" in parts:
        return True
    if len(parts) > 2 and parts[0] == "book" and parts[1] == "state":
        return True
    if len(parts) > 4 and parts[0] == "entries" and parts[2] == "activation" and parts[3] == "when":
        return True
    if len(parts) > 3 and parts[0] == "entries" and parts[2] == "effects":
        return True
    if len(parts) > 1 and parts[0] in ("head", "log"):
        return True
    return len(parts) >= 3 and parts[0] == "variables" and parts[2] in ("default", "fallback") and len(parts) > 3


def fail(msg):
    problems.append(msg)


def rel(path):
    return os.path.relpath(path, ROOT)


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:  # noqa: BLE001
        fail(f"{rel(path)}: not valid JSON ({e})")
        return None


def walk_keys(value, path=""):
    if isinstance(value, dict):
        for k, v in value.items():
            yield f"{path}/{k}", k
            yield from walk_keys(v, f"{path}/{k}")
    elif isinstance(value, list):
        for i, v in enumerate(value):
            yield from walk_keys(v, f"{path}/{i}")


def with_refs(schema, store):
    """A validator whose $refs to other MORS schemas (by their $id, such as Lore 0.2's to State's $defs) resolve
    locally, never over the network."""
    try:
        from referencing import Registry, Resource  # jsonschema >= 4.18
        registry = Registry().with_resources((i, Resource.from_contents(s)) for i, s in store.items())
        return Draft202012Validator(schema, registry=registry)
    except ImportError:
        from jsonschema import RefResolver
        return Draft202012Validator(schema, resolver=RefResolver.from_schema(schema, store=store))


def check_schemas():
    validators = {}
    loaded = []
    for path in sorted(glob.glob(os.path.join(ROOT, "schemas", "*", "*", "schema.json"))):
        schema = load(path)
        if schema is None:
            continue
        module, version = path.split(os.sep)[-3:-1]
        want = f"{ID_BASE}{module}/{version}/schema.json"
        if schema.get("$id") != want:
            fail(f"{rel(path)}: $id is {schema.get('$id')!r}, expected {want!r}")
        try:
            Draft202012Validator.check_schema(schema)
        except Exception as e:  # noqa: BLE001
            fail(f"{rel(path)}: invalid schema ({e.message if hasattr(e, 'message') else e})")
            continue
        loaded.append((module, version, schema))
    store = {s["$id"]: s for _, _, s in loaded if isinstance(s.get("$id"), str)}
    for module, version, schema in loaded:
        validators[(module, version)] = with_refs(schema, store)
    return validators


def validate_doc(validator, path, doc):
    for err in sorted(validator.iter_errors(doc), key=lambda e: list(e.path)):
        fail(f"{rel(path)}: {'/'.join(map(str, err.path)) or '(root)'}: {err.message}")


def check_documents(validators):
    targets = []
    for path in glob.glob(os.path.join(ROOT, "examples", "**", "*.json"), recursive=True):
        if os.path.basename(path).endswith(STATE_FRAGMENTS):
            continue  # State fragments have no `format`; check_state_fragments checks them
        if path.endswith(CARD_SUFFIX):
            continue  # character cards that chat examples refer to (Chat §7.2); check_chats checks them
        targets.append(path)
    for path in glob.glob(os.path.join(ROOT, "tests", "*", "presets", "*.json")):
        targets.append(path)
    # lore fixture books (Lore §8): the static-check cases break §3.1 rules, never the schema. books-0.2 also holds the
    # State members of presets that the Lore 0.2 cases bind (`*.preset-state.json`), checked with the cases
    for pattern in (("tests", "lore", "books", "*.json"), ("tests", "lore", "books-0.2", "*.json"),
                    ("tests", "lore", "native", "*", "books", "*.json")):
        targets.extend(p for p in glob.glob(os.path.join(ROOT, *pattern)) if not p.endswith(".preset-state.json"))
    for path in sorted(targets):
        doc = load(path)
        if not isinstance(doc, dict):
            continue
        fmt, version = doc.get("format"), doc.get("version")
        module = {"mors.preset": "preset", "mors.lore": "lore", "mors.trace": "trace", "mors.state": "state", "mors.chat": "chat",
                  "mors.agent": "agents"}.get(fmt)
        if module is None:
            fail(f"{rel(path)}: unknown format {fmt!r}")
            continue
        v = validators.get((module, version))
        if v is None:
            fail(f"{rel(path)}: no schema for {fmt} {version}")
            continue
        validate_doc(v, path, doc)
        # Trace 0.3 is a strict extension of 0.2: a 0.2 trace is a valid 0.3 trace once its version changes
        if module == "trace" and version == "0.2" and ("trace", "0.3") in validators:
            validate_doc(validators[("trace", "0.3")], path + " (as Trace 0.3)", {**doc, "version": "0.3"})
        for p, key in walk_keys(doc):
            if key in CONNECTION_NAMES and not author_data(p, key):
                fail(f"{rel(path)}: {p}: reserved connection field name {key!r} (Preset §12)")
    # the example inside each Lore spec
    for version in ("0.1", "0.2"):
        spec = os.path.join(ROOT, "spec", "lore", version, "spec.md")
        if os.path.exists(spec):
            m = re.search(r"## 10\. Example\n\n```json\n(.*?)\n```", open(spec, encoding="utf-8").read(), re.S)
            if m and ("lore", version) in validators:
                example = json.loads(m.group(1))
                if example.get("version") != version:
                    fail(f"{rel(spec)}: the section 10 example is version {example.get('version')!r}")
                validate_doc(validators[("lore", version)], spec + " (section 10)", example)


# State examples that are fragments of host documents (examples/state/README.md), by file-name suffix
STATE_FRAGMENTS = (".preset-state.json", ".lore-fragment.json", ".card-seeds.json")


def state_def(validators, name):
    """A validator for one of the State schema's $defs (the refs inside it are local)."""
    v = validators.get(("state", "0.1"))
    if v is None:
        return None
    return Draft202012Validator({"$defs": v.schema["$defs"], "$ref": f"#/$defs/{name}"})


def check_state_fragments(validators):
    """MORS State 0.1 examples: the State members of a preset, a Lore 0.2 fragment and card seeds (State §15, §9.2)."""
    paths = [p for p in glob.glob(os.path.join(ROOT, "examples", "**", "*.json"), recursive=True)
             if os.path.basename(p).endswith(STATE_FRAGMENTS)]
    for path in sorted(paths):
        doc = load(path)
        if not isinstance(doc, dict):
            continue
        name = os.path.basename(path)
        if name.endswith(".preset-state.json"):
            v = state_def(validators, "HostDeclarations")
            if v:
                validate_doc(v, path, doc)
        elif name.endswith(".card-seeds.json"):
            v = state_def(validators, "CardSeeds")
            if v:
                validate_doc(v, path, doc)
        else:  # a Lore 0.2 fragment: book.state, conditions and effects (State §15.2); the rest is Lore 0.1's shape
            book = doc.get("book", {})
            v = state_def(validators, "BookState")
            if v and "state" in book:
                validate_doc(v, path + " (book.state)", book["state"])
            conditions = [book.get("when")] + [g.get("when") for g in doc.get("groups", [])]
            effects = state_def(validators, "Effects")
            for i, entry in enumerate(doc.get("entries", [])):
                conditions.append(entry.get("activation", {}).get("when"))
                if effects and "effects" in entry:
                    validate_doc(effects, f"{path} (entries/{i}/effects)", entry["effects"])
            for c in conditions:
                if c is not None and not (isinstance(c, str) and c):
                    fail(f"{rel(path)}: a condition must be a non-empty string, got {c!r}")
        for p, key in walk_keys(doc):
            if key in CONNECTION_NAMES and not author_data(p, key):
                fail(f"{rel(path)}: {p}: reserved connection field name {key!r} (Preset §12)")
# Character cards next to chat examples (examples/chat/README.md): not MORS documents, so no `format`
CARD_SUFFIX = ".card.json"


def jcs(value):
    """RFC 8785 (JSON Canonicalization Scheme) text of a JSON value, as MORS hashes documents (Chat §7.2)."""
    if value is None or isinstance(value, bool):
        return json.dumps(value)
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError("RFC 8785 has no form for NaN or infinity")
        if value.is_integer() and abs(value) < 1e21:
            return str(int(value))
        text = repr(value)  # the shortest form that reads back as the same double, as ECMAScript writes it
        if "e" in text:
            mantissa, exponent = text.split("e")
            text = f"{mantissa}e{'-' if exponent.startswith('-') else '+'}{int(exponent.lstrip('+-'))}"
        return text
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ",".join(jcs(v) for v in value) + "]"
    keys = sorted(value, key=lambda k: k.encode("utf-16-be"))  # member names in UTF-16 code unit order
    return "{" + ",".join(json.dumps(k, ensure_ascii=False) + ":" + jcs(value[k]) for k in keys) + "}"


def sha256_of(value):
    return hashlib.sha256(jcs(value).encode("utf-8")).hexdigest()


def chat_author_data(parts):
    """Names a chat does not check for connection data (Chat §13.1): state values and picks, option selections,
    operation values, and the arguments and results of tool calls, which a model wrote."""
    if any(p in ("head", "base", "picks") for p in parts[:-1]):
        return True
    if "options" in parts[:-1] and (parts[0] == "settings" or "gen" in parts):
        return True
    if "tool_calls" in parts and any(p in ("arguments", "result") for p in parts[:-1]):
        return True
    for i, p in enumerate(parts[:-1]):
        if p in ("value", "with") and i >= 2 and parts[i - 2] in ("ops", "template", "seeds", "fallbacks"):
            return True
    return False


def read_jsonl(path):
    """A *.mors.jsonl file as (header, messages), with Chat §3.1's rules for lines; None on a problem."""
    raw = open(path, "rb").read()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as e:
        fail(f"{rel(path)}: not UTF-8 ({e})")
        return None
    if text.startswith("﻿") or "\r" in text:
        fail(f"{rel(path)}: a byte order mark or a CR (Chat §3.1: UTF-8 without BOM, lines end with LF)")
        return None
    lines = text[:-1].split("\n") if text.endswith("\n") else text.split("\n")
    objects = []
    for n, line in enumerate(lines, 1):
        if not line.strip():
            fail(f"{rel(path)}: line {n} is blank (Chat §3.1)")
            return None
        try:
            obj = json.loads(line)
        except ValueError as e:
            fail(f"{rel(path)}: line {n} is not JSON ({e})")
            return None
        if not isinstance(obj, dict):
            fail(f"{rel(path)}: line {n} is not a JSON object")
            return None
        objects.append(obj)
    return objects[0], objects[1:]


def chat_def(validators, name):
    v = validators.get(("chat", "0.1"))
    return Draft202012Validator({"$defs": v.schema["$defs"], "$ref": f"#/$defs/{name}"}) if v else None


def check_chats(validators):
    """MORS Chat 0.1 examples (*.mors.jsonl): lines, schema line by line and as the JSON equivalent (§3.2), reserved
    names (§13.1), ids (§4.2), active swipes (§6.1), forks against their source example (§14.2), and that every
    reference hash names an example document (§7.2)."""
    paths = sorted(glob.glob(os.path.join(ROOT, "examples", "**", "*.mors.jsonl"), recursive=True))
    if not paths:
        return
    header_v, message_v, root_v = chat_def(validators, "Header"), chat_def(validators, "Message"), validators.get(("chat", "0.1"))
    hashes = {}
    for path in glob.glob(os.path.join(ROOT, "examples", "**", "*.json"), recursive=True):
        doc = load(path)
        if path.endswith(CARD_SUFFIX) and not (isinstance(doc, dict) and doc.get("spec") in ("chara_card_v2", "chara_card_v3")):
            fail(f"{rel(path)}: a {CARD_SUFFIX} file must be a Character Card V2 or V3")
        if doc is not None:
            hashes[sha256_of(doc)] = rel(path)
    chats = {}
    for path in paths:
        read = read_jsonl(path)
        if read is None:
            continue
        header, messages = read
        if header.get("format") != "mors.chat" or header.get("version") != "0.1" or root_v is None:
            fail(f"{rel(path)}: line 1 is not a MORS Chat 0.1 header")
            continue
        validate_doc(header_v, path + " (line 1)", header)
        for i, m in enumerate(messages):
            validate_doc(message_v, f"{path} (line {i + 2})", m)
        if "messages" not in header:
            validate_doc(root_v, path + " (as JSON)", {**header, "messages": messages})
        doc = {**header, "messages": messages}
        for p, key in walk_keys(doc):
            if key in CONNECTION_NAMES and not chat_author_data(p.split("/")[1:]):
                fail(f"{rel(path)}: {p}: reserved connection field name {key!r} (Chat §13.1, Preset §12)")
        ids = []
        for i, m in enumerate(messages):
            ids.append(m.get("id"))
            swipes = m.get("swipes")
            if isinstance(swipes, list):
                ids.extend(s.get("id") for s in swipes if isinstance(s, dict) and "id" in s)
                if not (isinstance(m.get("active"), int) and 0 <= m["active"] < len(swipes)):
                    fail(f"{rel(path)}: line {i + 2}: active {m.get('active')!r} is not a swipe index (Chat §6.1)")
        dupes = sorted({x for x in ids if ids.count(x) > 1}, key=str)
        if dupes:
            fail(f"{rel(path)}: message and swipe ids repeat: {dupes} (Chat §4.2)")
        for key, r in (header.get("refs") or {}).items():
            if isinstance(r, dict) and "sha256" in r and r["sha256"] not in hashes:
                fail(f"{rel(path)}: refs/{key}/sha256 matches no example document (Chat §7.2)")
        chats[header.get("id")] = (path, header, messages)
    for path, header, messages in chats.values():
        fork = header.get("fork")
        if not isinstance(fork, dict):
            continue
        own = [m.get("id") for m in messages]
        if "message" not in fork:
            continue  # an imported branch whose fork point is not known (Chat §14.2)
        if fork.get("message") not in own:
            fail(f"{rel(path)}: fork/message {fork.get('message')!r} is not a message of the document (Chat §14.2)")
            continue
        source = chats.get(fork.get("chat"))
        if source is None:
            continue
        upto = own.index(fork["message"]) + 1
        if [m.get("id") for m in source[2][:upto]] != own[:upto]:
            fail(f"{rel(path)}: the messages up to the fork do not copy {rel(source[0])} with the same ids (Chat §14.2)")


def check_fixtures():
    for path in sorted(glob.glob(os.path.join(ROOT, "tests", "**", "*.json"), recursive=True)):
        doc = load(path)
        if isinstance(doc, dict) and doc.get("format") in ("mors.preset.case", "mors.lore.case"):
            preset = doc.get("preset", {})
            p = preset.get("path") if isinstance(preset, dict) else None
            if p and not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(path), p))):
                fail(f"{rel(path)}: preset path {p!r} does not exist")
            for i, b in enumerate(doc.get("books", []) if isinstance(doc.get("books"), list) else []):
                bp = b.get("book", {}).get("path") if isinstance(b, dict) and isinstance(b.get("book"), dict) else None
                if bp and not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(path), bp))):
                    fail(f"{rel(path)}: books/{i}/book/path {bp!r} does not exist")
            if "seed" in doc and not isinstance(doc["seed"], str):
                fail(f"{rel(path)}: seed must be a string")
        elif isinstance(doc, dict) and doc.get("format") == "mors.preset.logic-cases":
            fail(f"{rel(path)}: format 'mors.preset.logic-cases' is now 'mors.logic.cases' (decision 0008)")
    check_logic_table()


# mors.state.case 0.1 (tests/FORMAT.md): the members each part of a case may hold
STATE_CASE_MEMBERS = {"format", "version", "id", "description", "engine", "preset", "books", "agents", "card", "cards",
                      "start", "history", "step", "expect", "readings"}
STATE_STEP_MEMBERS = {
    "send": ({"id", "text"}, {"id", "text"}),
    "greeting": ({"card_greeting", "text"}, {"id", "target", "card_greeting", "text"}),
    "reply": ({"text"}, {"type", "id", "target", "text", "writes", "lore", "picks", "agents", "status"}),
    "select_swipe": ({"target", "swipe"}, {"target", "swipe"}),
    "edit": ({"target", "text"}, {"target", "text"}),
    "reprocess": ({"target"}, {"target"}),
    "manual": ({"ops"}, {"ops", "scope"}),
    "delete": ({"ids"}, {"ids"}),
    "fork": ({"at"}, {"at"}),
    "rebuild": (set(), set()),
    "bind": (set(), {"preset", "books", "agents", "card", "cards"}),
    "import": ({"document"}, {"document"}),
    "export": (set(), set()),
    "read": ({"template"}, {"template"}),
}
STATE_EXPECT_MEMBERS = {"state", "commit", "stored", "path", "start", "output", "export", "diagnostics"}
STATE_LEVEL = re.compile(r"^S[012]$")


def state_doc(case_path, ref, where):
    """A document given as {path} (relative to the case file) or {inline}; None after reporting a problem."""
    if not isinstance(ref, dict) or len(ref) != 1 or not ({"path", "inline"} >= set(ref)):
        fail(f"{rel(case_path)}: {where} must be {{\"path\": …}} or {{\"inline\": …}}")
        return None, None
    if "inline" in ref:
        return ref["inline"], f"{rel(case_path)} ({where}/inline)"
    target = os.path.normpath(os.path.join(os.path.dirname(case_path), ref["path"]))
    if not os.path.exists(target):
        fail(f"{rel(case_path)}: {where}/path {ref['path']!r} does not exist")
        return None, None
    return load(target), rel(target)


def check_level_claim(label, value):
    """A level as State §8.2 writes it: "S0", "S1", "S2" or {"level": "S2", "window": N}."""
    if isinstance(value, str) and STATE_LEVEL.match(value):
        return
    if (isinstance(value, dict) and set(value) == {"level", "window"} and value["level"] == "S2"
            and isinstance(value["window"], int) and not isinstance(value["window"], bool) and value["window"] >= 1):
        return
    fail(f"{label}: not a State level: {value!r}")


def check_def(validators, name, value, label):
    v = state_def(validators, name)
    if v is None:
        return
    for err in sorted(v.iter_errors(value), key=lambda e: list(e.path)):
        fail(f"{label}: {'/'.join(map(str, err.path)) or '(root)'}: {err.message}")


def check_state_preset(validators, doc, label):
    """A preset's State document (tests/FORMAT.md): id, name, description, license, requires.state, and the State members
    (State §15.1)."""
    if not isinstance(doc, dict):
        fail(f"{label}: a preset's State document must be an object")
        return
    if not isinstance(doc.get("id"), str) or not doc["id"]:
        fail(f"{label}: id must be a non-empty string")
    for k in ("name", "description", "license"):
        if k in doc and not isinstance(doc[k], str):
            fail(f"{label}: {k} must be a string")
    if "requires" in doc:
        req = doc["requires"]
        if not isinstance(req, dict) or set(req) - {"state"}:
            fail(f"{label}: requires may hold only state")
        elif "state" in req:
            check_level_claim(f"{label}: requires/state", req["state"])
    rest = {k: v for k, v in doc.items() if k not in ("id", "name", "description", "license", "requires")}
    check_def(validators, "HostDeclarations", rest, label)


def check_state_book(validators, doc, label):
    """A MORS Lore 0.2 fragment as State §15.2 draws it: book.id, book.state, entries with ids and effects."""
    if not isinstance(doc, dict) or not isinstance(doc.get("book"), dict):
        fail(f"{label}: a book must be an object with a `book` member")
        return {}
    book = doc["book"]
    if not isinstance(book.get("id"), str) or not book["id"]:
        fail(f"{label}: book/id must be a non-empty string")
    if "state" in book:
        check_def(validators, "BookState", book["state"], f"{label} (book/state)")
    entries = doc.get("entries", [])
    if not isinstance(entries, list):
        fail(f"{label}: entries must be a list")
        return {}
    ids = {}
    for i, entry in enumerate(entries):
        eid = entry.get("id") if isinstance(entry, dict) else None
        if not isinstance(eid, str) or not eid:
            fail(f"{label}: entries/{i} has no id")
            continue
        if eid in ids:
            fail(f"{label}: entries/{i}: duplicate entry id {eid!r}")
        ids[eid] = entry
        if "effects" in entry:
            check_def(validators, "Effects", entry["effects"], f"{label} (entries/{i}/effects)")
    for p, key in walk_keys(doc):
        if key in CONNECTION_NAMES and not author_data(p, key):
            fail(f"{label}: {p}: reserved connection field name {key!r} (Preset §12)")
    return ids


def check_state_message(validators, msg, label):
    """A history message (or a swipe of one): commit and manual commits in State's shape (§7.1)."""
    if "commit" in msg:
        check_def(validators, "Commit", msg["commit"], f"{label}/commit")
    manual = msg.get("manual", [])
    if not isinstance(manual, list):
        fail(f"{label}/manual must be a list")
        return
    for j, m in enumerate(manual):
        check_def(validators, "ManualCommit", m, f"{label}/manual/{j}")
    if "content" in msg and not isinstance(msg["content"], str):
        fail(f"{label}/content must be a string")
    if "raw" in msg and not isinstance(msg["raw"], str):
        fail(f"{label}/raw must be a string")
    if "card_greeting" in msg and not (isinstance(msg["card_greeting"], int) and msg["card_greeting"] >= 0):
        fail(f"{label}/card_greeting must be an integer >= 0")


def check_state_cases(validators):
    """MORS State 0.1 conformance cases (tests/FORMAT.md, `mors.state.case`): every case's shape, its documents against
    the State schema's $defs, and unique ids."""
    seen = {}
    for path in sorted(glob.glob(os.path.join(ROOT, "tests", "state", "cases", "*.json"))):
        label = rel(path)
        if not path.endswith(".case.json"):
            fail(f"{label}: a State case file is named <id>.case.json")
        case = load(path)
        if not isinstance(case, dict):
            continue
        if case.get("format") != "mors.state.case" or case.get("version") != "0.1":
            fail(f"{label}: expected format 'mors.state.case' version '0.1'")
            continue
        for k in set(case) - STATE_CASE_MEMBERS:
            fail(f"{label}: unknown member {k!r}")
        cid = case.get("id")
        if not isinstance(cid, str) or not re.match(r"^[a-z0-9][a-z0-9-]*$", cid):
            fail(f"{label}: id must be a lower-case slug")
        else:
            if cid in seen:
                fail(f"{label}: duplicate id {cid!r} (also {seen[cid]})")
            seen[cid] = label
            if os.path.basename(path) != f"{cid}.case.json":
                fail(f"{label}: the file name must be the id followed by .case.json")
        if not isinstance(case.get("description"), str) or not case["description"]:
            fail(f"{label}: description must be a non-empty string")
        # engine: the claim of State §8.2
        engine = case.get("engine")
        if not isinstance(engine, dict) or set(engine) - {"level", "window", "hosts"}:
            fail(f"{label}: engine must be an object with level, window and hosts")
            engine = {}
        if not (isinstance(engine.get("level"), str) and STATE_LEVEL.match(engine["level"])):
            fail(f"{label}: engine/level must be S0, S1 or S2")
        if "window" in engine and not (engine.get("level") == "S2" and isinstance(engine["window"], int)
                                       and engine["window"] >= 1):
            fail(f"{label}: engine/window is an integer >= 1, with level S2 only")
        hosts = engine.get("hosts")
        if not isinstance(hosts, list) or "preset" not in hosts or set(hosts) - {"preset", "lore"}:
            fail(f"{label}: engine/hosts lists preset, and lore where the engine hosts books")
            hosts = ["preset"]
        # documents
        entries = {}

        def documents(where, preset_ref, books, agents, card, cards=None):
            if preset_ref is not None:
                doc, dl = state_doc(path, preset_ref, f"{where}preset")
                if doc is not None:
                    check_state_preset(validators, doc, dl)
            if books is not None:
                if not isinstance(books, list):
                    fail(f"{label}: {where}books must be a list")
                else:
                    bindings = set()
                    for i, b in enumerate(books):
                        if not isinstance(b, dict) or set(b) - {"binding", "kind", "rank", "book"} or "book" not in b:
                            fail(f"{label}: {where}books/{i} must be {{binding, kind, rank, book}}")
                            continue
                        bid = b.get("binding")
                        if not isinstance(bid, str) or not bid or "/" in bid or bid in bindings:
                            fail(f"{label}: {where}books/{i}: binding must be a unique id without '/'")
                            continue
                        bindings.add(bid)
                        if "rank" in b and not isinstance(b["rank"], int):
                            fail(f"{label}: {where}books/{i}/rank must be an integer")
                        if b.get("kind", "chat") not in ("chat", "persona", "character", "global"):
                            fail(f"{label}: {where}books/{i}/kind is not a Lore binding kind")
                        doc, dl = state_doc(path, b["book"], f"{where}books/{i}/book")
                        if doc is not None:
                            for eid in check_state_book(validators, doc, dl):
                                entries[f"{bid}/{eid}"] = True
                    if books and "lore" not in hosts:
                        fail(f"{label}: a case that binds books claims the lore host (engine/hosts)")
            if agents is not None:
                if not isinstance(agents, list):
                    fail(f"{label}: {where}agents must be a list")
                else:
                    keys = set()
                    for i, a in enumerate(agents):
                        if not isinstance(a, dict) or set(a) - {"key", "continue", "declarations"}:
                            fail(f"{label}: {where}agents/{i} must be {{key, continue, declarations}}")
                            continue
                        if not (isinstance(a.get("key"), str) and re.match(r"^[a-z][a-z0-9_]{0,63}$", a["key"])) \
                                or a["key"] in keys:
                            fail(f"{label}: {where}agents/{i}: key must be a unique Id")
                        keys.add(a.get("key"))
                        if "continue" in a and not isinstance(a["continue"], bool):
                            fail(f"{label}: {where}agents/{i}/continue must be a boolean")
                        if "declarations" in a:
                            check_def(validators, "HostDeclarations", a["declarations"],
                                      f"{label} ({where}agents/{i}/declarations)")
            if card is not None and cards is not None:
                fail(f"{label}: {where}card and {where}cards: a case gives one or the other")
            member_cards = [(f"{where}card", card)] if card is not None else []
            if cards is not None:
                if not isinstance(cards, list) or not cards:
                    fail(f"{label}: {where}cards must be a non-empty list (the members' cards, in member order)")
                else:
                    member_cards += [(f"{where}cards/{i}", c) for i, c in enumerate(cards)]
            for cl, c in member_cards:
                if not isinstance(c, dict) or set(c) - {"mors_state"}:
                    fail(f"{label}: {cl} holds only mors_state")
                elif "mors_state" in c:
                    check_def(validators, "CardSeeds", c["mors_state"], f"{label} ({cl}/mors_state)")

        if "preset" not in case:
            fail(f"{label}: preset is required")
        documents("", case.get("preset"), case.get("books"), case.get("agents"), case.get("card"), case.get("cards"))
        if "start" in case:
            check_def(validators, "StartCommit", case["start"], f"{label} (start)")
        # history
        history = case.get("history", [])
        ids = []
        if not isinstance(history, list):
            fail(f"{label}: history must be a list")
            history = []
        for i, msg in enumerate(history):
            ml = f"{label}: history/{i}"
            if not isinstance(msg, dict):
                fail(f"{ml} must be an object")
                continue
            extra = set(msg) - {"id", "role", "kind", "name", "content", "raw", "commit", "manual", "swipes",
                                "active", "card_greeting"}
            if extra:
                fail(f"{ml}: unknown members {sorted(extra)}")
            if not isinstance(msg.get("id"), str) or not msg["id"] or msg["id"] in ids:
                fail(f"{ml}: id must be a unique non-empty string")
            ids.append(msg.get("id"))
            if msg.get("role") not in ("user", "assistant", "system"):
                fail(f"{ml}: role must be user, assistant or system")
            if "kind" in msg and msg["kind"] != "greeting":
                fail(f"{ml}: kind is \"greeting\" or absent")
            if "swipes" in msg:
                if {"content", "raw", "commit"} & set(msg):
                    fail(f"{ml}: a message with swipes keeps content, raw and commit on its swipes")
                # State §10.2: a message with swipes keeps only its manual commits of scope "message"
                if "manual" in msg and not (isinstance(msg["manual"], list)
                                            and all(isinstance(m, dict) and m.get("scope") == "message" for m in msg["manual"])):
                    fail(f"{ml}: a message with swipes keeps only its manual commits of scope \"message\"; the others are on its swipes")
                for si, sw in enumerate(msg["swipes"] if isinstance(msg["swipes"], list) else []):
                    if isinstance(sw, dict) and any(isinstance(m, dict) and m.get("scope") == "message" for m in sw.get("manual") or []):
                        fail(f"{ml}/swipes/{si}: a manual commit of scope \"message\" belongs to the message, not a swipe")
                swipes = msg["swipes"]
                if not isinstance(swipes, list) or not swipes:
                    fail(f"{ml}: swipes must be a non-empty list")
                    continue
                if not (isinstance(msg.get("active", 0), int) and 0 <= msg.get("active", 0) < len(swipes)):
                    fail(f"{ml}: active must index swipes")
                for j, sw in enumerate(swipes):
                    if not isinstance(sw, dict) or set(sw) - {"content", "raw", "commit", "manual", "card_greeting"}:
                        fail(f"{ml}/swipes/{j}: holds content, raw, commit, manual and card_greeting")
                        continue
                    check_state_message(validators, sw, f"{ml}/swipes/{j}")
                for j, m in enumerate(msg.get("manual") or []):
                    check_def(validators, "ManualCommit", m, f"{ml}/manual/{j}")
            else:
                if "active" in msg:
                    fail(f"{ml}: active needs swipes")
                check_state_message(validators, msg, ml)
        # step
        step = case.get("step")
        kind = step.get("kind") if isinstance(step, dict) else None
        if kind not in STATE_STEP_MEMBERS:
            fail(f"{label}: step/kind must be one of {sorted(STATE_STEP_MEMBERS)}")
        else:
            required, allowed = STATE_STEP_MEMBERS[kind]
            for k in required - set(step):
                fail(f"{label}: step ({kind}) needs {k!r}")
            for k in set(step) - allowed - {"kind"}:
                fail(f"{label}: step ({kind}) has no member {k!r}")
            for k in ("target", "at"):
                if k in step and step[k] not in ids:
                    fail(f"{label}: step/{k} {step[k]!r} is not a message of the history")
            if "ids" in step and (not isinstance(step["ids"], list) or not step["ids"]
                                  or any(x not in ids for x in step["ids"])):
                fail(f"{label}: step/ids must list messages of the history")
            if "id" in step and step["id"] in ids:
                fail(f"{label}: step/id {step['id']!r} is already a message of the history")
            if kind == "reply":
                if step.get("type", "normal") not in ("normal", "regenerate", "swipe", "continue"):
                    fail(f"{label}: step/type must be normal, regenerate, swipe or continue")
                if step.get("type", "normal") == "normal" and "id" not in step:
                    fail(f"{label}: a normal reply names its new message (step/id)")
                if step.get("status", "completed") not in ("completed", "stopped", "failed"):
                    fail(f"{label}: step/status must be completed, stopped or failed")
                for i, w in enumerate(step.get("writes", [])):
                    if not isinstance(w, dict) or set(w) != {"block", "target", "value"}:
                        fail(f"{label}: step/writes/{i} must be {{block, target, value}}")
                    else:
                        check_def(validators, "Path", w["target"], f"{label} (step/writes/{i}/target)")
                for i, ref in enumerate(step.get("lore", [])):
                    if ref not in entries:
                        fail(f"{label}: step/lore/{i} {ref!r} names no entry of a bound book")
                for i, part in enumerate(step.get("agents", [])):
                    check_def(validators, "AgentPart", part, f"{label} (step/agents/{i})")
                if "picks" in step and not isinstance(step["picks"], dict):
                    fail(f"{label}: step/picks must be an object")
            if kind == "manual":
                check_def(validators, "ManualCommit", {"ops": step["ops"]}, f"{label} (step/ops)")
            if kind == "bind":
                documents("step/", step.get("preset"), step.get("books"), step.get("agents"), step.get("card"),
                          step.get("cards"))
            if kind == "import":
                doc, dl = state_doc(path, step["document"], "step/document")
                exp = case.get("expect") if isinstance(case.get("expect"), dict) else {}
                refused = any(isinstance(d, dict) and d.get("code") == "state.import"
                              and isinstance(d.get("data"), dict) and d["data"].get("reason") == "format"
                              for d in exp.get("diagnostics", []))
                if doc is not None and ("state", "0.1") in validators:
                    if not refused:
                        validate_doc(validators[("state", "0.1")], dl, doc)
                    elif not list(validators[("state", "0.1")].iter_errors(doc)):
                        fail(f"{dl}: the case expects this document refused for its format (state.import, reason "
                             f"format), but it passes the State schema")
            for k in ("text", "template"):
                if k in step and not isinstance(step[k], str):
                    fail(f"{label}: step/{k} must be a string")
        # expect
        expect = case.get("expect")
        if expect is None:
            continue
        if not isinstance(expect, dict):
            fail(f"{label}: expect must be an object")
            continue
        for k in set(expect) - STATE_EXPECT_MEMBERS:
            fail(f"{label}: expect has no member {k!r}")
        if "state" in expect:
            check_def(validators, "State", {"chat": {}, "picks": {}, **expect["state"]}, f"{label} (expect/state)")
        if expect.get("commit") is not None:
            check_def(validators, "Commit", expect["commit"], f"{label} (expect/commit)")
        if "start" in expect:
            start = dict(expect["start"])
            if start.get("base", 0) is None:
                del start["base"]
            check_def(validators, "StartCommit", start, f"{label} (expect/start)")
        for i, item in enumerate(expect.get("path", [])):
            if not isinstance(item, dict) or "id" not in item or set(item) - {"id", "active", "commit", "manual",
                                                                               "message_manual", "stored"}:
                fail(f"{label}: expect/path/{i} must be {{id, active, commit, manual, message_manual, stored}}")
                continue
            for j, m in enumerate(item.get("message_manual") or []):
                check_def(validators, "ManualCommit", m, f"{label} (expect/path/{i}/message_manual/{j})")
            # `"commit": null` on a path item means no commit, as for expect/commit (tests/FORMAT.md)
            check_state_message(validators, {k: v for k, v in item.items()
                                             if k == "manual" or (k == "commit" and v is not None)},
                                f"{label} (expect/path/{i})")
        if "export" in expect:
            exp = expect["export"]
            if "head" in exp:
                check_def(validators, "State", exp["head"], f"{label} (expect/export/head)")
            for i, owner in enumerate(exp.get("owners", [])):
                if not isinstance(owner, dict) or set(owner) - {"key", "kind", "id", "name", "state_version"}:
                    fail(f"{label}: expect/export/owners/{i} holds Owner members only")
            if exp.get("log") is not None:
                check_def(validators, "Log", exp["log"], f"{label} (expect/export/log)")
        for i, d in enumerate(expect.get("diagnostics", [])):
            if not isinstance(d, dict) or not isinstance(d.get("code"), str) \
                    or set(d) - {"code", "level", "id", "path", "data", "message", "reading"}:
                fail(f"{label}: expect/diagnostics/{i} must be {{code, level, id, path, data}}")
        readings = case.get("readings", {})
        if not isinstance(readings, dict) or any(not k.startswith("/") or not isinstance(v, str)
                                                 for k, v in readings.items()):
            fail(f"{label}: readings maps JSON pointers to text")
    if not seen and os.path.isdir(os.path.join(ROOT, "tests", "state", "cases")):
        fail("tests/state/cases: no State cases")


LORE02_MEMBERS = ("engine", "preset", "state", "global", "lore")


def check_lore02_cases(validators):
    """MORS Lore 0.2 cases (tests/FORMAT.md, `mors.lore.case`, the members marked Lore 0.2): where they live, their ids,
    and the shape of the State claim, the preset, the snapshot, the chat inputs and the expected lore part."""
    folder = os.path.join(ROOT, "tests", "lore", "cases-0.2")
    seen = {}
    for path in sorted(glob.glob(os.path.join(folder, "*"))):
        label = rel(path)
        if not path.endswith(".case.json"):
            fail(f"{label}: a Lore case file is named <id>.case.json")
            continue
        case = load(path)
        if not isinstance(case, dict):
            continue
        if case.get("format") != "mors.lore.case" or case.get("version") != "0.1":
            fail(f"{label}: expected format 'mors.lore.case' version '0.1'")
            continue
        cid = case.get("id")
        if not isinstance(cid, str) or not re.match(r"^lore02-[a-z0-9][a-z0-9-]*$", cid):
            fail(f"{label}: a Lore 0.2 case id is a lower-case slug starting with 'lore02-'")
        else:
            if cid in seen:
                fail(f"{label}: duplicate id {cid!r} (also {seen[cid]})")
            seen[cid] = label
            if os.path.basename(path) != f"{cid}.case.json":
                fail(f"{label}: the file name must be the id followed by .case.json")
        if not isinstance(case.get("description"), str) or not case["description"]:
            fail(f"{label}: description must be a non-empty string")
        versions = set()
        for i, b in enumerate(case.get("books", []) if isinstance(case.get("books"), list) else []):
            ref = b.get("book") if isinstance(b, dict) else None
            if not isinstance(ref, dict):
                fail(f"{label}: books/{i}/book must be {{\"path\": …}} or {{\"inline\": …}}")
                continue
            doc, dl = state_doc(path, ref, f"books/{i}/book")
            if not isinstance(doc, dict):
                continue
            versions.add(doc.get("version"))
            if "inline" in ref and doc.get("format") == "mors.lore" and ("lore", doc.get("version")) in validators:
                validate_doc(validators[("lore", doc["version"])], dl, doc)
        if "0.2" not in versions and not any(k in case for k in LORE02_MEMBERS):
            fail(f"{label}: neither binds a Lore 0.2 book nor holds a Lore 0.2 member; it belongs in tests/lore/cases")
        if "engine" in case:
            engine = case["engine"]
            if not isinstance(engine, dict) or set(engine) - {"level", "window"} or "level" not in engine:
                fail(f"{label}: engine is {{level, window}}")
            else:
                check_level_claim(f"{label}: engine", engine["level"] if "window" not in engine
                                  else {"level": engine["level"], "window": engine["window"]})
        if "preset" in case:
            doc, dl = state_doc(path, case["preset"], "preset")
            if doc is not None:
                check_state_preset(validators, doc, dl)
        if "state" in case:
            check_def(validators, "State", {"chat": {}, "picks": {}, **case["state"]}, f"{label} (state)")
        if "global" in case and not isinstance(case["global"], dict):
            fail(f"{label}: global must be an object")
        if "lore" in case:
            lore = case["lore"]
            if not isinstance(lore, dict) or set(lore) - {"exclude", "budget", "entries"}:
                fail(f"{label}: lore holds exclude, budget and entries (Lore 0.2 §6.10)")
                lore = {}
            if "exclude" in lore and not (isinstance(lore["exclude"], list)
                                          and all(isinstance(x, str) and x for x in lore["exclude"])):
                fail(f"{label}: lore/exclude lists binding ids")
            budget = lore.get("budget", {})
            if not isinstance(budget, dict) or set(budget) - {"tokens", "max_entries"} or any(
                    not isinstance(v, int) or isinstance(v, bool) or v < 0 for v in budget.values()):
                fail(f"{label}: lore/budget holds tokens and max_entries, integers >= 0")
            switches = lore.get("entries", {})
            if not isinstance(switches, dict) or any(
                    "/" not in k or not isinstance(v, dict) or set(v) != {"enabled"} or not isinstance(v["enabled"], bool)
                    for k, v in switches.items()):
                fail(f"{label}: lore/entries maps \"binding/entry\" refs to {{enabled: true|false}}")
        expect = case.get("expect")
        if isinstance(expect, dict):
            if "lore_part" in expect:
                if not isinstance(expect["lore_part"], list):
                    fail(f"{label}: expect/lore_part must be a list")
                else:
                    for i, part in enumerate(expect["lore_part"]):
                        check_def(validators, "LorePart", part, f"{label} (expect/lore_part/{i})")
            if "staged" in expect:
                check_def(validators, "State", {"chat": {}, "picks": {}, **expect["staged"]}, f"{label} (expect/staged)")
            if ("lore_part" in expect or "staged" in expect) and "engine" not in case:
                fail(f"{label}: expect/lore_part and expect/staged need an engine with State (engine)")
    if not seen and os.path.isdir(folder):
        fail("tests/lore/cases-0.2: no Lore 0.2 cases")


def check_logic_table():
    """The MORS Logic table (MORS Logic §12, tests/FORMAT.md): where it lives, its format, and unique row ids."""
    path = os.path.join(ROOT, "tests", "logic", "logic-cases.json")
    if not os.path.exists(path):
        fail(f"{rel(path)}: the MORS Logic table is missing")
        return
    doc = load(path)
    if not isinstance(doc, dict):
        return
    if doc.get("format") != "mors.logic.cases" or doc.get("version") != "0.1":
        fail(f"{rel(path)}: expected format 'mors.logic.cases' version '0.1', got {doc.get('format')!r} {doc.get('version')!r}")
    rows = doc.get("rows")
    if not isinstance(rows, list) or not rows:
        fail(f"{rel(path)}: no rows")
        return
    seen = set()
    for i, row in enumerate(rows):
        rid = row.get("id") if isinstance(row, dict) else None
        if not isinstance(rid, str):
            fail(f"{rel(path)}: rows/{i} has no id")
        elif rid in seen:
            fail(f"{rel(path)}: rows/{i}: duplicate id {rid!r}")
        else:
            seen.add(rid)


def check_memory_expressions(validators):
    """Check the input contract of the paired Logic and ME cases without executing either language."""
    path = os.path.join(ROOT, "tests", "agents", "0.2", "expressions.json")
    cases = load(path)
    if not isinstance(cases, list) or not cases:
        fail("Agents 0.2: expected expression cases")
        return
    seen = set()
    for i, case in enumerate(cases):
        label = f"Agents 0.2 expression case {i}"
        if not isinstance(case, dict) or set(case) != {"id", "context", "logic", "me"}:
            fail(f"{label}: expected id, context, logic and me")
            continue
        key, logic, me = case["id"], case["logic"], case["me"]
        if not isinstance(key, str) or not re.fullmatch(r"[a-z][a-z0-9-]*", key) or key in seen:
            fail(f"{label}: invalid or duplicate ID")
            continue
        seen.add(key)
        if not isinstance(case["context"], dict):
            fail(f"{label}: context must be an object")
        if (not isinstance(logic, dict) or set(logic) != {"source", "expect"}
                or not isinstance(logic["source"], str) or not logic["source"].strip()):
            fail(f"{label}: expected a Logic expression and result")
        if (not isinstance(me, dict) or set(me) not in ({"body", "expect"}, {"body", "absent"})
                or ("absent" in me and me["absent"] is not True)):
            fail(f"{label}: expected an ME body and either expect or absent=true")
            continue
        doc = load(os.path.join(ROOT, "examples", "agents", "0.2", "Promises.mors.agent.json"))
        doc["memory"]["functions"]["probe"] = {"params": ["ctx"], "body": me["body"]}
        if not validators[("agents", "0.2")].is_valid(doc):
            fail(f"{label}: probe creates an invalid example")


def check_agent_profile_cases(validators):
    cases = load(os.path.join(ROOT, "tests", "agents", "0.2", "profiles.json"))
    base = os.path.join(ROOT, "examples", "agents", "0.2", "Promises.mors.agent.json")
    validator = validators[("agents", "0.2")]
    for case in cases:
        doc = load(base)
        path = case["path"]
        if path:
            target = doc
            for key in path[:-1]:
                target = target[key]
            target[path[-1]] = case["value"]
        if validator.is_valid(doc) != (case["expect"] != "schema"):
            fail(f"Agents 0.2 case {case['id']}: wrong structural result")


def check_agent_update_cases(validators):
    """Build both sides of each 0.2 update. The host checks compatibility and storage semantics."""
    cases = load(os.path.join(ROOT, "tests", "agents", "0.2", "updates.json"))
    if not isinstance(cases, list) or not cases:
        fail("Agents 0.2: expected update cases")
        return
    validator = validators[("agents", "0.2")]
    folder = os.path.join(ROOT, "examples", "agents", "0.2")
    seen = set()
    for case in cases:
        name = case.get("id") if isinstance(case, dict) else None
        if not isinstance(name, str) or not re.fullmatch(r"update-[a-z0-9-]+", name) or name in seen:
            fail(f"Agents 0.2: invalid or repeated update case id {name!r}")
            continue
        seen.add(name)
        base = case.get("base", "Promises")
        if not isinstance(base, str) or not re.fullmatch(r"[a-zA-Z0-9 _-]+", base):
            fail(f"{name}: expected an example name")
            continue
        try:
            docs = []
            for side in ("before", "after"):
                doc = load(os.path.join(folder, base + ".mors.agent.json"))
                for edit in case.get(side, []):
                    *parents, key = edit["path"]
                    target = doc
                    for part in parents:
                        target = target[part]
                    if edit.get("remove") is True and "value" not in edit:
                        del target[key]
                    elif "remove" not in edit:
                        target[key] = edit["value"]
                    else:
                        raise ValueError("use either value or remove")
                if not validator.is_valid(doc):
                    fail(f"{name}: {side} must be a valid 0.2 document")
                docs.append(doc)
            before, after = docs
            expected = case["expect"]
            match = all(before[k] == after[k] for k in ("id", "key"))
            status = "mismatch" if not match else "unchanged" if before == after else "update"
            if expected["status"] != status:
                fail(f"{name}: inconsistent update status")
            if status == "update" and expected["memory"] not in (
                "none", "same", "existing", "compatible", "incompatible"
            ):
                fail(f"{name}: unknown Memory outcome")
            if "changed" in expected:
                fields = before.keys() | after.keys()
                changed = {k for k in fields if k not in before or k not in after or before[k] != after[k]}
                if set(expected["changed"]) != changed:
                    fail(f"{name}: inconsistent changed fields")
        except (IndexError, KeyError, TypeError, ValueError) as error:
            fail(f"{name}: invalid update fixture ({error})")


def check_links():
    for md in sorted(glob.glob(os.path.join(ROOT, "**", "*.md"), recursive=True)):
        if f"{os.sep}node_modules{os.sep}" in md or f"{os.sep}website{os.sep}src{os.sep}content{os.sep}docs{os.sep}" in md:
            continue
        text = open(md, encoding="utf-8").read()
        for link in re.findall(r"\]\(([^)\s]+)\)", text):
            if link.startswith(("http://", "https://", "mailto:", "#", "/")):  # "/..." = a website route
                continue
            target = link.split("#")[0]
            if target and not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(md), target))):
                fail(f"{rel(md)}: broken link {link}")


def main():
    validators = check_schemas()
    check_documents(validators)
    check_memory_expressions(validators)
    check_agent_profile_cases(validators)
    check_agent_update_cases(validators)
    check_state_fragments(validators)
    check_chats(validators)
    check_fixtures()
    check_state_cases(validators)
    check_lore02_cases(validators)
    check_links()
    if problems:
        print(f"{len(problems)} problem(s):")
        for p in problems:
            print("  -", p)
        return 1
    print(f"ok: {len(validators)} schemas, examples, chats, fixtures, the State, Lore 0.2 and Agents 0.2 cases, the Logic table and links")
    return 0


if __name__ == "__main__":
    sys.exit(main())
