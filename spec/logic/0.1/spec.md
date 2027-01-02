# MORS Logic 0.1 — draft

Part of **MORS — Measurable Open Roleplay Standard**.

Status: **draft**, revision 3 of 2027-01-02. First draft 2026-12-25, extracted from
[MORS Preset 0.1](../../preset/0.1/spec.md) revision 9 §7 without change of meaning; earlier history is in the Preset
changelog ([`CHANGELOG.md`](../../../CHANGELOG.md)). Revision 1 (2026-12-25) answers the notes of an independent
implementation written from this text alone: it states the readings that implementation had to choose, and makes
the conformance table runnable without MORS Preset. Revision 2 (2026-12-25) answers a second round of notes, from two
independent implementations: it defines read records here (§4), states the readings they still differed on, and
corrects the property-escape example (§7) (see the changelog). Revision 3 (2027-01-02) rewrites the scope
statement in §1 to name MORS Memory Expressions (decision 0013); it is editorial, and §§2–12 are unchanged from
revision 2.
Companion documents: [MORS Preset 0.1](../../preset/0.1/spec.md), the reference host (§11), and
[MORS Lore 0.1](../../lore/0.1/spec.md), whose regex triggers follow §7.
Conformance tests: [`tests/logic/logic-cases.json`](../../../tests/logic/logic-cases.json) and the fixture that
[`tests/FORMAT.md`](../../../tests/FORMAT.md) describes for it (§12).
Decision records: [`decisions/`](../../../decisions/) (0002, 0005, 0008).

## 1. Scope and guarantees

MORS Logic is the language for templates and conditions in fields that embed Logic.
The [Agents 0.2 Memory profile](../../agents/0.2/spec.md#18-memory) defines a separate language,
[MORS Memory Expressions](../../agents/0.2/spec.md#19-mors-memory-expressions-mors-me), for record functions. Supporting one
does not imply support for the other. The host field determines which grammar applies.

MORS Logic always terminates and is deterministic given its inputs (including the seed). It has no I/O.
Every read and write can be found statically. Templates use the familiar `{{ … }}` tags.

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
quotes (`{{// '}}' }}` leaves `' }}` as text); `{{#raw}}` ends at the first closing `/raw` tag, in any form the tag
syntax allows (`{{/raw}}`, `{{~ /raw ~}}`); `{{/raw x}}` is not one and stays raw text. Inside `#raw`, nothing is a
tag or a string literal: `{{#raw}}{{ '{{/raw}}' }}{{/raw}}` ends inside the quotes. A literal `{{` outside `#raw` is
written `{{ '{{' }}`.

**Targets.** `target` is the run of characters after `#set` up to the first whitespace or `=`, and it is
written without whitespace: `<root>.<name>`, where `<root>` is a writable root that the host defines (§11; MORS
Preset: `turn` or `chat`) and `<name>` is a name (§3) of at most 64 characters, a reserved word allowed
(`turn.in`), optionally followed by `.<key>` segments; a key is 1 to 64 characters of `[A-Za-z0-9_]` (a key that is
not a name, such as `0`, is read back with an index: `chat.m['0']`). Missing or `null` intermediate maps are
created; a non-map in the way skips the write with `logic.type`. A whole root, a read-only root, a loop variable or
an unknown root as target is a load error, and so is a name or key that breaks these rules. An invalid target is one
load error, at its first character, whatever characters it holds (`{{#set turn.x-y = 1}}` and `{{#set turn.é = 1}}`
are one error each).

**Values do not change.** A write replaces the value of its variable (for a key path, also the maps along the path),
so a value read earlier, a whole root or the list an `#each` iterates included, keeps what it held
(`{{#set turn.s = turn}}` stores what `turn` held before the write).

**Loops.** `#each` over a list iterates its items; over a map, its values in the order of `keys(map)` (§6); over
anything else, nothing, with `logic.type`. Inside, `loop.index` (0-based), `loop.first`, `loop.last` and
`loop.length` are available. The loop name must not be a root, a reserved word or `loop`; a nested `#each` shadows
`loop`. A nested `#each` may reuse the name of an enclosing loop: its list is evaluated before the new name is bound,
and the outer binding is back after `{{/each}}`.

**Whitespace.** Line breaks are LF, CRLF and CR. Whitespace means what ECMAScript `String.prototype.trim` removes
(U+00A0, U+2028 and U+3000 included). A line that holds at least one tag that produces no output (`#if`, `#elif`,
`#else`, `/if`, `#each`, `/each`, `#set` in both forms, `/set`, comments) and otherwise only whitespace is removed
entirely, including its line break (the "standalone line" rule); a line without such a tag, a blank line included,
stays. A tag that contains line breaks joins the lines it touches into one line for this rule. The last line, without
a line break, follows the same rule; the line break before it belongs to the line before. `#raw` tags make a line
non-standalone. Then a `~` touching the braces trims whitespace, line breaks included, on that side, up to the next
non-whitespace character or the neighbouring tag, a tag on a removed line included
(`a  \n{{#set turn.x = 1}}\n  {{~ 'y' }}` gives `a  \ny`); raw content is never trimmed. Because the standalone rule
comes first, a `~` on a standalone tag can still take the previous line break: `A\n{{~#if true}}\nB{{/if}}` gives
`AB`, and `A\n{{#if true~}}\n\nB{{/if}}` gives `A\nB`.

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

Tokens may be separated by whitespace (§2; U+0085 and U+200B are not whitespace). A name or reserved word runs to
the first character that cannot continue a name (`notnull` is a name). In a tag head, the directive and the `in` of
`#each` likewise end at the first character that cannot continue a name: `{{#if(x)}}` and `{{#each x in[1]}}` are
valid. A `~` that touches `}}` is the trim marker, never the `~` operator (`{{ 'a' ~}}`).

Comparison operators do not chain (`a < b < c` is a parse error). `and`, `or`, `not`, `in`, `true`, `false`, `null`
are reserved words; after `.` a reserved word is a member name (`opt.in`). Postfix applies to names, calls, lists
and parenthesised expressions, not to literals: `1.x`, `'abc'[0]` and `null.x` are parse errors; `[1, 2][0]` and
`('abc')[0]` are not. There is no unary `+`; `-` and `not` are the only prefix operators. Number literals are ASCII
digits; `1.` and `.5` are parse errors; a literal too large for a double is a load error. A `.` directly after a
number literal (no whitespace between) is an error at the `.` (postfix does not apply to literals: `{{ 1. + 2 }}` and
`{{ [1.] }}` point at it), unless only whitespace follows it: then the number is unfinished and the end-of-input rule
of §10 applies (`{{ 1. }}`); `{{ 1 . }}` points at the `.`, as a `.` after any finished literal does (`{{ 'a'. }}`).
In strings, `\u{…}` takes 1–6 hex digits naming a code point in 0–10FFFF that is not a surrogate;
`\uXXXX` without braces and any other escape are load errors; raw line breaks inside strings are allowed.

## 4. Names and roots

Every name in an expression starts at a root that the host defines (§11). An unknown root is a load-time error.

A missing member of an existing root reads as `null`. Members are own data only: `global.m['constructor']` is
`null`. `.x` on a string, number, boolean or list gives `null` with `logic.type`; `.x` and `[i]` on `null` give
`null` silently. Indexing: `list[i]` with an integer (a number or numeric string whose value is an integer: `1`,
`'1'`, `'+1'`, `'1.0'`; negative counts from the end; out of range `null`), `map[k]` with a string; anything else
`null` with `logic.type`. Text that the host supplies (MORS Preset: text coming from `history`, `card`, `persona` and
option text) is a value like any other: it is output as is and never parsed (MORS Preset §11). Which roots each kind
of expression may read is the host's (§11).

**Reads.** A read is the evaluation of an access chain: a root name and the member (`.name`) and index (`[expr]`)
accesses that follow it directly. A parenthesised chain ends at its `)` (`(global.m).k` reads `global.m`). Loop
variables and `loop` are not roots, and a host function that looks data up itself makes no read (MORS Preset: the
option values of `choice_label` and `choice_text`). A branch, operand or argument that is not evaluated reads
nothing. Each read has a `path`, a `value` and a `pos`.

- `path` is the root name, then `.name` for each member and `[key]` for each index, with the evaluated key in its
  RFC 8785 form: a number as §8 writes it, a string as its JSON string (`opt.muses[0]`, `global.l[-1]`,
  `chat.m["a b"]`, `global.l["1"]`, `global.l[null]`). A bare root is its name (`char`).
- `value` is the value of the whole chain.
- `pos` is the first character of the root name.

A `pick` call that the pick store answers (§9) is a read too, with `pick` (its key) instead of `path`, the held
value, and `pos` at the start of the call. Reads are listed in the order they complete: a read inside a computed key
before the chain that uses it, and the reads of a call's arguments before the held pick it reads. Identical reads,
with the same `path` or `pick`, the same `pos` and the same value (JSON equality), are listed once, at the first,
with `count`, the number of times (absent when 1). A loop that reads one place gives one record per distinct value,
and two places that read the same chain give two records. A host that records reads (MORS Preset, in a MORS Trace 0.3
trace) records them this way.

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
too). Otherwise `x not in y` is `not (x in y)`: `null not in 'x'` is true.

**Logic**: `and` and `or` return `true` or `false` (`0 or 'f'` is `true`); use `default()` for a fallback value.

**Arithmetic** works on numbers and numeric strings; anything else yields `null` with `logic.type`. `%` is the
remainder of truncating division, as in ECMAScript (`-7 % 3` is `-1`). Division or remainder by zero, and any
non-finite result (overflow), yield `null` with `logic.type`. One cause gives one warning: an operand that is the
`null` of a construct that has just reported `logic.type` (arithmetic, a member or index access, a function call),
directly or in parentheses, gives `null` in arithmetic (`+`, `-`, `*`, `/`, `%`, prefix `-`) without a further
warning, so `'a' + 1 + 2`, `(1 / 0) * 2`, `-('a' + 1)` and `abs('a') + 1` warn once. Outside arithmetic such a
`null` is an ordinary `null`: passed to a function or ordered, it warns as any `null` would (`abs('a' + 1)` and
`('a' + 1) < 3` warn twice). Only arithmetic and parentheses carry such a `null`: a branch of `? :`, `default`, and
a member or index access on it (silent, §4) give an ordinary `null` (`(c ? 1 / 0 : 0) + 1`,
`default(abs('a'), null) + 1` and `user.name.first + 1` with a string `user` warn twice); used as an index, such a
`null` is a bad index (`l['a' + 1]` warns twice). A `null` that came without a warning, read from data or returned by `number`, warns in
arithmetic like any other (`number('x') + 1` warns at the `+`). `~` converts both sides to output text (§8) and
concatenates.

## 6. Functions

All functions are pure, except the random ones, which consume draws (§9).

| Function | Result |
|---|---|
| `len(x)` | length of a string (code points), list or map; `0` for `null`; a number or boolean: `null` + `logic.type` |
| `has(x)` | `x` is truthy (alias for readability) |
| `default(x, d)` | `x` if `x` is not `null` and not `""`, else `d` (lazy) |
| `lower(s)`, `upper(s)`, `trim(s)` | string case and whitespace (below) |
| `contains(s, t)`, `starts_with(s, t)`, `ends_with(s, t)` | string tests |
| `replace(s, a, b)` | replace every literal occurrence of `a` |
| `matches(s, pattern)` | regex test (§7) |
| `split(s, sep)`, `join(list, sep)` | `split(s, sep)` splits at every occurrence of `sep` and keeps empty parts (`split('', ',')` is `['']`); `split(s, '')` gives the code points of `s` (none for `''`); `join(list, sep)` joins the output text (§8) of each item |
| `number(x)` | number from a number or numeric string, else `null` (no diagnostic: `number` is how a template tests a value) |
| `text(x)` | output text of `x` (§8) |
| `round(n, digits = 0)`, `min(…)`, `max(…)`, `abs(n)` | `round` rounds half away from zero on the exact binary value (`round(2.5)` = 3, `round(2.675, 2)` = 2.67); negative `digits` allowed, and a result beyond the largest double (`round(1.7976931348623157e308, -308)`) is `null` with `logic.type`, as in arithmetic (§5); `min(a, b, …)` or `min(list)` (likewise `max`): with one argument that is a list, its items are the candidates; otherwise the arguments are (`min(5)` is 5). The candidates must be numbers or numeric strings, and the result is a number (`max('010', 9)` is `10`); an empty list gives `null`; `min()` is a load error |
| `push(list, x)`, `remove(list, x)`, `slice(list, start, end?)`, `keys(map)`, `get(map, key, d?)` | new values; nothing is mutated; `remove` drops every element equal to `x` (§5); `slice` adds the length to negative indices, then clamps (`slice([1,2,3], -5, 2)` = `[1, 2]`); its `end` is exclusive, and `null` means omitted; a range whose end comes before its start is empty; `keys` is sorted by UTF-16 code units (as RFC 8785); `get`'s `d` is evaluated like any argument (only `default` is lazy) and is returned only when the key is absent; a first argument of `get` that is not a map (a list included) gives `null` + `logic.type` |
| `random(a, b, …)` or `random(list)` | one element, uniform: with exactly one argument that is a list, one of its items; otherwise one of the arguments (`random('only')` and `random(null)` draw from one element) |
| `weighted(list, weights)` | one element, weights are non-negative numbers |
| `randint(lo, hi)` | integer in `[lo, hi]` |
| `roll(dice)` | total of dice notation `NdS`, `dS`, `NdS+M`, `NdS-M` (§9) |
| `pick(list, key)` | an element kept under `key` in a pick store the host provides (§9; MORS Preset: the pick map in chat state, stable for the whole chat); a host without one makes `pick` draw on every call |

Unknown functions and calls with the wrong number of arguments are load-time errors (`random()` is not: it is a
degenerate call, §9). An argument of the wrong type gives `null` with `logic.type` (so `trim(null)` warns).
`trim` removes whitespace as §2 defines it. `lower` and `upper` are the full Unicode default case conversions,
without locale, as ECMAScript `toLowerCase` and `toUpperCase` (`lower('İ')` is `i̇`; a final `Σ` becomes `ς`).
`replace(s, '', b)` returns `s`. A host may define host functions of its own (§11; MORS Preset: `choice_label`,
`choice_text`). Engines MUST NOT add unprefixed functions; experimental ones are named `x_<vendor>_<name>` and make
the document non-portable.

**Argument types.** A parameter that takes a number (`abs`, `round`'s `n`, the candidates of `min` and `max`,
weights) accepts a number or a numeric string (§5). One that takes an integer (`round`'s `digits`, `slice`'s indices,
`randint`'s bounds, a list index, §4) accepts a number or numeric string whose value is an integer (`1`, `'+1'`,
`1.0`, `'1.0'`). A parameter that takes a string (`lower`, `upper`, `trim`, `contains`, `starts_with`, `ends_with`,
`replace`, `matches`, `split`, `join`'s separator, the keys of `get` and `pick`, `roll`'s notation) accepts only a
string; one that takes a list or a map accepts only that. `has`, `default`, `number`, `text`, the element of `push`
and `remove`, and `random`'s arguments accept any value; `len` takes what its entry says.

## 7. Patterns

A pattern (the source of an ECMAScript regular expression, with its flags) is **portable** when it is valid under the
syntax rules of the `u` flag (no Annex B forms), uses no syntax newer than ES2018, uses no escape whose meaning
depends on `u` (only `\p`, `\P` and `\u{…}`) unless its own flags include `u`, and:

1. it is at most 1,000 UTF-16 code units long;
2. no group that contains an unbounded quantifier (`*`, `+`, `{n,}`) is itself repeated by a quantifier whose
   maximum is greater than 1 (`*`, `+`, `{n,}`, and `{n}` or `{m,n}` with `n > 1`): no nested repetition;
3. it has at most two **broad wildcards**, and no two of them are adjacent. A broad wildcard is an unbounded
   quantifier on `.`, `\s`, `\S`, `\w`, `\W`, `\d`, `\D`, `[^]`, or a set made of a class escape and its complement
   (`[\s\S]`, `[\w\W]`, `[\d\D]`, either order, and `[\p{X}\P{X}]` under `u`, with `X` written the same in
   both escapes: `[\p{L}\P{Letter}]` is not one), or on a group (capturing,
   non-capturing or named) whose only content is one of these with no quantifier of its own, or such a group. Plain
   groups are transparent, so `(.)*`, `(?:[\s\S])+` and `((.))*` are broad wildcards, while a group with quantified
   content, such as `(.{2})*` or `(.?)*`, is not, and neither is an alternation such as `(.|\s)*`. `\s`, `\w` and `\d`
   count on purpose: the strictest validator a major engine ships counts them too. Narrow classes such as `[^<>]*` or
   `[ \t]*` don't count. Two broad wildcards are adjacent when only group delimiters (empty groups included) and
   quantifiers stand between them (`(.*)(.*)` and `(.*)()(.*)` fail); `|` and zero-width assertions separate them;
4. every number in a braced quantifier is at most 1,000,000.

The profile is a **lint, not a performance bound**: some portable patterns still backtrack badly. Other modules use
this definition by reference (MORS Preset §10.4 for transforms and captures, MORS Lore §6.2 for regex triggers).

**`matches(s, pattern)`** is a regex test with flag `u`. `pattern` must be portable (checked as a pattern whose flags
are `u`), use no lookaround and no backreferences, have no number above 1,000 in a braced quantifier, and, along any
chain of nested braced quantifiers (one inside the operand of another; groups, concatenation and alternation pass
the chain through, and the quantifiers `*`, `+` and `?` between two braced quantifiers neither count nor break it), a
product of counts of at most 1,000 (the count of `{n}` and `{n,}` is `n`, of `{m,n}` it is `n`; a count of 0 counts
as 1), so an automaton-based matcher runs it in linear time. `(?:a{10}){100}` is allowed; `(?:a{100}){11}` and
`(?:(?:a{100})?){11}` are not. A literal pattern, a string literal written directly as the second argument, is
checked at load (invalid or not allowed: one `logic.parse` at the pattern literal, however many rules it breaks); any
other pattern, a parenthesised literal included, is computed and checked at run time (invalid or not allowed:
`false` + `logic.type`).

An engine whose matcher backtracks MUST run each `matches()` call under a time budget. It SHOULD allow at least 50 ms
per call. A call that runs over the budget gives `false` + `logic.type`, even if it would complete later. A timeout
makes results machine-dependent, so conformance tests never rely on one. An engine whose matcher runs in linear time
(the `matches()` rules above allow one) needs no budget. An engine MUST NOT refuse a pattern these rules allow
because of its own matcher's resource limits.

Property names and values in `\p{…}` and `\P{…}` are those ECMAScript defines for the `u` flag, case-sensitive. A
name alone must be a General_Category value or a binary property (`\p{L}`, `\p{Letter}`, `\p{Alphabetic}`); a script
needs `Script=` or `sc=` (or `Script_Extensions=` or `scx=`), so `\p{Script=Greek}` and `\p{sc=Grek}` are valid,
while `\p{Greek}`, `\p{Script=greek}` and `\p{letter}` are not. Names are those of the current ECMAScript edition
for the `u` flag (since ES2018 that adds `Extended_Pictographic`; properties of strings such as `RGI_Emoji` need the
`v` flag and are not allowed), so ES2018 bounds syntax only. Values are those of the engine's Unicode data, and this
document sets no minimum Unicode version; conformance tests use only properties and characters whose values have not
changed since ES2018.

## 8. Output

`{{ expr }}` outputs: strings as they are; numbers as ECMAScript `Number::toString` (which agrees with RFC 8785:
`3`, `0.5`, `1e+21`, `1e-7`, `-0` as `0`); `true` / `false`; `null` as nothing; lists as their items' output joined by
`", "`; maps as JSON in RFC 8785 canonical form (strings escaped as ECMAScript `JSON.stringify` does: `\u0001`, but
U+007F and U+2028 as they are). **Output is never parsed again**: a value that contains `{{ … }}` is output
literally.

## 9. Randomness

The host supplies a 64-bit **seed** for each evaluation scope it defines (§11; MORS Preset: one generation). Random
functions consume **draws** numbered 0, 1, 2… in evaluation order within that scope; branches that are not evaluated
consume nothing, and neither does anything else the host does not evaluate (MORS Preset: blocks that do not run).
Evaluation order is left to right: operands, list items, arguments, and an index after the value it indexes, each
completely before the next; a branch or operand that is not evaluated draws nothing.

Draw `k` is `u = (x_k >> 11) / 2^53`, a number in `[0, 1)`, where `x_k` is the k-th output (0-based) of SplitMix64
(Steele, Lea, Flood 2014) seeded with `seed`: state `seed + (k + 1) * 0x9E3779B97F4A7C15` (wrapping, 64-bit) passed
through the SplitMix64 mixing function `mix64`: `z ← (z ⊕ (z >> 30)) × 0xBF58476D1CE4E5B9`;
`z ← (z ⊕ (z >> 27)) × 0x94D049BB133111EB`; the result is `z ⊕ (z >> 31)`, all modulo 2^64 (`>>` is a logical
shift). `random` picks index `floor(u * n)`; `randint(lo, hi)` returns `lo + floor(u * (hi - lo + 1))`; `weighted`
returns the first element whose cumulative weight exceeds `u * total`, where the total is the sum of the weights in
order (if, through rounding, no cumulative weight exceeds it, the last element with a positive weight is returned);
`roll` consumes one draw per die, a die being `1 + floor(u * S)`. Dice notation is
`^([0-9]+)?d([0-9]+)([+-][0-9]+)?$` (no spaces, a lowercase `d`) with `1 ≤ N ≤ 100` (an empty `N` is 1),
`1 ≤ S ≤ 1000` and `0 ≤ M ≤ 1000`.

**Degenerate calls** return `null` with `logic.type` and consume no draw: `random()`, `random([])`, `pick([], k)`,
`weighted` with empty or mismatched lists, a negative weight, a zero total or a total that is not finite, `randint`
with non-integers, `lo > hi` or a `hi - lo + 1` that is not finite, `roll` with bad notation.

Seeds are carried as decimal strings (up to 2^64−1) or `0x` strings with up to 16 hex digits wherever JSON is used,
because JSON numbers lose precision above 2^53.

`pick(list, key)` reads the value that the host's **pick store** holds for `key` (§11; MORS Preset: the pick map,
its §7.7). If it holds a value equal (§5) to an element of `list`, that held value is returned as it is held, without
a draw, and the call stores nothing; a key that holds `null` holds a value, and is not absent. Otherwise one draw
chooses an element, which the host stores under `key`. Keys are strings.
Where the host provides no pick store, nothing is stored: `pick` draws on every call.

## 10. Errors, diagnostics and limits

**Load-time errors** make the item that holds them invalid (an item is what the host checks and skips as one unit,
§11; MORS Preset: a block, option, capture or transform): parse errors (text that the grammar of §3, or the tag
syntax and nesting of §2, rejects); unknown roots or functions; wrong arity; writes to read-only roots; reads of a
root the expression may not read, and calls to random functions where the host does not allow them (§11); and the
load errors the host adds for its own roots and functions (§11). Validators MUST reject a document that holds a load
error; they report every error they find (conformance compares each error's code, the position it points at, and
the normative `data` members, below). A load error points at the first character of the token that cannot be
accepted; when there is none, the end-of-input rule (below) applies. An invalid escape points at its backslash, an
invalid target at its first character (§2), and a load error that no single token causes (an unknown root or
function, wrong arity, a read or call the item may not make) at the name. Each tag is checked on its own: a control
tag where none is allowed, an empty tag and an unterminated `{{` are one error each, at the tag's `{{` (an
unterminated `{{` is not an end-of-input error). Within one expression, each unknown root or function, wrong arity,
and read or call the item may not make is an error, up to the first syntax error, which is an error too, and each
violation is an error of its own (`roll()` in a condition is two errors at `roll`: a call the item may not make, and
a wrong arity); the rest of that expression is not checked (`{{ y = z }}` gives two errors, at `y` and at `=`). A
name is checked where it stands, and a call's arity at its closing `)`: `{{ foo(1 +) }}` gives two errors, at `foo`
and at `)`, and `abs(1, 2, 3 +)` gives one, at `)`. Checking resumes at the next tag.

**Recovery.** A closing tag that has an argument, or that does not match the innermost open block, is one error at
its `{{` and closes nothing; a block that is never closed is one error at its opening `{{`. A `#set` whose target is
followed by a token other than `=` is a block `#set`, with one error at that token (`{{#set turn.x == 1}}` points at
`==`). A `#each` header that does not begin with a word of the form of a name (§3; a reserved word included)
followed by `in` is one error, just after `#each` (`{{#each x of [1]}}` and `{{#each 1 in [1]}}` point at the space
before `x` or `1`); the block is kept, and the first word (the longest run of ASCII letters, digits and `_` at the
start of the header; there is none when the header starts with any other character), if it is a valid loop name, is
bound inside it, so `{{#each x of [1]}}{{ x }}{{/each}}` gives that one error. A loop name that is a root, a reserved word or `loop` is
an error at the name; a list expression missing after `in` follows the end-of-input rule.

**Runtime problems** (type mismatches, division by zero, degenerate random calls) produce `null` or `false` as
defined above and a `logic.type` warning with the item id (§11) and source position. They never abort the host's
evaluation (MORS Preset: assembly). Each evaluation that has a problem warns: a loop that repeats it warns each time.
A run-time diagnostic raised by a function call points at the start of the call; one raised by an operator points at
the operator (at its first character: the `not` of `not in`); one raised by a member or index access at its `.` or
`[`; one raised by `#each` at the tag's `{{`; one raised by a write (a non-map in the way, a declared-type warning)
at the first character of the target.

**Limits** per evaluation scope (§11; MORS Preset: per assembly), each with the name `logic.limit` reports in
`data.limit`: 10,000 loop iterations in total (`loops`), 10,000 random draws (`draws`), nesting depth 64 (`depth`,
below), 1 MiB (1,048,576 UTF-8 bytes) of output per template (MORS Preset: per block) (`output`) and for any value a
template builds or stores in a variable (a variable is bounded after each write to it, as a whole, also for a write
into a key path), measured as the UTF-8 length of its output form (§8) (`size`), and a **work bound** of 64 Mi units
(`work`): every function call counts the size of its evaluated arguments (a string its length in UTF-16 code units;
a number, a boolean or `null` 1; a list or map the total of its keys and values; an argument that is not evaluated,
such as an unused second argument of `default`, nothing) and every `~` the length, in UTF-16 code units, of the
string it builds. Results near the work bound may differ between engines; conformance tests stay far from it. The
text of a block `#set` is bounded before it is trimmed. When several limits are exceeded, the one reached first in
evaluation order is reported; a value that exceeds `depth` and `size` at once reports `depth`.

Nesting depth is counted separately for block tags and for expression nesting. In an expression, each of these is one
level deeper than the expression that holds it: a parenthesised expression, a list, an index `[…]`, the arguments of
a call, a branch of `? :`, and the operand of a prefix `-` or `not`. Binary operators open no level, so
`1 + 1 + … + 1` is flat however long. Depth is counted during evaluation: a level counts when evaluation enters it,
so nesting in a branch that is not taken never exceeds the limit (its syntax is still checked at load). A list or
map that a template builds nested more than 64 levels deep exceeds `depth` too (`[]` is one level, `[[]]` two), also
when it grows one level at a time (`{{#set turn.l = [turn.l]}}` in a loop). `size` and `depth` bound the same values:
every list literal, every `~`, every function result, the text of a block `#set`, and a variable after each write to
it, as a whole, also for a write into a key path; a value the template only reads from the host and outputs builds
nothing.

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
first character of the token that cannot be accepted, or where this section and §§2–3 say otherwise.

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
`mors.logic.cases` 0.1 ([`tests/FORMAT.md`](../../../tests/FORMAT.md)). The table runs against the fixture that
FORMAT describes for it: the roots of the reference host, MORS Preset 0.1, with its host functions and pick store, and
six kinds of template or expression, each with the roots it may read and the tags and functions it may hold. A row's
`check` names one of those kinds. FORMAT also gives the table's own comparison rules. The fixture is complete: no
other part of MORS Preset is needed to run the table; read records are those of §4.

## Changelog

- **2026-12-25, first draft.** Extracted from MORS Preset 0.1 revision 9 §7, with the definition of a portable
  pattern from its §10.4 and the `logic.*` diagnostics and position rules from its §14, without change of meaning.
  Where the Preset text named its own roots, blocks or assembly, this text names what a host defines (§11) and gives
  the Preset case in parentheses. Later changes are listed in [`CHANGELOG.md`](../../../CHANGELOG.md).
- **2026-12-25, revision 1.** Answers the notes of an independent implementation written from this text, MORS Preset
  §7 and the table alone, which passed every row and listed the choices the text left open. Where that
  implementation's reading was sound and the text silent, the text now states it: standalone lines and `~` (§2), a
  reused loop name (§2), targets without whitespace and with reserved words (§2), tokens and tag heads (§3), `not in`
  (§5), argument types, `min` and `max`, `split` and `join`, `remove`, `slice` and `get` (§6), evaluation order and
  held picks (§9), recovery, collected errors, repeated warnings and diagnostic positions, depth counted at run time,
  block `#set` bounded before trimming, the first limit reached, and work units (§10), empty groups and literal
  patterns (§7). It fixes text that contradicted the table or itself: the closing `/raw` tag (§2), `random()` (§6,
  §9), an escape error at its backslash (§10), `trim`, `lower` and `upper` (§6) and JSON string escaping (§8).
  Decisions: a target `<name>` has at most 64 characters, and an invalid target is one error at its first character
  (§2); a `.` after a number literal is an error at the `.`, except a final `1.` (§3); a malformed `#each` header is
  one error just after `#each`, and its block keeps its first word bound (§10); one cause gives one warning in
  arithmetic (§5); an integer is a number or numeric string with an integer value, everywhere (§4, §6); a non-finite
  `weighted` total or `randint` width is a degenerate call (§9); a built list or map deeper than 64 levels exceeds
  `depth`, and a variable is bounded by `size` after each write (§10); property escapes use the engine's Unicode
  data, and an engine may not refuse an allowed pattern for its own resource limits (§7). The time budget for
  `matches()` is stated here instead of by reference to MORS Preset (§7), and the table's fixture and comparison rules
  move into `tests/FORMAT.md` (§12). No existing row changes; the table gains rows for these rules.
- **2026-12-25, revision 2.** Answers a second round of notes, from two independent implementations written from this
  text, MORS Preset §7 and the table alone, which passed every row and reported where they still differed. Where the
  text was silent and their reading sound, it is stated: a value once made does not change, so a read taken earlier
  keeps what it held (§2); only arithmetic and parentheses carry the `null` of a warning (§5); a `round` beyond the
  largest double is `null` with `logic.type` (§6); a complement set is broad only with the same spelling in both
  escapes (§7); the first word of a malformed `#each` header (§10); every `~` charged with its length in UTF-16
  code units, and `depth` before `size` (§10); the first choice whose value equals, and each selected choice
  joined once (MORS Preset §7.5, FORMAT, declarations). Reads are defined here (§4): the access chain, its `path`
  with keys in RFC 8785 form, `value`, `pos`, held picks, order, identity and `count`; a parenthesised chain ends
  at its `)`. Decisions: the `#set` target runs to the first whitespace or `=`, and an invalid target is one error at
  its first character (§2); an item with load errors still reports the load-time lints of its tags (§10); `depth`
  and `size` bound the same values (§10); property names are those of the current ECMAScript edition for the `u`
  flag, and ES2018 bounds syntax only (§7). Text fixes: the property-escape example, now `\p{Script=Greek}` and
  `\p{sc=Grek}` (§7); a `.` directly after a number literal (§3); each violation in one expression an error of its
  own, and arity checked at the closing `)` (§10). L-Q1 no longer asks about property names added after ES2018,
  and §12 names no document but FORMAT and this text. No existing row changes; the table gains 54 rows.

- **2027-01-02, revision 3 (editorial).** §1 no longer says Logic is the only logic in a MORS document: it is the
  language for templates and conditions in fields that embed Logic, and the Agents 0.2 Memory profile defines MORS
  Memory Expressions for record functions ([decision 0013](../../../decisions/0013-memory-expression-values.md)).
  No rule in §§2–12 changes, so a binding to revision 2 of those sections, such as the one 0013 proposes, still
  reads the same text. No conformance row changes.

## Open questions

- **L-Q1. Portable regex limits** (was MORS Preset open question Q5). Calibrated on one 685-pattern pack (MORS
  Preset §10.4). Needs the engine's own validator source and more packs, and a decision on the 20% of patterns in
  typical unported packs that fail, mostly nested repetition (keep them as `native`, or relax). The profile is a
  lint; known slow portable shapes (`(a|aa)*c`, `[^<]*[^<]*!`) are left to the time budget.
