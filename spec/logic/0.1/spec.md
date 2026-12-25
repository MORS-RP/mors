# MORS Logic 0.1 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **draft**, first draft 2026-12-25. Extracted from [MORS Preset 0.1](../../preset/0.1/spec.md) revision 9 §7
without change of meaning; earlier history is in the Preset changelog ([`CHANGELOG.md`](../../../CHANGELOG.md)).
Companion documents: [MORS Preset 0.1](../../preset/0.1/spec.md), the reference host (§11), and
[MORS Lore 0.1](../../lore/0.1/spec.md), whose regex triggers follow §7.
Conformance tests: [`tests/logic/logic-cases.json`](../../../tests/logic/logic-cases.json) (§12).
Decision records: [`decisions/`](../../../decisions/) (0002, 0005, 0008).

## 1. Scope and guarantees

MORS Logic is the only logic allowed in a MORS document. It is small on purpose: it always terminates, it is
deterministic given its inputs (including the seed), it has no I/O, and every read and write can be found
statically. It uses the familiar `{{ … }}` tags.

It has two forms: a **template** is text with tags (§2), and an **expression** (§3) stands inside a tag, or alone as
a condition. MORS Logic is embedded in a **host module**: a MORS module that says where templates and expressions
appear in its documents and defines what §11 lists, such as the roots every name starts at. MORS Preset 0.1 is the
reference host (its §7); other modules may embed MORS Logic too. Examples in this document use the roots of the
reference host (`opt`, `turn`, `chat`, `global`, `char`, …).

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119. "Engine" means any program that evaluates MORS
Logic in the documents of a host module (a frontend, an agent harness, a test runner).

## 2. Tags

| Tag | Meaning |
|---|---|
| `{{ expr }}` | output the value of `expr` (§4) |
| `{{#if expr}}` … `{{#elif expr}}` … `{{#else}}` … `{{/if}}` | conditional; only the taken branch is evaluated |
| `{{#each name in expr}}` … `{{/each}}` | loop over a list (or a map's values); `name` and `loop` are bound inside |
| `{{#set target = expr}}` | assignment |
| `{{#set target}}` … `{{/set}}` | assignment of the evaluated body, trimmed, as a string |
| `{{// comment }}` | ignored; ends at the first `}}` |
| `{{#raw}}` … `{{/raw}}` | literal text, tags inside are not interpreted |

**Tag syntax.** Every tag, comments included, is `"{{" "~"? ws* head ws* "~"? "}}"`: `{{ #if x }}`, `{{#if(x)}}`
and `{{~// c ~}}` are tags; a `~` must touch the braces (`{{ x ~ }}` is a parse error). `{{#else x}}`, `{{/if x}}`,
`{{#raw x}}` and unknown `{{#name}}` are parse errors. In a run of three or more `{`, the leftmost `{{` starts the
tag. A tag ends at the first `}}` that is not inside a string literal; a comment ends at the first `}}` even inside
quotes (`{{// '}}' }}` leaves `' }}` as text); `{{#raw}}` ends at the first `{{/raw}}`. A literal `{{` outside `#raw`
is written `{{ '{{' }}`.

**Targets.** `target` is `<root>.<name>`, where `<root>` is a writable root that the host defines (§11; MORS Preset:
`turn` or `chat`), optionally followed by `.<key>` segments; a key is 1 to 64 characters of `[A-Za-z0-9_]` (a key
that is not a name, such as `0`, is read back with an index: `chat.m['0']`). Missing or `null` intermediate maps are
created; a non-map in the way skips the write with `logic.type`. A whole root, a read-only root, a loop variable or
an unknown root as target is a load error.

**Loops.** `#each` over a list iterates its items; over a map, its values in the order of `keys(map)` (§6); over
anything else, nothing, with `logic.type`. Inside, `loop.index` (0-based), `loop.first`, `loop.last` and
`loop.length` are available. The loop name must not be a root, a reserved word or `loop`; a nested `#each` shadows
`loop`.

**Whitespace.** Line breaks are LF, CRLF and CR. Whitespace means what ECMAScript `String.prototype.trim` removes
(U+00A0, U+2028 and U+3000 included). A line that contains only whitespace and tags that produce no output (`#if`,
`#elif`, `#else`, `/if`, `#each`, `/each`, `#set` in both forms, `/set`, comments) is removed entirely, including its
line break (the "standalone line" rule). `#raw` tags make a line non-standalone. Then a `~` touching the braces trims
whitespace, line breaks included, on that side, up to the next non-whitespace character or the neighbouring tag; raw
content is never trimmed. Because the standalone rule comes first, a `~` on a standalone tag can still take the
previous line break: `A\n{{~#if true}}\nB{{/if}}` gives `AB`, and `A\n{{#if true~}}\n\nB{{/if}}` gives `A\nB`.

## 3. Expression grammar

```
expr     = ternary ;
ternary  = or [ "?" expr ":" expr ] ;                       (* lazy: only the chosen side is evaluated *)
or       = and { "or" and } ;                               (* short-circuit *)
and      = not { "and" not } ;                              (* short-circuit *)
not      = "not" not | cmp ;
cmp      = concat [ ( "==" | "!=" | "<" | "<=" | ">" | ">=" | "in" | "not" "in" ) concat ] ;
concat   = sum { "~" sum } ;                                (* string concatenation *)
sum      = product { ( "+" | "-" ) product } ;
product  = unary { ( "*" | "/" | "%" ) unary } ;
unary    = "-" unary | postfix ;
postfix  = ( name | call | list | "(" expr ")" ) { "." name | "[" expr "]" } | literal ;
call     = name "(" [ expr { "," expr } ] ")" ;
list     = "[" [ expr { "," expr } ] "]" ;
literal  = string | number | "true" | "false" | "null" ;
string   = "'" { char | escape } "'" | '"' { char | escape } '"' ;
escape   = "\\" ( "\\" | "'" | '"' | "n" | "t" | "u{" hex [ hex [ hex [ hex [ hex [ hex ] ] ] ] ] "}" ) ;
number   = digit { digit } [ "." digit { digit } ] ;
name     = letter { letter | digit | "_" } ;               (* ASCII; case-sensitive *)
```

Comparison operators do not chain (`a < b < c` is a parse error). `and`, `or`, `not`, `in`, `true`, `false`, `null`
are reserved words; after `.` a reserved word is a member name (`opt.in`). Postfix applies to names, calls, lists
and parenthesised expressions, not to literals: `1.x`, `'abc'[0]` and `null.x` are parse errors; `[1, 2][0]` and
`('abc')[0]` are not. There is no unary `+`; `-` and `not` are the only prefix operators. Number literals are ASCII
digits; `1.` and `.5` are parse errors; a literal too large for a double is a load error. In strings, `\u{…}` takes
1–6 hex digits naming a code point in 0–10FFFF that is not a surrogate; `\uXXXX` without braces and any other escape
are load errors; raw line breaks inside strings are allowed.

## 4. Names and roots

Every name in an expression starts at a root that the host defines (§11). An unknown root is a load-time error.

A missing member of an existing root reads as `null`. Members are own data only: `global.m['constructor']` is
`null`. `.x` on a string, number, boolean or list gives `null` with `logic.type`; `.x` and `[i]` on `null` give
`null` silently. Indexing: `list[i]` with an integer or integer numeric string (negative counts from the end; out of
range `null`), `map[k]` with a string; anything else `null` with `logic.type`. Text that the host supplies (MORS
Preset: text coming from `history`, `card`, `persona` and option text) is a value like any other: it is output as is
and never parsed (MORS Preset §11). Which roots each kind of expression may read is the host's (§11).

## 5. Values, truthiness and comparison

Values: `null`, booleans, numbers (IEEE-754 doubles), strings (Unicode), lists, maps (string keys).

**Falsy:** `null`, `false`, `0`, `""`, `"0"`, `"false"` (ASCII case-insensitive), empty list, empty map.
Everything else is truthy. The two strings are falsy because chat state captured from text holds strings. Other
numeric strings equal to zero (`"00"`, `"0.0"`) are truthy, although `"00" == 0`.

**Numeric strings** match `[+-]?[0-9]+(\.[0-9]+)?` (ASCII digits): `"01"`, `"-2.5"` and `"+5"` are numeric;
`" 1"`, `"1."`, `".5"`, `"1e1"` and non-ASCII digits are not. A string of that form whose value is not a finite
double (about 310 digits or more) is not numeric either.

**Equality** (`==`, `!=`): if both sides are numbers or numeric strings, they compare as numbers (`'01' == 1`,
`'1' == '1.0'`); otherwise they compare by type and value, strings exactly (case-sensitive). `null == null`; `null`
equals nothing else. Lists compare element by element and maps key by key (same key set), both with this equality:
`[1, 2] == ['1', '2.0']` is true; a map `{x: true}` and a map `{x: 1}` are not equal.

**Ordering** (`<`, `<=`, `>`, `>=`): both sides must be numbers or numeric strings; otherwise the result is `false`
and `logic.type` is reported.

**Membership** (`in`, `not in`): `x in list` is element equality; `x in map` tests a key, with a string `x`, or a
number by its output text; `x in string` tests a substring, with a string `x`, or a number by its output text
(`5 in 'a5'`); `null in` a map or string is false. Any other combination is false with `logic.type` (for `not in`
too).

**Logic**: `and` and `or` return `true` or `false` (`0 or 'f'` is `true`); use `default()` for a fallback value.

**Arithmetic** works on numbers and numeric strings; anything else yields `null` with `logic.type`. `%` is the
remainder of truncating division, as in ECMAScript (`-7 % 3` is `-1`). Division or remainder by zero, and any
non-finite result (overflow), yield `null` with `logic.type`. `~` converts both sides to output text (§8) and
concatenates.

## 6. Functions

All functions are pure, except the random ones, which consume draws (§9).

| Function | Result |
|---|---|
| `len(x)` | length of a string (code points), list or map; `0` for `null`; a number or boolean: `null` + `logic.type` |
| `has(x)` | `x` is truthy (alias for readability) |
| `default(x, d)` | `x` if `x` is not `null` and not `""`, else `d` (lazy) |
| `lower(s)`, `upper(s)`, `trim(s)` | string case and whitespace |
| `contains(s, t)`, `starts_with(s, t)`, `ends_with(s, t)` | string tests |
| `replace(s, a, b)` | replace every literal occurrence of `a` |
| `matches(s, pattern)` | regex test (§7) |
| `split(s, sep)`, `join(list, sep)` | `split(s, '')` gives code points |
| `number(x)` | number from a number or numeric string, else `null` (no diagnostic: `number` is how a template tests a value) |
| `text(x)` | output text of `x` (§8) |
| `round(n, digits = 0)`, `min(…)`, `max(…)`, `abs(n)` | `round` rounds half away from zero on the exact binary value (`round(2.5)` = 3, `round(2.675, 2)` = 2.67); negative `digits` allowed; `min(a, b, …)` or `min(list)` (likewise `max`); an empty list gives `null`; `min()` is a load error |
| `push(list, x)`, `remove(list, x)`, `slice(list, start, end?)`, `keys(map)`, `get(map, key, d?)` | new values; nothing is mutated; `slice` adds the length to negative indices, then clamps (`slice([1,2,3], -5, 2)` = `[1, 2]`); `keys` is sorted by UTF-16 code units (as RFC 8785); `get` returns `d` only when the key is absent; a first argument that is not a map (a list included) gives `null` + `logic.type`, and `d` is not used |
| `random(a, b, …)` or `random(list)` | one element, uniform |
| `weighted(list, weights)` | one element, weights are non-negative numbers |
| `randint(lo, hi)` | integer in `[lo, hi]` |
| `roll(dice)` | total of dice notation `NdS`, `dS`, `NdS+M`, `NdS-M` (§9) |
| `pick(list, key)` | an element kept under `key` in a pick store the host provides (§9; MORS Preset: the pick map in chat state, stable for the whole chat); a host without one makes `pick` draw on every call |

Unknown functions and calls with the wrong number of arguments are load-time errors. An argument of the wrong type
gives `null` with `logic.type` (so `trim(null)` warns). `lower` and `upper` are locale-independent;
`replace(s, '', b)` returns `s`. A host may define host functions of its own (§11; MORS Preset: `choice_label`,
`choice_text`). Engines MUST NOT add unprefixed functions; experimental ones are named `x_<vendor>_<name>` and make
the document non-portable.

## 7. Patterns

A pattern (the source of an ECMAScript regular expression, with its flags) is **portable** when it is valid under the
syntax rules of the `u` flag (no Annex B forms), uses no syntax newer than ES2018, uses no escape whose meaning
depends on `u` (only `\p`, `\P` and `\u{…}`) unless its own flags include `u`, and:

1. it is at most 1,000 UTF-16 code units long;
2. no group that contains an unbounded quantifier (`*`, `+`, `{n,}`) is itself repeated by a quantifier whose
   maximum is greater than 1 (`*`, `+`, `{n,}`, and `{n}` or `{m,n}` with `n > 1`): no nested repetition;
3. it has at most two **broad wildcards**, and no two of them are adjacent. A broad wildcard is an unbounded
   quantifier on `.`, `\s`, `\S`, `\w`, `\W`, `\d`, `\D`, `[^]`, or a set made of a class escape and its complement
   (`[\s\S]`, `[\w\W]`, `[\d\D]`, either order, and `[\p{X}\P{X}]` under `u`), or on a group (capturing,
   non-capturing or named) whose only content is one of these with no quantifier of its own, or such a group. Plain
   groups are transparent, so `(.)*`, `(?:[\s\S])+` and `((.))*` are broad wildcards, while a group with quantified
   content, such as `(.{2})*` or `(.?)*`, is not, and neither is an alternation such as `(.|\s)*`. `\s`, `\w` and `\d`
   count on purpose: the strictest validator a major engine ships counts them too. Narrow classes such as `[^<>]*` or
   `[ \t]*` don't count. Two broad wildcards are adjacent when only group delimiters and quantifiers stand between
   them (`(.*)(.*)` fails); `|` and zero-width assertions separate them;
4. every number in a braced quantifier is at most 1,000,000.

The profile is a **lint, not a performance bound**: some portable patterns still backtrack badly. Other modules use
this definition by reference (MORS Preset §10.4 for transforms and captures, MORS Lore §6.2 for regex triggers).

**`matches(s, pattern)`** is a regex test with flag `u`. `pattern` must be portable (checked as a pattern whose flags
are `u`), use no lookaround and no backreferences, have no number above 1,000 in a braced quantifier, and, along any
chain of nested braced quantifiers (one inside the operand of another; groups, concatenation and alternation pass
the chain through, and the quantifiers `*`, `+` and `?` between two braced quantifiers neither count nor break it), a
product of counts of at most 1,000 (the count of `{n}` and `{n,}` is `n`, of `{m,n}` it is `n`; a count of 0 counts
as 1), so an automaton-based matcher runs it in linear time. `(?:a{10}){100}` is allowed; `(?:a{100}){11}` and
`(?:(?:a{100})?){11}` are not. A literal pattern is checked at load (invalid or not allowed: one `logic.parse` at the
pattern literal, however many rules it breaks); a computed one at run time (invalid or not allowed: `false` +
`logic.type`). An engine whose matcher backtracks MUST run each call under a time budget (as MORS Preset §10.4); a
call that runs over it gives `false` + `logic.type`, and conformance tests never rely on one.

## 8. Output

`{{ expr }}` outputs: strings as they are; numbers as ECMAScript `Number::toString` (which agrees with RFC 8785:
`3`, `0.5`, `1e+21`, `1e-7`, `-0` as `0`); `true` / `false`; `null` as nothing; lists as their items' output joined by
`", "`; maps as JSON in RFC 8785 canonical form. **Output is never parsed again**: a value that contains `{{ … }}` is
output literally.

## 9. Randomness

The host supplies a 64-bit **seed** for each evaluation scope it defines (§11; MORS Preset: one generation). Random
functions consume **draws** numbered 0, 1, 2… in evaluation order within that scope; branches that are not evaluated
consume nothing, and neither does anything else the host does not evaluate (MORS Preset: blocks that do not run).

Draw `k` is `u = (x_k >> 11) / 2^53`, a number in `[0, 1)`, where `x_k` is the k-th output (0-based) of SplitMix64
(Steele, Lea, Flood 2014) seeded with `seed`: state `seed + (k + 1) * 0x9E3779B97F4A7C15` (wrapping, 64-bit) passed
through the SplitMix64 mixing function `mix64`: `z ← (z ⊕ (z >> 30)) × 0xBF58476D1CE4E5B9`;
`z ← (z ⊕ (z >> 27)) × 0x94D049BB133111EB`; the result is `z ⊕ (z >> 31)`, all modulo 2^64 (`>>` is a logical
shift). `random` picks index `floor(u * n)`; `randint(lo, hi)` returns `lo + floor(u * (hi - lo + 1))`; `weighted`
returns the first element whose cumulative weight exceeds `u * total`; `roll` consumes one draw per die, a die being
`1 + floor(u * S)`. Dice notation is `^([0-9]+)?d([0-9]+)([+-][0-9]+)?$` (no spaces, a lowercase `d`) with
`1 ≤ N ≤ 100` (an empty `N` is 1), `1 ≤ S ≤ 1000` and `0 ≤ M ≤ 1000`.

**Degenerate calls** return `null` with `logic.type` and consume no draw: `random()`, `random([])`, `pick([], k)`,
`weighted` with empty or mismatched lists, a negative weight or a zero total, `randint` with non-integers or
`lo > hi`, `roll` with bad notation.

Seeds are carried as decimal strings (up to 2^64−1) or `0x` strings with up to 16 hex digits wherever JSON is used,
because JSON numbers lose precision above 2^53.

`pick(list, key)` reads the value that the host's **pick store** holds for `key` (§11; MORS Preset: the pick map,
its §7.7). If it holds a value that is still an element of `list`, that value is returned without a draw, and the
call stores nothing. Otherwise one draw chooses an element, which the host stores under `key`. Keys are strings.
Where the host provides no pick store, nothing is stored: `pick` draws on every call.

## 10. Errors, diagnostics and limits

**Load-time errors** make the item that holds them invalid (an item is what the host checks and skips as one unit,
§11; MORS Preset: a block, option, capture or transform): parse errors (text that the grammar of §3, or the tag
syntax and nesting of §2, rejects); unknown roots or functions; wrong arity; writes to read-only roots; reads of a
root the expression may not read, and calls to random functions where the host does not allow them (§11); and the
load errors the host adds for its own roots and functions (§11). Validators MUST reject a document that holds a load
error; they report every error they find (conformance compares each error's code, the position it points at, and
the normative `data` members, below). A load error points at the first character of the token that cannot be
accepted; when there is none, the end-of-input rule (below) applies. Each tag is checked on its own: a control tag
where none is allowed, an empty tag and an unterminated `{{` are one error each, at the tag's `{{` (an unterminated
`{{` is not an end-of-input error).

**Runtime problems** (type mismatches, division by zero, degenerate random calls) produce `null` or `false` as
defined above and a `logic.type` warning with the item id (§11) and source position. They never abort the host's
evaluation (MORS Preset: assembly). A run-time diagnostic raised by a function call points at the start of the call;
one raised by an operator points at the operator (at its first character: the `not` of `not in`).

**Limits** per evaluation scope (§11; MORS Preset: per assembly), each with the name `logic.limit` reports in
`data.limit`: 10,000 loop iterations in total (`loops`), 10,000 random draws (`draws`), nesting depth 64 (`depth`,
below), 1 MiB (1,048,576 UTF-8 bytes) of output per template (MORS Preset: per block) (`output`) and for any value a
template builds, measured as the UTF-8 length of its output form (§8) (`size`), and a **work bound** of 64 Mi units
(`work`): every function call counts the size of its evaluated arguments (a string its length in UTF-16 code units,
a list or map the total of its keys and values) and every `~` the length it builds. Results near the work bound may
differ between engines; conformance tests stay far from it.

Nesting depth is counted separately for block tags and for expression nesting. In an expression, each of these is one
level deeper than the expression that holds it: a parenthesised expression, a list, an index `[…]`, the arguments of
a call, a branch of `? :`, and the operand of a prefix `-` or `not`. Binary operators open no level, so
`1 + 1 + … + 1` is flat however long.

An evaluation that exceeds a limit reports `logic.limit`; the host says what is then skipped and undone (§11).

**Diagnostics.** MORS Logic reports three codes:

| Code | Level | When |
|---|---|---|
| `logic.parse` | error | load-time template or expression error (above); the item is skipped |
| `logic.type` | warning | runtime type problem (§5, and wherever this document gives `logic.type`); also load-time type lints that the host defines |
| `logic.limit` | error | a limit above exceeded (the host says what is skipped, §11) |

Diagnostics may carry **`data`**, an object. `data.limit` of `logic.limit` is normative, one of `loops`, `draws`,
`depth`, `output`, `size`, `work`; conformance compares only it. Other members (such as a `check` on `logic.parse`)
are informative.

**Positions.** A diagnostic inside a string points at a position in that string: 1-based line and column in UTF-16
code units, and the 0-based UTF-16 offset; lines end at LF, CRLF or CR. An error at the end of an expression points
just after its last character that is not whitespace (the **end-of-input rule**); any other load error points at the
first character of the token that cannot be accepted.

## 11. Hosts

A host module MUST define:

1. its **roots** (§4): their names and contents, which of them hold host text, which are writable, what may be
   written to them, and how writes are staged (§2);
2. the **kinds of template and expression** its documents hold, and for each kind which tags it may hold and which
   roots it may read; a read of any other root is a load error (§10);
3. its **host functions**, if any: name, arguments, result and load-time rules (§6);
4. its **pick store**: where `pick` keeps its values (§9), or that it has none;
5. its **seed** and **evaluation scope**: where the 64-bit seed comes from, which evaluations share it and its draw
   numbering (§9), and over which the limits of §10 are counted;
6. whether **random functions** (`random`, `weighted`, `randint`, `roll`, `pick`) are allowed in each kind of
   expression; a call where they are not is a load error (§10);
7. what an **item** is, and what an engine skips or undoes when an item has a load error or an evaluation exceeds a
   limit (§10);
8. which **item id** each diagnostic carries (§10).

MORS Preset 0.1 §7 is the reference host.

## 12. Conformance

The conformance table is [`tests/logic/logic-cases.json`](../../../tests/logic/logic-cases.json), format
`mors.logic.cases` 0.1 ([`tests/FORMAT.md`](../../../tests/FORMAT.md)). Its rows run against the root set of the
reference host, MORS Preset 0.1 (its §7.3, with the host functions of its §7.5 and the pick map of its §7.7), as the
table's `description` declares; a row's `check` names the kind of template or expression in the terms of MORS Preset
§7.8.

## Changelog

- **2026-12-25, first draft.** Extracted from MORS Preset 0.1 revision 9 §7, with the definition of a portable
  pattern from its §10.4 and the `logic.*` diagnostics and position rules from its §14, without change of meaning.
  Where the Preset text named its own roots, blocks or assembly, this text names what a host defines (§11) and gives
  the Preset case in parentheses. Later changes are listed in [`CHANGELOG.md`](../../../CHANGELOG.md).

## Open questions

- **L-Q1. Portable regex limits** (was MORS Preset open question Q5). Calibrated on one 685-pattern pack (MORS
  Preset §10.4). Needs the engine's own validator source and more packs, and a decision on the 20% of patterns in
  typical unported packs that fail, mostly nested repetition (keep them as `native`, or relax). The profile is a
  lint; known slow portable shapes (`(a|aa)*c`, `[^<]*[^<]*!`) are left to the time budget.
