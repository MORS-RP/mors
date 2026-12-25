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
    Lore §3.2 (inside `book.state` and an entry's `activation.when`)."""
    parts = pointer.split("/")[1:]
    if len(parts) >= 2 and parts[-2] == "cases" and "placement" in parts:
        return True
    if len(parts) > 2 and parts[0] == "book" and parts[1] == "state":
        return True
    if len(parts) > 4 and parts[0] == "entries" and parts[2] == "activation" and parts[3] == "when":
        return True
    return len(parts) >= 3 and parts[0] == "variables" and parts[2] == "default" and len(parts) > 3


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


def check_schemas():
    validators = {}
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
        validators[(module, version)] = Draft202012Validator(schema)
    return validators


def validate_doc(validator, path, doc):
    for err in sorted(validator.iter_errors(doc), key=lambda e: list(e.path)):
        fail(f"{rel(path)}: {'/'.join(map(str, err.path)) or '(root)'}: {err.message}")


def check_documents(validators):
    targets = []
    for path in glob.glob(os.path.join(ROOT, "examples", "**", "*.json"), recursive=True):
        if path.endswith(CARD_SUFFIX):
            continue  # character cards that chat examples refer to (Chat §7.2); check_chats checks them
        targets.append(path)
    for path in glob.glob(os.path.join(ROOT, "tests", "*", "presets", "*.json")):
        targets.append(path)
    # lore fixture books (Lore §8): the static-check cases break §3.1 rules, never the schema
    for pattern in (("tests", "lore", "books", "*.json"), ("tests", "lore", "native", "*", "books", "*.json")):
        targets.extend(glob.glob(os.path.join(ROOT, *pattern)))
    for path in sorted(targets):
        doc = load(path)
        if not isinstance(doc, dict):
            continue
        fmt, version = doc.get("format"), doc.get("version")
        module = {"mors.preset": "preset", "mors.lore": "lore", "mors.trace": "trace", "mors.chat": "chat"}.get(fmt)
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
    # the example inside the Lore spec
    spec = os.path.join(ROOT, "spec", "lore", "0.1", "spec.md")
    if os.path.exists(spec):
        m = re.search(r"## 10\. Example\n\n```json\n(.*?)\n```", open(spec, encoding="utf-8").read(), re.S)
        if m and ("lore", "0.1") in validators:
            validate_doc(validators[("lore", "0.1")], spec + " (section 10)", json.loads(m.group(1)))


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
    check_chats(validators)
    check_fixtures()
    check_links()
    if problems:
        print(f"{len(problems)} problem(s):")
        for p in problems:
            print("  -", p)
        return 1
    print(f"ok: {len(validators)} schemas, examples, chats, fixtures, the Logic table and links")
    return 0


if __name__ == "__main__":
    sys.exit(main())
