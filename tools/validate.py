#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
# Copyright 2026 The MORS contributors
"""Repository checks for MORS: schemas, examples, fixtures, links.

Usage: python3 tools/validate.py            (from the repository root; needs `jsonschema`)
Exit code 0 when everything passes, 1 otherwise.
"""
import glob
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
        if os.path.basename(path).endswith(STATE_FRAGMENTS):
            continue  # State fragments have no `format`; check_state_fragments checks them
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
        module = {"mors.preset": "preset", "mors.lore": "lore", "mors.trace": "trace", "mors.state": "state"}.get(fmt)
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
    check_state_fragments(validators)
    check_fixtures()
    check_links()
    if problems:
        print(f"{len(problems)} problem(s):")
        for p in problems:
            print("  -", p)
        return 1
    print(f"ok: {len(validators)} schemas, examples, fixtures, the Logic table and links")
    return 0


if __name__ == "__main__":
    sys.exit(main())
