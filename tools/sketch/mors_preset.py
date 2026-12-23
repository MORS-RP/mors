#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
# Copyright 2026 The MORS contributors
"""MORS Preset 0.1 sketch: template parser, static checker and assembler.

Non-normative. It exists to test the draft spec (spec/preset/0.1/spec.md): if the grammar is ambiguous or a rule can't
be implemented, it shows up here first. The reference implementation is rp-core.

Usage:
  mors_preset.py check PRESET.json
  mors_preset.py run PRESET.json INPUT.json        # prints canonical messages, block decisions, commit
"""
import json
import re
import sys

ROOTS = {"opt", "turn", "chat", "global", "char", "user", "card", "persona", "gen", "model", "history", "time", "group"}
WRITABLE = {"turn", "chat"}
FUNCS = {"len", "has", "default", "lower", "upper", "trim", "contains", "starts_with", "ends_with", "replace", "matches",
         "split", "join", "number", "text", "round", "min", "max", "abs", "push", "remove", "slice", "keys", "get",
         "choice_label", "choice_text", "random", "weighted", "randint", "roll", "pick"}
LAZY = {"default"}
RANDOM_FUNCS = {"random", "weighted", "randint", "roll", "pick"}
RESERVED = {"and", "or", "not", "in", "true", "false", "null"}
NON_OUTPUT = {"if", "elif", "else", "endif", "each", "endeach", "set", "setblock", "endset", "comment"}
LIMIT_LOOPS, LIMIT_DRAWS, LIMIT_DEPTH = 10000, 10000, 64


class LoadError(Exception):
    pass


# ---------------------------------------------------------------- expressions

TOK = re.compile(r"""\s*(?:(?P<num>\d+(?:\.\d+)?)|(?P<str>'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|"""
                 r"""(?P<op>==|!=|<=|>=|[<>+\-*/%~?:.,()\[\]])|(?P<name>[A-Za-z][A-Za-z0-9_]*))""")


def unescape(body):
    out, i = [], 0
    while i < len(body):
        c = body[i]
        if c != "\\":
            out.append(c); i += 1; continue
        n = body[i + 1] if i + 1 < len(body) else ""
        if n in "\\'\"":
            out.append(n); i += 2
        elif n == "n":
            out.append("\n"); i += 2
        elif n == "t":
            out.append("\t"); i += 2
        elif n == "u" and body[i + 2:i + 3] == "{":
            j = body.index("}", i)
            out.append(chr(int(body[i + 3:j], 16))); i = j + 1
        else:
            raise LoadError(f"bad escape \\{n}")
    return "".join(out)


def tokenize(src):
    pos, toks = 0, []
    while pos < len(src):
        if src[pos:].strip() == "":
            break
        m = TOK.match(src, pos)
        if not m or m.end() == pos:
            raise LoadError(f"unexpected character at {pos}: {src[pos:pos + 10]!r}")
        pos = m.end()
        if m.group("num"):
            toks.append(("num", float(m.group("num"))))
        elif m.group("str"):
            toks.append(("str", unescape(m.group("str")[1:-1])))
        elif m.group("op"):
            toks.append(("op", m.group("op")))
        else:
            toks.append(("name", m.group("name")))
    toks.append(("end", None))
    return toks


class ExprParser:
    def __init__(self, src):
        self.t, self.i = tokenize(src), 0

    def peek(self, k=0):
        return self.t[self.i + k]

    def take(self):
        tok = self.t[self.i]; self.i += 1; return tok

    def is_(self, kind, val=None, k=0):
        tok = self.peek(k)
        return tok[0] == kind and (val is None or tok[1] == val)

    def expect(self, kind, val=None):
        if not self.is_(kind, val):
            raise LoadError(f"expected {val or kind}, got {self.peek()[1]!r}")
        return self.take()

    def parse(self):
        e = self.expr()
        if not self.is_("end"):
            raise LoadError(f"unexpected {self.peek()[1]!r}")
        return e

    def expr(self):
        c = self.or_()
        if self.is_("op", "?"):
            self.take(); a = self.expr(); self.expect("op", ":"); b = self.expr()
            return ("tern", c, a, b)
        return c

    def or_(self):
        a = self.and_()
        while self.is_("name", "or"):
            self.take(); a = ("or", a, self.and_())
        return a

    def and_(self):
        a = self.not_()
        while self.is_("name", "and"):
            self.take(); a = ("and", a, self.not_())
        return a

    def not_(self):
        if self.is_("name", "not"):
            self.take(); return ("not", self.not_())
        return self.cmp()

    def cmp_op(self):
        if self.peek()[0] == "op" and self.peek()[1] in ("==", "!=", "<", "<=", ">", ">="):
            return self.take()[1]
        if self.is_("name", "in"):
            self.take(); return "in"
        if self.is_("name", "not") and self.is_("name", "in", 1):
            self.take(); self.take(); return "not in"
        return None

    def cmp(self):
        a = self.concat()
        op = self.cmp_op()
        if op is None:
            return a
        b = self.concat()
        if self.cmp_op() is not None:
            raise LoadError("comparison operators do not chain")
        return ("cmp", op, a, b)

    def binary(self, nxt, ops):
        a = nxt()
        while self.peek()[0] == "op" and self.peek()[1] in ops:
            op = self.take()[1]; a = ("bin", op, a, nxt())
        return a

    def concat(self):
        return self.binary(self.sum_, ("~",))

    def sum_(self):
        return self.binary(self.product, ("+", "-"))

    def product(self):
        return self.binary(self.unary, ("*", "/", "%"))

    def unary(self):
        if self.is_("op", "-"):
            self.take(); return ("neg", self.unary())
        return self.postfix()

    def postfix(self):
        e = self.primary()
        while True:
            if self.is_("op", "."):
                self.take(); e = ("get", e, ("lit", self.expect("name")[1]))
            elif self.is_("op", "["):
                self.take(); k = self.expr(); self.expect("op", "]"); e = ("get", e, k)
            else:
                return e

    def primary(self):
        kind, val = self.take()
        if kind == "num":
            return ("lit", int(val) if val.is_integer() else val)
        if kind == "str":
            return ("lit", val)
        if kind == "name":
            if val in ("true", "false", "null"):
                return ("lit", {"true": True, "false": False, "null": None}[val])
            if val in RESERVED:
                raise LoadError(f"reserved word {val!r}")
            if self.is_("op", "("):
                self.take(); args = []
                if not self.is_("op", ")"):
                    args.append(self.expr())
                    while self.is_("op", ","):
                        self.take(); args.append(self.expr())
                self.expect("op", ")")
                return ("call", val, args)
            return ("name", val)
        if kind == "op" and val == "[":
            items = []
            if not self.is_("op", "]"):
                items.append(self.expr())
                while self.is_("op", ","):
                    self.take(); items.append(self.expr())
            self.expect("op", "]")
            return ("list", items)
        if kind == "op" and val == "(":
            e = self.expr(); self.expect("op", ")"); return e
        raise LoadError(f"unexpected {val!r}")


def parse_expr(src):
    return ExprParser(src).parse()


# ---------------------------------------------------------------- templates

def scan_tags(src):
    """Split a template into ('text', s) and ('tag', body, ltrim, rtrim, raw_text) tokens."""
    out, i = [], 0
    while True:
        j = src.find("{{", i)
        if j < 0:
            out.append(("text", src[i:])); break
        out.append(("text", src[i:j]))
        if src.startswith("{{#raw}}", j):
            k = src.find("{{/raw}}", j)
            if k < 0:
                raise LoadError("unclosed {{#raw}}")
            out.append(("text", src[j + 8:k])); i = k + 8; continue
        if src.startswith("{{//", j):
            k = src.find("}}", j)
            if k < 0:
                raise LoadError("unclosed comment")
            out.append(("tag", "//", False, False)); i = k + 2; continue
        k, q = j + 2, None
        while k < len(src):
            c = src[k]
            if q:
                if c == "\\":
                    k += 2; continue
                if c == q:
                    q = None
            elif c in "'\"":
                q = c
            elif src.startswith("}}", k):
                break
            k += 1
        else:
            raise LoadError("unclosed tag")
        body = src[j + 2:k]
        lt, rt = body.startswith("~"), body.endswith("~")
        body = body[1 if lt else 0:len(body) - 1 if rt else len(body)].strip()
        out.append(("tag", body, lt, rt)); i = k + 2
    return [t for t in out if not (t[0] == "text" and t[1] == "")]


def classify(body):
    if body == "//":
        return "comment", None
    if body.startswith("#if "):
        return "if", parse_expr(body[4:])
    if body.startswith("#elif "):
        return "elif", parse_expr(body[6:])
    if body == "#else":
        return "else", None
    if body == "/if":
        return "endif", None
    m = re.fullmatch(r"#each\s+([A-Za-z][A-Za-z0-9_]*)\s+in\s+(.+)", body, re.S)
    if m:
        if m.group(1) in RESERVED or m.group(1) in ROOTS:
            raise LoadError(f"bad loop variable {m.group(1)!r}")
        return "each", (m.group(1), parse_expr(m.group(2)))
    if body == "/each":
        return "endeach", None
    m = re.fullmatch(r"#set\s+([a-z][a-z0-9_.]*)\s*=\s*(.+)", body, re.S)
    if m:
        return "set", (m.group(1), parse_expr(m.group(2)))
    m = re.fullmatch(r"#set\s+([a-z][a-z0-9_.]*)", body)
    if m:
        return "setblock", m.group(1)
    if body == "/set":
        return "endset", None
    if body.startswith(("#", "/")):
        raise LoadError(f"unknown tag {{{{{body}}}}}")
    return "out", parse_expr(body)


def parse_template(src):
    toks = []
    for t in scan_tags(src):
        if t[0] == "text":
            for piece in re.split(r"(\n)", t[1]):
                if piece:
                    toks.append(["nl"] if piece == "\n" else ["text", piece])
        else:
            kind, data = classify(t[1])
            toks.append(["tag", kind, data, t[2], t[3]])
    # standalone line rule (7.1)
    lines, cur = [], []
    for t in toks:
        cur.append(t)
        if t[0] == "nl":
            lines.append(cur); cur = []
    if cur:
        lines.append(cur)
    kept = []
    for ln in lines:
        tags = [t for t in ln if t[0] == "tag"]
        texts = [t for t in ln if t[0] == "text"]
        if tags and all(t[1] in NON_OUTPUT for t in tags) and all(t[1].strip() == "" for t in texts):
            kept.extend(tags)
        else:
            kept.extend(ln)
    toks = [["text", "\n"] if t[0] == "nl" else t for t in kept]
    # ~ trimming
    for n, t in enumerate(toks):
        if t[0] != "tag":
            continue
        if t[3]:
            for p in range(n - 1, -1, -1):
                if toks[p][0] != "text":
                    break
                toks[p][1] = toks[p][1].rstrip()
                if toks[p][1]:
                    break
        if t[4]:
            for p in range(n + 1, len(toks)):
                if toks[p][0] != "text":
                    break
                toks[p][1] = toks[p][1].lstrip()
                if toks[p][1]:
                    break
    # tree
    root = []
    stack = [("root", root)]
    for t in toks:
        if t[0] == "text":
            if t[1]:
                stack[-1][1].append(("text", t[1]))
            continue
        kind, data = t[1], t[2]
        if kind == "comment":
            continue
        if kind == "out":
            stack[-1][1].append(("out", data))
        elif kind == "set":
            stack[-1][1].append(("set", data[0], data[1]))
        elif kind == "if":
            node = ["if", [(data, [])], None]
            stack[-1][1].append(node); stack.append(("if", node[1][0][1], node))
        elif kind in ("elif", "else"):
            if stack[-1][0] != "if" or stack[-1][2][2] is not None:
                raise LoadError(f"{{{{#{kind}}}}} outside an if")
            node = stack.pop()[2]
            if kind == "elif":
                node[1].append((data, [])); stack.append(("if", node[1][-1][1], node))
            else:
                node[2] = []; stack.append(("if", node[2], node))
        elif kind == "endif":
            if stack[-1][0] != "if":
                raise LoadError("{{/if}} without {{#if}}")
            stack.pop()
        elif kind == "each":
            node = ("each", data[0], data[1], [])
            stack[-1][1].append(node); stack.append(("each", node[3], node))
        elif kind == "endeach":
            if stack[-1][0] != "each":
                raise LoadError("{{/each}} without {{#each}}")
            stack.pop()
        elif kind == "setblock":
            node = ("setblock", data, [])
            stack[-1][1].append(node); stack.append(("setblock", node[2], node))
        elif kind == "endset":
            if stack[-1][0] != "setblock":
                raise LoadError("{{/set}} without {{#set}}")
            stack.pop()
    if len(stack) != 1:
        raise LoadError(f"unclosed {{{{#{stack[-1][0]}}}}}")
    return root


# ---------------------------------------------------------------- static checks

def expr_names(e, out):
    """Collect (kind, value) facts: roots read, calls."""
    k = e[0]
    if k == "name":
        out.append(("root", e[1]))
    elif k == "get":
        expr_names(e[1], out); expr_names(e[2], out)
    elif k == "call":
        out.append(("call", e[1], e[2]))
        for a in e[2]:
            expr_names(a, out)
    elif k in ("list",):
        for a in e[1]:
            expr_names(a, out)
    elif k in ("bin", "cmp"):
        expr_names(e[2], out); expr_names(e[3], out)
    elif k in ("and", "or"):
        expr_names(e[1], out); expr_names(e[2], out)
    elif k in ("not", "neg"):
        expr_names(e[1], out)
    elif k == "tern":
        for a in e[1:]:
            expr_names(a, out)


def check_expr(e, ctx, where, allowed_roots, locals_=()):
    facts = []
    expr_names(e, facts)
    for f in facts:
        if f[0] == "root" and f[1] not in locals_ and f[1] not in allowed_roots:
            raise LoadError(f"{where}: root {f[1]!r} not allowed here")
        if f[0] == "call":
            if f[1] not in FUNCS:
                raise LoadError(f"{where}: unknown function {f[1]!r}")
            if f[1] in ("choice_label", "choice_text"):
                if not f[2] or f[2][0][0] != "lit" or f[2][0][1] not in ctx["choice_ids"]:
                    raise LoadError(f"{where}: {f[1]} needs a choice option id as a string literal")
            if f[1] in RANDOM_FUNCS and "random" not in ctx["allow"]:
                raise LoadError(f"{where}: {f[1]}() not allowed in conditions (7.8)")


def check_target(target, ctx, where):
    parts = target.split(".")
    if parts[0] not in WRITABLE or len(parts) < 2:
        raise LoadError(f"{where}: cannot write {target!r}")
    if parts[0] == "chat" and parts[1] not in ctx["chat_vars"]:
        raise LoadError(f"{where}: chat variable {parts[1]!r} is not declared")


def check_tree(nodes, ctx, where, roots, locals_=()):
    for n in nodes:
        k = n[0]
        if k == "out":
            check_expr(n[1], ctx, where, roots, locals_)
        elif k == "set":
            check_target(n[1], ctx, where); check_expr(n[2], ctx, where, roots, locals_)
        elif k == "setblock":
            check_target(n[1], ctx, where); check_tree(n[2], ctx, where, roots, locals_)
        elif k == "if":
            for cond, body in n[1]:
                check_expr(cond, ctx, where, roots, locals_); check_tree(body, ctx, where, roots, locals_)
            if n[2] is not None:
                check_tree(n[2], ctx, where, roots, locals_)
        elif k == "each":
            check_expr(n[2], ctx, where, roots, locals_)
            check_tree(n[3], ctx, where, roots, tuple(locals_) + (n[1], "loop"))


BROAD_CLASSES = {"[\\s\\S]", "[\\S\\s]", "[\\w\\W]", "[\\W\\w]", "[\\d\\D]", "[\\D\\d]", "[^]"}
BROAD_ESCAPES = {"\\s", "\\S", "\\w", "\\W", "\\d", "\\D"}


def portable_problems(pattern):
    """Rough check of the portable regex profile (10.4): length, nested unbounded repetition,
    at most two broad unbounded atoms and never adjacent, bounds <= 1,000,000."""
    p = re.sub(r"\{\{.*?\}\}", "x", pattern)
    probs = []
    if len(p) > 1000:
        probs.append(f"length {len(p)} > 1000")
    i, groups, broad, prev_broad = 0, [[False]], 0, False
    while i < len(p):
        c, start = p[i], i
        if c == "\\":
            i += 2
        elif c == "[":
            i += 1
            if i < len(p) and p[i] == "^":
                i += 1
            if i < len(p) and p[i] == "]":
                i += 1
            while i < len(p) and p[i] != "]":
                i += 2 if p[i] == "\\" else 1
            i += 1
        elif c == "(":
            groups.append([False]); i += 1; prev_broad = False
            continue
        elif c == ")":
            inner = groups.pop()[0]; i += 1
            m = re.match(r"\*|\+|\{\d+,\d*\}", p[i:])
            if m and inner:
                probs.append("nested quantifier")
            groups[-1][0] = groups[-1][0] or inner
        elif c == "|":
            i += 1; prev_broad = False
            continue
        else:
            i += 1
        atom = p[start:i]
        m = re.match(r"(\*|\+|\{(\d+),(\d*)\}|\{\d+\}|\?)\??", p[i:])
        if m:
            tok = m.group(1)
            unb = tok in ("*", "+") or (tok.startswith("{") and "," in tok and m.group(3) == "")
            if tok.startswith("{") and m.group(3) and int(m.group(3)) > 1000000:
                probs.append(f"bound {m.group(3)} > 1000000")
            if unb:
                groups[-1][0] = True
            is_broad = unb and (atom == "." or atom in BROAD_ESCAPES or atom in BROAD_CLASSES)
            if is_broad:
                broad += 1
                if prev_broad:
                    probs.append("adjacent broad wildcards")
            prev_broad = is_broad
            i += m.end()
        else:
            prev_broad = False
    if broad > 2:
        probs.append(f"{broad} broad wildcards > 2")
    return sorted(set(probs))


def check_preset(p):
    errors, warnings = [], []
    ids = {}
    for kind in ("options", "blocks", "captures", "transforms"):
        for item in p.get(kind, []):
            if item["id"] in ids:
                errors.append(f"duplicate id {item['id']!r} ({ids[item['id']]} and {kind})")
            ids[item["id"]] = kind
    for b in p["blocks"]:
        if b.get("toggle"):
            if b["id"] in ids and ids[b["id"]] != "blocks":
                errors.append(f"block toggle id {b['id']!r} clashes")
    groups = {g["id"] for g in p.get("groups", [])}
    for coll in ("groups", "options", "blocks", "transforms"):
        for item in p.get(coll, []):
            g = item.get("parent") if coll == "groups" else item.get("group")
            if g and g not in groups:
                errors.append(f"{item['id']}: unknown group {g!r}")
    opts = {o["id"]: o for o in p.get("options", [])}
    toggles = {b["id"] for b in p["blocks"] if b.get("toggle")}
    choice_ids = {i for i, o in opts.items() if o["type"] == "choice"}
    chat_vars = {v["name"] for v in p.get("variables", []) if v["scope"] == "chat"}
    ctx = {"choice_ids": choice_ids, "chat_vars": chat_vars, "allow": {"random"}}
    for o in opts.values():
        if o["type"] == "choice":
            vals = [c["value"] for c in o["choices"]]
            lo, hi = o.get("min", 1), o.get("max", 1)
            if not 0 <= lo <= hi <= len(vals):
                errors.append(f"{o['id']}: bad min/max")
            d = o.get("default")
            if d is not None:
                dl = d if isinstance(d, list) else [d]
                if hi == 1 and isinstance(d, list) and len(d) > 1:
                    errors.append(f"{o['id']}: default has too many values")
                if not lo <= len(dl) <= hi or any(x not in vals for x in dl):
                    errors.append(f"{o['id']}: default violates min/max or names an unknown value")
        if o.get("when"):
            try:
                check_expr(parse_expr(o["when"]), {**ctx, "allow": set()}, f"option {o['id']}.when", {"opt"})
            except LoadError as e:
                errors.append(str(e))
    history_blocks = [b for b in p["blocks"] if b.get("source", {}).get("from") == "history"]
    if len(history_blocks) > 1:
        errors.append("more than one history block")
    all_roots = ROOTS
    for b in p["blocks"]:
        where = f"block {b['id']}"
        roots = all_roots | ({"source"} if b.get("source") else set())
        try:
            if b.get("when"):
                check_expr(parse_expr(b["when"]), {**ctx, "allow": set()}, where + ".when", ROOTS - {"turn"})
            if b.get("content"):
                if re.search(r"<%|%>", b["content"]):
                    warnings.append(f"{where}: foreign_template (EJS-like syntax is literal text)")
                check_tree(parse_template(b["content"]), ctx, where, roots)
        except LoadError as e:
            errors.append(str(e) if str(e).startswith(where) else f"{where}: {e}")
        pl = b.get("placement")
        if pl and "by" in pl:
            o = opts.get(pl["by"])
            if not o or o["type"] != "choice" or o.get("max", 1) != 1:
                errors.append(f"{where}: placement switch needs a single choice option")
            else:
                bad = set(pl["cases"]) - {c["value"] for c in o["choices"]}
                if bad:
                    errors.append(f"{where}: placement cases name unknown values {sorted(bad)}")
        if (pl and pl.get("position") == "depth" or pl and "by" in pl) and not history_blocks:
            warnings.append(f"{where}: block.depth_without_history")
    for c in p.get("captures", []):
        for op in c["ops"]:
            if op["var"].split(".")[1] not in chat_vars:
                errors.append(f"capture {c['id']}: chat variable {op['var']!r} is not declared")
        probs = portable_problems(c["pattern"])
        if probs:
            errors.append(f"capture {c['id']}: not portable: {probs}")
        if c.get("when"):
            try:
                check_expr(parse_expr(c["when"]), {**ctx, "allow": set()}, f"capture {c['id']}.when", {"opt", "chat"})
            except LoadError as e:
                errors.append(str(e))
    for t in p.get("transforms", []):
        probs = portable_problems(t["find"])
        if probs and t.get("profile", "portable") == "portable":
            warnings.append(f"transform {t['id']}: transform.not_portable {probs}")
        for src in re.findall(r"\{\{(.*?)\}\}", t.get("replace", "") + t["find"]):
            if src.strip() in ("match",):
                continue
            try:
                check_expr(parse_expr(src), {**ctx, "allow": set()}, f"transform {t['id']}", {"opt", "chat", "global", "char", "user"})
            except LoadError as e:
                errors.append(str(e))
        if t.get("when"):
            try:
                check_expr(parse_expr(t["when"]), {**ctx, "allow": set()}, f"transform {t['id']}.when", {"opt", "chat"})
            except LoadError as e:
                errors.append(str(e))
    return errors, warnings


# ---------------------------------------------------------------- values

NUM_RE = re.compile(r"-?\d+(\.\d+)?")


def is_num(v):
    return (isinstance(v, (int, float)) and not isinstance(v, bool)) or (isinstance(v, str) and NUM_RE.fullmatch(v) is not None)


def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else float(v)


def truthy(v):
    if v is None or v is False:
        return False
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return v != 0
    if isinstance(v, str):
        return v != "" and v.lower() not in ("0", "false")
    if isinstance(v, (list, dict)):
        return len(v) > 0
    return True


def out_text(v):
    if v is None:
        return ""
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, float):
        return str(int(v)) if v.is_integer() and abs(v) < 2 ** 53 else repr(v)
    if isinstance(v, int):
        return str(v)
    if isinstance(v, list):
        return ", ".join(out_text(x) for x in v)
    if isinstance(v, dict):
        return json.dumps(v, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return v


def eq(a, b):
    if is_num(a) and is_num(b):
        return num(a) == num(b)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(eq(x, y) for x, y in zip(a, b))
    if type(a) is not type(b):
        return False
    return a == b


MASK = (1 << 64) - 1


def draw_u(seed, k):
    z = (seed + (k + 1) * 0x9E3779B97F4A7C15) & MASK
    z = ((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9) & MASK
    z = ((z ^ (z >> 27)) * 0x94D049BB133111EB) & MASK
    z ^= z >> 31
    return (z >> 11) / 2 ** 53


# ---------------------------------------------------------------- evaluation

class Env:
    def __init__(self, roots, preset, seed, picks, diags):
        self.roots, self.preset, self.seed, self.picks, self.diags = roots, preset, seed, picks, diags
        self.draws, self.loops, self.log = 0, 0, []
        self.opts = {o["id"]: o for o in preset.get("options", [])}

    def draw(self, fn):
        if self.draws >= LIMIT_DRAWS:
            raise RuntimeError("logic.limit: draws")
        u = draw_u(self.seed, self.draws); self.log.append(("draw", self.draws, fn)); self.draws += 1
        return u

    def warn(self, msg):
        self.diags.append(("warning", "logic.type", msg))


def ev(e, env, scope):
    k = e[0]
    if k == "lit":
        return e[1]
    if k == "name":
        n = e[1]
        if n in scope:
            return scope[n]
        return env.roots.get(n)
    if k == "get":
        base, key = ev(e[1], env, scope), ev(e[2], env, scope)
        if isinstance(base, dict):
            return base.get(out_text(key))
        if isinstance(base, list) and is_num(key) and float(num(key)).is_integer():
            i = int(num(key))
            return base[i] if -len(base) <= i < len(base) else None
        return None
    if k == "list":
        return [ev(x, env, scope) for x in e[1]]
    if k == "tern":
        return ev(e[2], env, scope) if truthy(ev(e[1], env, scope)) else ev(e[3], env, scope)
    if k == "and":
        return truthy(ev(e[1], env, scope)) and truthy(ev(e[2], env, scope))
    if k == "or":
        return truthy(ev(e[1], env, scope)) or truthy(ev(e[2], env, scope))
    if k == "not":
        return not truthy(ev(e[1], env, scope))
    if k == "neg":
        v = ev(e[1], env, scope)
        return -num(v) if is_num(v) else None
    if k == "cmp":
        op, a, b = e[1], ev(e[2], env, scope), ev(e[3], env, scope)
        if op == "==":
            return eq(a, b)
        if op == "!=":
            return not eq(a, b)
        if op in ("in", "not in"):
            if isinstance(b, list):
                r = any(eq(a, x) for x in b)
            elif isinstance(b, dict):
                r = out_text(a) in b
            elif isinstance(b, str):
                r = out_text(a) in b
            else:
                r = False
            return r if op == "in" else not r
        if not (is_num(a) and is_num(b)):
            env.warn(f"ordering on non-numbers {a!r} {op} {b!r}"); return False
        a, b = num(a), num(b)
        return {"<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b}[op]
    if k == "bin":
        op, a, b = e[1], ev(e[2], env, scope), ev(e[3], env, scope)
        if op == "~":
            return out_text(a) + out_text(b)
        if not (is_num(a) and is_num(b)):
            env.warn(f"arithmetic on non-numbers {a!r} {op} {b!r}"); return None
        a, b = num(a), num(b)
        if op in "/%" and b == 0:
            return None
        r = {"+": a + b, "-": a - b, "*": a * b, "/": a / b, "%": a % b}[op]
        return int(r) if isinstance(r, float) and r.is_integer() else r
    if k == "call":
        return call(e[1], e[2], env, scope)
    raise RuntimeError(k)


def call(fn, args, env, scope):
    if fn == "default":
        v = ev(args[0], env, scope)
        return v if v is not None and v != "" else ev(args[1], env, scope)
    a = [ev(x, env, scope) for x in args]
    if fn == "len":
        return 0 if a[0] is None else len(a[0]) if isinstance(a[0], (list, dict)) else len(out_text(a[0]))
    if fn == "has":
        return truthy(a[0])
    if fn in ("lower", "upper", "trim"):
        s = out_text(a[0]); return {"lower": s.lower, "upper": s.upper, "trim": s.strip}[fn]()
    if fn == "contains":
        return out_text(a[1]) in out_text(a[0])
    if fn == "starts_with":
        return out_text(a[0]).startswith(out_text(a[1]))
    if fn == "ends_with":
        return out_text(a[0]).endswith(out_text(a[1]))
    if fn == "replace":
        return out_text(a[0]).replace(out_text(a[1]), out_text(a[2]))
    if fn == "matches":
        return re.search(js_to_py(out_text(a[1])), out_text(a[0])) is not None
    if fn == "split":
        return out_text(a[0]).split(out_text(a[1]))
    if fn == "join":
        return out_text(a[1]).join(out_text(x) for x in (a[0] or []))
    if fn == "number":
        return num(a[0]) if is_num(a[0]) else None
    if fn == "text":
        return out_text(a[0])
    if fn == "round":
        return round(num(a[0]), int(num(a[1])) if len(a) > 1 else 0) if is_num(a[0]) else None
    if fn in ("min", "max"):
        vals = a[0] if len(a) == 1 and isinstance(a[0], list) else a
        vals = [num(v) for v in vals if is_num(v)]
        return (min if fn == "min" else max)(vals) if vals else None
    if fn == "abs":
        return abs(num(a[0])) if is_num(a[0]) else None
    if fn == "push":
        return list(a[0] or []) + [a[1]]
    if fn == "remove":
        return [x for x in (a[0] or []) if not eq(x, a[1])]
    if fn == "slice":
        lst = a[0] or []
        return lst[int(num(a[1])):int(num(a[2])) if len(a) > 2 and a[2] is not None else None]
    if fn == "keys":
        return sorted((a[0] or {}).keys())
    if fn == "get":
        return (a[0] or {}).get(out_text(a[1]), a[2] if len(a) > 2 else None)
    if fn == "choice_label":
        o = env.opts[a[0]]
        return next((c["label"] for c in o["choices"] if c["value"] == a[1]), None)
    if fn == "choice_text":
        o = env.opts[a[0]]
        sel = env.roots["opt"].get(a[0])
        sel = sel if isinstance(sel, list) else [] if sel is None else [sel]
        return o.get("separator", "\n\n").join(c.get("text", "") for c in o["choices"] if c["value"] in sel)
    if fn == "random":
        items = a[0] if len(a) == 1 and isinstance(a[0], list) else a
        return items[int(env.draw("random") * len(items))] if items else None
    if fn == "weighted":
        items, ws = a[0], [num(w) for w in a[1]]
        u, acc = env.draw("weighted") * sum(ws), 0
        for it, w in zip(items, ws):
            acc += w
            if acc > u:
                return it
        return None
    if fn == "randint":
        lo, hi = int(num(a[0])), int(num(a[1]))
        return lo + int(env.draw("randint") * (hi - lo + 1))
    if fn == "roll":
        m = re.fullmatch(r"(\d*)d(\d+)([+-]\d+)?", out_text(a[0]).replace(" ", ""))
        n, s = int(m.group(1) or 1), int(m.group(2))
        return sum(1 + int(env.draw("roll") * s) for _ in range(n)) + int(m.group(3) or 0)
    if fn == "pick":
        items, key = a[0], out_text(a[1])
        if key in env.picks and any(eq(env.picks[key], x) for x in items):
            return env.picks[key]
        v = items[int(env.draw("pick") * len(items))]
        env.picks[key] = v; env.log.append(("pick", key, v))
        return v
    raise RuntimeError(fn)


def assign(target, value, env):
    parts = target.split(".")
    store = env.roots[parts[0]]
    for p in parts[1:-1]:
        store = store.setdefault(p, {})
    store[parts[-1]] = value
    env.log.append(("set", target, value))


def render(nodes, env, scope, depth=0):
    if depth > LIMIT_DEPTH:
        raise RuntimeError("logic.limit: depth")
    out = []
    for n in nodes:
        k = n[0]
        if k == "text":
            out.append(n[1])
        elif k == "out":
            out.append(out_text(ev(n[1], env, scope)))
        elif k == "set":
            assign(n[1], ev(n[2], env, scope), env)
        elif k == "setblock":
            assign(n[1], render(n[2], env, scope, depth + 1).strip(), env)
        elif k == "if":
            for cond, body in n[1]:
                if truthy(ev(cond, env, scope)):
                    out.append(render(body, env, scope, depth + 1)); break
            else:
                if n[2] is not None:
                    out.append(render(n[2], env, scope, depth + 1))
        elif k == "each":
            seq = ev(n[2], env, scope)
            seq = list(seq.values()) if isinstance(seq, dict) else seq if isinstance(seq, list) else []
            for i, item in enumerate(seq):
                env.loops += 1
                if env.loops > LIMIT_LOOPS:
                    raise RuntimeError("logic.limit: loops")
                loop = {"index": i, "first": i == 0, "last": i == len(seq) - 1, "length": len(seq)}
                out.append(render(n[3], env, {**scope, n[1]: item, "loop": loop}, depth + 1))
    return "".join(out)


# ---------------------------------------------------------------- assembly

NAME_TOKENS = re.compile(r"\{\{\s*(char|user)\s*\}\}|<(BOT|CHAR|USER)>", re.I)


def names_sub(text, char, user):
    return NAME_TOKENS.sub(lambda m: user if (m.group(1) or m.group(2)).lower() == "user" else char, text or "")


def js_to_py(pattern):
    return re.sub(r"\(\?<(?![=!])", "(?P<", pattern)


def py_flags(flags):
    f = 0
    for c in flags or "":
        f |= {"i": re.I, "m": re.M, "s": re.S}.get(c, 0)
    return f


def expand_replacement(repl, m, env):
    def one(mo):
        tok = mo.group(0)
        if tok == "$$":
            return "$"
        if tok in ("$&", "$0", "{{match}}"):
            return m.group(0)
        if tok.startswith("$<"):
            return m.group(tok[2:-1]) or ""
        if tok.startswith("$"):
            n = int(tok[1:])
            return (m.group(n) or "") if n <= (m.re.groups) else tok
        return out_text(ev(parse_expr(tok[2:-2]), env, {}))
    return re.sub(r"\$\$|\$&|\$<[A-Za-z_][A-Za-z0-9_]*>|\$\d{1,2}|\{\{.*?\}\}", one, repl)


def find_pattern(t, env):
    def lit(mo):
        return re.escape(out_text(ev(parse_expr(mo.group(1)), env, {})))
    return re.sub(r"\{\{(.*?)\}\}", lit, t["find"])


def apply_transforms(text, transforms, effect, input_kind, distance, env):
    for t in transforms:
        if not t.get("enabled", True) or effect not in t["effects"] or input_kind not in t["inputs"]:
            continue
        d = t.get("depth", {})
        if effect != "stored" and distance is not None and not (d.get("min", 0) <= distance <= d.get("max", 10 ** 9)):
            continue
        if t.get("when") and not truthy(ev(parse_expr(t["when"]), env, {})):
            continue
        rx = re.compile(js_to_py(find_pattern(t, env)), py_flags(t.get("flags", "g")))

        def rep(m, t=t):
            return expand_replacement(t.get("replace", ""), m, env)
        text = rx.sub(rep, text, count=0 if "g" in t.get("flags", "g") else 1)
    return text


def resolve_options(preset, selections, diags):
    vals = {}
    for o in preset.get("options", []):
        v = selections.get(o["id"], o.get("default"))
        if o["type"] == "choice":
            lo, hi = o.get("min", 1), o.get("max", 1)
            order = [c["value"] for c in o["choices"]]
            sel = v if isinstance(v, list) else [] if v is None else [v]
            if v is None and "default" not in o:
                sel = order[:lo]
            if not lo <= len(sel) <= hi or any(x not in order for x in sel):
                diags.append(("warning", "option.invalid_selection", o["id"]))
                d = o.get("default")
                sel = d if isinstance(d, list) else [] if d is None else [d]
            sel = [x for x in order if x in sel]
            vals[o["id"]] = sel if hi > 1 else (sel[0] if sel else None)
        elif o["type"] == "toggle":
            vals[o["id"]] = bool(v) if v is not None else False
        elif o["type"] == "text":
            vals[o["id"]] = v if isinstance(v, str) else ""
        else:
            vals[o["id"]] = v if isinstance(v, (int, float)) else o.get("default", 0)
    for b in preset["blocks"]:
        if b.get("toggle"):
            vals[b["id"]] = bool(selections.get(b["id"], b["toggle"]["default"]))
    env = Env({"opt": vals}, preset, 0, {}, diags)
    for o in preset.get("options", []):
        if o.get("when") and not truthy(ev(parse_expr(o["when"]), env, {})):
            vals[o["id"]] = False if o["type"] == "toggle" else None
    return vals


def run(preset, inp):
    diags, trace = [], {"blocks": []}
    errs, warns = check_preset(preset)
    if errs:
        raise SystemExit("invalid preset:\n  " + "\n  ".join(errs))
    char, user = inp["card"]["name"], inp["persona"]["name"]
    opt = resolve_options(preset, inp.get("options", {}), diags)
    defaults = {v["name"]: v.get("default") for v in preset.get("variables", []) if v["scope"] == "chat"}
    baseline = {**defaults, **{k: v for k, v in inp.get("state", {}).items() if not k.startswith("_")}}
    chat = json.loads(json.dumps(baseline))
    picks_base = dict(inp.get("state", {}).get("_pick", {}))
    picks = dict(picks_base)
    turn = {v["name"]: v.get("default") for v in preset.get("variables", []) if v["scope"] == "turn"}
    hist = inp["history"]
    roots = {
        "opt": opt, "turn": turn, "chat": chat, "global": inp.get("global", {}), "char": char, "user": user,
        "card": {k: inp["card"].get(k) for k in ("name", "description", "personality", "scenario", "tags")},
        "persona": inp["persona"], "gen": inp["gen"], "model": inp["model"], "time": inp.get("time", {}),
        "group": inp.get("group", {"members": [], "active": []}),
        "history": {"count": len(hist), "user_count": sum(m["role"] == "user" for m in hist),
                    "assistant_count": sum(m["role"] == "assistant" for m in hist),
                    "last_user": next((m["content"] for m in reversed(hist) if m["role"] == "user"), None),
                    "last_assistant": next((m["content"] for m in reversed(hist) if m["role"] == "assistant"), None)},
    }
    env = Env(roots, preset, inp["seed"], picks, diags)
    gtype = inp["gen"]["type"]
    outputs = {}
    running = []
    for b in preset["blocks"]:
        reason = None
        if b.get("on") and gtype not in b["on"]:
            reason = "generation_type"
        elif b.get("toggle") and not opt.get(b["id"]):
            reason = "toggle_off"
        elif b.get("when") and not truthy(ev(parse_expr(b["when"]), env, {})):
            reason = "when_false"
        if reason:
            trace["blocks"].append({"id": b["id"], "ran": False, "reason": reason})
        else:
            running.append(b)
    sources = {
        "card.description": inp["card"].get("description"), "card.personality": inp["card"].get("personality"),
        "card.scenario": inp["card"].get("scenario"), "persona.description": inp["persona"].get("description"),
        "author_note": inp.get("author_note", ""), "memory": inp.get("memory", ""),
    }
    for phase in ("early", "normal", "late"):
        for b in [b for b in running if b.get("evaluate", "normal") == phase]:
            env.log = []
            src = b.get("source")
            scope = {}
            if src and src["from"] not in ("history", "examples"):
                if src["from"] == "lore":
                    key = src["anchor"] if src["anchor"] != "named" else "named:" + src["outlet"]
                    stext = names_sub(inp.get("lore", {}).get(key, ""), char, user)
                elif src["from"] == "channel":
                    stext = inp.get("channels", {}).get(src["name"], "")
                else:
                    stext = names_sub(sources[src["from"]], char, user)
                if not stext.strip() and not b.get("keep_empty"):
                    outputs[b["id"]] = (None, "source_empty"); continue
                scope["source"] = stext
                env.roots["source"] = stext
                text = render(parse_template(b["content"]), env, scope) if b.get("content") else stext
                env.roots.pop("source", None)
            elif src:
                outputs[b["id"]] = ("__" + src["from"], None); continue
            else:
                text = render(parse_template(b["content"]), env, scope)
            text = text.strip()
            ov = b.get("override")
            if ov:
                card_field = inp["card"].get({"card.system_prompt": "system_prompt", "card.post_history": "post_history"}[ov], "")
                if card_field and card_field.strip():
                    text = names_sub(card_field, char, user).replace("{{original}}", text).strip()
                    trace.setdefault("overrides", []).append(b["id"])
            outputs[b["id"]] = (text, None if (text or b.get("keep_empty")) else "empty")
            if env.log:
                trace.setdefault("effects", {})[b["id"]] = env.log
    # layout
    def placement_of(b):
        pl = b.get("placement", {"position": "sequence"})
        if "by" in pl:
            pl = pl["cases"].get(opt.get(pl["by"]), pl.get("default", {"position": "sequence"}))
        return pl
    seq, inserts = [], []
    for idx, b in enumerate(preset["blocks"]):
        if b["id"] not in outputs:
            continue
        text, why = outputs[b["id"]]
        status = {"id": b["id"], "ran": True}
        if why:
            status["result"] = why
            trace["blocks"].append(status); continue
        pl = placement_of(b)
        role = pl.get("role", b.get("role", "system"))
        if text == "__history":
            seq.append(("history",)); status["result"] = "history"
        elif text == "__examples":
            sep = b["source"].get("separator")
            for dlg in inp["card"].get("examples", []):
                if sep:
                    seq.append(("msg", "system", sep, b["id"]))
                for m in dlg:
                    seq.append(("msg", m["role"], names_sub(m["content"], char, user), b["id"]))
            status["result"] = "examples"
        elif pl["position"] == "depth":
            inserts.append((pl["depth"], pl.get("order", 100), 0, idx, role, text, b["id"]))
            status["result"] = f"depth {pl['depth']}"
        else:
            seq.append(("msg", role, text, b["id"])); status["result"] = "sequence"
        trace["blocks"].append(status)
    for n, e in enumerate(inp.get("lore", {}).get("at_depth", [])):
        inserts.append((e["depth"], e.get("order", 100), 1, n, e.get("role", "system"), names_sub(e["content"], char, user), "lore"))
    inserts.sort(key=lambda x: (x[1], x[2], x[3]))
    transforms = preset.get("transforms", [])
    hmsgs = []
    for i, m in enumerate(hist):
        dist = len(hist) - 1 - i
        inp_kind = "assistant" if m["role"] == "assistant" else "user"
        hmsgs.append((m["role"], apply_transforms(m["content"], transforms, "prompt", inp_kind, dist, env), "history"))
    messages = []
    for item in seq:
        if item[0] == "msg":
            messages.append({"role": item[1], "content": item[2], "from": item[3]})
            continue
        n = len(hmsgs)
        for pos in range(n + 1):
            for d, o, kr, i2, role, text, bid in inserts:
                if max(0, n - d) == pos:
                    messages.append({"role": role, "content": text, "from": bid})
            if pos < n:
                messages.append({"role": hmsgs[pos][0], "content": hmsgs[pos][1], "from": "history"})
    staged = {k: v for k, v in chat.items() if baseline.get(k) != v}
    staged_picks = {k: v for k, v in picks.items() if picks_base.get(k) != v}
    result = {"messages": messages, "trace": trace, "staged": staged, "staged_picks": staged_picks,
              "draws": env.draws, "diagnostics": diags + [("warning", "check", w) for w in warns]}
    if inp.get("reply") is not None:
        result["commit"] = commit(preset, inp["reply"], chat, env)
    return result


def expand_capture(value, m):
    """Capture templates (9.4): $0, $1..$99, $<name>, $$ and nothing else."""
    def one(mo):
        tok = mo.group(0)
        if tok == "$$":
            return "$"
        if tok.startswith("$<"):
            return m.group(tok[2:-1]) or ""
        n = int(tok[1:])
        return (m.group(n) or "") if n <= m.re.groups else tok
    return re.sub(r"\$\$|\$<[A-Za-z_][A-Za-z0-9_]*>|\$\d{1,2}", one, value)


def apply_op(state, op, m):
    def val():
        v = expand_capture(op["value"], m)
        a = op.get("as", "text")
        if a == "number":
            if not is_num(v):
                raise ValueError(f"not a number: {v!r}")
            return num(v)
        if a == "json":
            return json.loads(v)
        if a == "bool":
            return truthy(v)
        return v
    name = op["var"].split(".")[1]
    cur = state.get(name)
    o = op["op"]
    if o == "set":
        state[name] = val()
    elif o == "unset":
        state[name] = None
    elif o in ("push", "remove", "pop", "shift"):
        if cur is None:
            cur = []
        if not isinstance(cur, list):
            raise ValueError(f"{o} on a non-list {name}")
        if o == "push":
            state[name] = cur + [val()]
        elif o == "remove":
            v = val(); state[name] = [x for x in cur if not eq(x, v)]
        elif o == "pop":
            state[name] = cur[:-1]
        else:
            state[name] = cur[1:]
    elif o == "append":
        state[name] = out_text(cur) + val()
    elif o == "add":
        v = val()
        if not (is_num(v) and is_num(cur if cur is not None else 0)):
            raise ValueError(f"add on non-numbers {name}")
        r = num(cur or 0) + num(v)
        state[name] = int(r) if float(r).is_integer() else r
    else:
        raise ValueError(f"{o} not in this sketch")


def commit(preset, reply, chat_after_assembly, env):
    working = json.loads(json.dumps(chat_after_assembly))
    matches, errors = [], []
    for c in preset.get("captures", []):
        if c.get("when") and not truthy(ev(parse_expr(c["when"]), env, {})):
            continue
        rx = re.compile(js_to_py(c["pattern"]), py_flags(c.get("flags", "")))
        found = list(rx.finditer(reply))
        matches.append((c, found))
    trial = json.loads(json.dumps(working))
    report = []
    try:
        for c, found in matches:
            report.append({"capture": c["id"], "matches": [m.group(0) for m in found] or "no_match"})
            for m in found:
                for op in c["ops"]:
                    apply_op(trial, op, m)
        working = trial
    except ValueError as e:
        errors.append(("error", "capture.error", str(e)))
    spans = sorted((m.start(), m.end()) for c, found in matches if c.get("strip", True) for m in found)
    text, last = [], 0
    for s, e in spans:
        if s >= last:
            text.append(reply[last:s]); last = e
    text.append(reply[last:])
    stored = "".join(text)
    stored = re.sub(r"[ \t]+\n", "\n", stored)
    stored = re.sub(r"\n{3,}", "\n\n", stored).strip()
    env.roots["chat"] = working
    stored = apply_transforms(stored, preset.get("transforms", []), "stored", "assistant", None, env)
    display = apply_transforms(stored, preset.get("transforms", []), "display", "assistant", 0, env)
    return {"captures": report, "state_after": working, "stored": stored, "display": display, "diagnostics": errors}


def main(argv):
    if len(argv) >= 3 and argv[1] == "check":
        p = json.load(open(argv[2], encoding="utf-8"))
        errs, warns = check_preset(p)
        for w in warns:
            print("warning:", w)
        for e in errs:
            print("error:", e)
        print("ok" if not errs else f"{len(errs)} error(s)")
        return 1 if errs else 0
    if len(argv) >= 4 and argv[1] == "run":
        p = json.load(open(argv[2], encoding="utf-8"))
        inp = json.load(open(argv[3], encoding="utf-8"))
        print(json.dumps(run(p, inp), indent=2, ensure_ascii=False))
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
