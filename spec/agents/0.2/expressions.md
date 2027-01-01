# Memory expressions

These rules implement [Memory](memory.md) functions in an [Agents 0.2](spec.md)
document. All operations are deterministic and confined to JSON data.
Implementations in any language MUST preserve the following observable
results. ECMAScript names specify value, string and slice semantics only.
Never pass input to an interpreter for a general-purpose language.

## Evaluation

Each function has `params` and `body`. The entry frame has positional
bindings and `$data` for the document constants. A string starting with
`$` reads a variable followed by zero or more dot-separated own fields.
An absent value is distinct from null and false. Other primitives are literal.
An object evaluates each value and omits absent fields. An array denotes a
call, with a literal operator name followed by arguments. Use `["list"]`
for an empty array. `["@name",arg,…]` invokes a named function in a fresh
frame. Data, returned values and model text are never interpreted again.

```json
{"params":["ctx"],"body":{"text":["if",["size","$ctx.rows"],"A promise remains.",""]}}
```

Names match `[A-Za-z_][A-Za-z0-9_]{0,63}`. Never read or construct
`__proto__`, `constructor` or `prototype`. Validate every branch before use,
including unused helpers. Reject unknown operators, wrong arity, unresolved
functions and direct or indirect cycles. Do not expose host objects, time,
randomness, dynamic calls, I/O or property inheritance.

Use left-to-right evaluation and ECMAScript truth (empty arrays and objects
are truthy). Strings use Unicode default case conversion. String length
uses UTF-16 units unless code points are specified. Arithmetic uses finite
IEEE 754 binary64 with ECMAScript numeric conversion. Reject non-finite
arithmetic, object operands for numeric operations or ordering, and unsafe
integer indices to slice, cut and at. Scalar-to-text converts numbers and
booleans using their standard strings, null, absent and containers to empty
text. String-only operators treat other types as empty text, array-only
operators treat other types as empty arrays. Object functions enumerate
own JSON fields in ECMAScript order. Use compact JSON encoding, omitting
absent object fields and substituting null for absent array elements.

## Control and iteration

| Form | Semantics |
| --- | --- |
| `if(test,yes,no)` | Evaluate only the chosen branch. |
| `let(name,value,…,body)` | One or more sequential local bindings, then evaluate body in the extended frame. |
| `and(…)`, `or(…)`, `coalesce(…)` | One or more operands. Return the first falsy, truthy or non-null and present operand respectively, otherwise the last operand. Stop at the first match. |
| `require(test,errorKey)` | Return true or reject using a static error key and a safe default if unmapped. |
| `try(body,fallback)` | Evaluate fallback only for a require rejection. Never catch a resource or interpreter failure. |
| `present(ref)` | Select the newest message with matching ID. Require a visible source, matching pick and a nonempty normalized quote contained in its normalized text. Normalize both with `quotes`. |
| `map`, `filter`, `some`, `find`, `last`, `index`, `sortDesc` | Take a list, a literal item name and a body. Bind the item and zero-based `$index`. Produce mapped items, matching items, any match, first match, last match, first matching position or stable descending numeric score order. No match yields absent for find and last, −1 for index. |
| `reduce(list,initial,accName,itemName,body)` | Left fold with literal accumulator and item names plus `$index`. |

## Other operators

Notation `…` allows variable arity. Brackets in signatures mark optional
arguments. The spelling in JSON is the name alone, for example `["+",1,2]`.

| Group | Operations |
| --- | --- |
| Types | `string(x)`, `array(x)`, `object(x)` (non-null, non-array), `integer(x)` (safe), `not(x)` and `bool(x)`. |
| Comparison | `=` and `!=` take two operands with strict equality and inequality. Containers compare by identity. `<`, `>`, `<=` and `>=` use ordinary scalar ordering. |
| Numbers | `+(…)` sums from zero. `-(a,b)` subtracts, `*(a,b)` multiplies. `min(…)`, `max(…)`, `ceil(x)` and `floor(x)` have their mathematical meanings. `format(x)` uses en-US decimal grouping with up to three fraction digits. |
| Arrays | `list(…)` collects arguments. `concat(…)` flattens arrays one level. `range(n)` produces integers starting at zero, with count truncated and clamped to 0–1024. `at(a,i)` supports negative indices from the end. `slice(a,i[,j])` has an exclusive end and supports negative indices. |
| Sets | `unique(a)` keeps the first occurrence of each string. `overlap(a,b)` counts distinct common elements. `contains(a,b)` tests a substring for strings or membership for an array. |
| Construction | `get(o,k)` reads an own string key and `has(o,k)` tests presence. `keys(o)` and `values(o)` enumerate object fields. `pair(k,v)` creates one field with safe key up to 256 units. `merge(…)` combines objects, last present value wins. `omit(o,…keys)` removes named keys. |
| Encoding | `json(x)` returns compact JSON or an empty string for absence. `parse(s)` trims input, removes an optional opening triple-backtick fence with optional json tag and a trailing fence, then parses JSON or returns null. |
| Text | `cat(…)` concatenates scalar strings. `join(a,s)` joins scalar strings. `split(s,separator)` uses literal separators. `size(x)` returns array or string length, otherwise zero. `chars(s)` and `cut(s,i[,j])` count and slice Unicode code points. |
| Normalization | `trim(s)` removes outer whitespace. `line(s)` trims and replaces CR/LF runs by one space. `fold(s)` trims, lowercases and collapses whitespace runs to one space. `quotes(s)` folds and converts curly single and double quotes to the corresponding ASCII quotes. `upper(s)` uppercases. |
| Extraction | `names(x)` keeps string members of an array, otherwise splits on commas, semicolons, vertical bars and LF, trims parts and drops empty ones. `words(s)` extracts runs of Unicode letters or ASCII digits. `terms(s)` follows the algorithm below. |
| Identifiers and clocks | `sequence(s,prefix)` parses a matching prefix followed by 1–9 ASCII decimal digits with no leading zero, otherwise returns zero. `minutes(s)` finds the first 24-hour H:MM or HH:MM after start, T or whitespace with no following digit, returning minutes since midnight or null. No wall clock is consulted. |

### Terms

For `terms`, normalize to NFC, fold, normalize to NFC again, replace ё with
е and replace tag-like substrings matching `</?[a-z][^<>]{0,2048}>` with
spaces. Extract runs of Unicode letters, marks or numbers, join with a
space, normalize to NFC and fold. Extract runs of letters or numbers.
Deduplicate in first occurrence order, excluding tokens shorter than three
UTF-16 units and the following words.

```text
the and you her his him she our for but not was had has are did how all now just can out who why
this that them they their then what when with from would have here there your into about only said could were been will already
этот этом меня тебе себя было была одна если когда чтобы тебя сказал сказала его она или про для как что это мне так кто ещё уже при где они все
any now more again back down does some take look looks asked says way going one like still after before
был под над без как чем так ней него ним них ему нам наш ваш вот еще только даже снова давай будет быть спросил спросила ответил ответила теперь после перед потом тут этой эти очень раз
```

For an all-Russian lower-case word of at least four letters (а–я), remove
the longest matching suffix below that leaves at least three letters.
Keep order and do not deduplicate again.

```text
иями ами ями ому ему ого его ыми ими ах ях ов ев ам ям ом ем ой ою ую ая ия ый ые ее ий ое а я у ю ы и е о ь
```

## Resource bounds

Allow at most 256 functions, 32 parameters per function, 128 arguments per
expression and syntax depth 32. Bound evaluation on all paths. The reference
limits are expression depth 128, call entry depth 80, 1200000 work units,
4000000 estimated units per intermediate object and 48000000 cumulatively
per entry. Charge at least one per expression, one per element visited,
100 extra for a source check and one per started 512 units of primitive
arguments. Count repeated references for output expansion. A host may
announce lower limits. Stop safely before exhausting resources. Never
commit a partial edit or retry a more permissive interpreter.
