---
title: "Conditions and values: MORS Logic in brief"
description: The small template language inside MORS presets. What it can do, what it deliberately can't, how it maps from SillyTavern macros, and the few rules that surprise people.
---

A preset is more than fixed text. It shows one block for one reader and another block for the next. It inserts the
reader's choices, counts visits and rolls dice. In MORS all of that is written in **MORS Logic**, the language inside
`{{ … }}`. If you have written SillyTavern macros, most of it will look familiar.

If you are looking at `["filter", …]` inside an agent's `memory.functions`,
follow [MORS Memory Expressions](memory-expressions.md). That field uses its own JSON grammar.

## A first look

A block's text is a template:

```
{{#if opt.tone == 'grim'}}
The lanterns gutter. {{ char }} keeps one hand on the knife.
{{#elif opt.tone == 'cozy'}}
The kettle is on, and {{ char }} has saved you the good chair.
{{/if}}
Today the weather is {{ pick(['rain', 'fog', 'clear skies'], 'weather') }}.
{{#set chat.visits = chat.visits + 1}}
```

- `opt.tone` is the answer to one of the preset's [options](/guides/preset-options/).
- `char` is the character's name.
- `pick(…, 'weather')` chooses once and keeps that choice for the whole chat.
- `{{#set chat.visits = …}}` counts a visit in the [chat state](/guides/chat-state/). The change counts once the
  reply is accepted.

A block can also have a condition of its own, outside its text:

```json
{ "id": "regular", "when": "chat.visits > 3", "content": "{{ user }} is a regular here by now." }
```

## What it can do

- **Insert values:** `{{ opt.length }}`, `{{ card.scenario }}`, `{{ chat.mood }}`, `{{ upper(char) }}`.
- **Choose text:** `{{#if}}`, `{{#elif}}` and `{{#else}}`, with `and`, `or`, `not`, comparisons, and `in` for lists
  and text (`'cook' in opt.muses`).
- **Repeat text:** `{{#each item in chat.inventory}}{{ item }}{{#if not loop.last}}, {{/if}}{{/each}}`.
- **Remember things:** `{{#set turn.x = …}}` lasts one turn, and `{{#set chat.x = …}}` lasts the whole chat. A chat
  value has to be declared in the preset first, with its starting value.
- **Work with text, lists and numbers:** `lower`, `trim`, `replace`, `split`, `join`, `contains`, `len`, `round`,
  `min`, `max`, `slice`, `keys`, `get`, `default`, and `matches` for a regex test.
- **Roll the dice:** `random('a', 'b', 'c')`, `weighted([…], [3, 1])`, `randint(1, 6)`, `roll('2d6+1')`, and
  `pick([…], 'key')` for a choice that stays for the whole chat.

The full list is in the [specification](/spec/logic/0.1/).

## What it can't do, on purpose

MORS Logic gives template authors a fixed set of operations. The engine enforces these limits.

- **Every template finishes.** There are no `while` loops, no recursion and no functions you define yourself. Loops
  only walk a list, and there is a hard limit on how much work one turn may do.
- **A template can't reach anything outside the preset.** It has no network, no files and no clock of its own, and it
  can't call the app. It sees the values the app gives it, and nothing else.
- **No JavaScript, EJS or STscript runs.** If a file contains `<% … %>` or similar code, MORS treats it as plain text.
  Converters translate the part of foreign logic that MORS can express and list what they had to leave out.

This is what makes a shared preset safe to open. It is also what lets a checker read a preset without running it:
every value the preset reads and every value it writes can be found in the file.

## The same seed gives the same result

Dice in MORS are not truly random. Each generation has a **seed**, a number the app chooses and writes into the
[trace](/guides/traces/), and every `random`, `roll` or `pick` draws from it in order. With the same files, the same
chat, the same choices and the same seed, the prompt comes out word for word the same in every app that follows MORS.
That is how a trace can be replayed, and how "my dice roll was different in another app" becomes something you can
test.

`pick` goes one step further. Its first choice is stored in the chat, so the barkeep's name stays the same in every
later turn. Regenerating the reply that first made the choice may choose again.

## Mistakes don't break the chat

- **A typo in a template**, such as an unclosed `{{#if}}` or an unknown function, is found when the preset loads.
  The block with the error is skipped, so its raw text never reaches the model, and the
  [checker](/check/) shows the line and column.
- **A wrong value while the prompt is built**, such as text where a number was expected, gives an empty value and a
  warning. The prompt is still built.
- **Too much work**, such as a loop over a huge list, stops at a limit. That block is left out, and the app says so.

## Four things that surprise people

- **`"0"` and `"false"` count as false.** Values captured from the model's replies are text, so the text `"false"`
  has to mean false. Empty text, `0`, `null`, an empty list and an empty map are false too; everything else is true.
- **Numbers written as text compare as numbers.** `'01' == 1` is true, and so is `'1' == '1.0'`.
- **`and` and `or` give `true` or `false`, not a value.** For a fallback value, write `default(chat.name, 'stranger')`.
- **Lines that hold only control tags disappear.** A line with nothing but `{{#if …}}`, `{{/if}}`, `{{#each …}}`,
  `{{#set …}}` or a comment leaves no empty line behind, so you rarely need `{{trim}}`. Put `~` against the braces
  (`{{~ … ~}}`) to remove the whitespace on that side.

## From SillyTavern macros

| SillyTavern | MORS Logic |
|---|---|
| `{{char}}`, `{{user}}` | `{{ char }}`, `{{ user }}` (the old spelling works too) |
| `{{getvar::mood}}` | `{{ chat.mood }}`, or `{{ turn.mood }}` when the preset always sets it earlier in the same prompt |
| `{{setvar::mood::calm}}` | `{{#set chat.mood = 'calm'}}` |
| `{{incvar::visits}}`, `{{addvar::visits::1}}` | `{{#set chat.visits = chat.visits + 1}}` |
| `{{getglobalvar::x}}` | `{{ global.x }}` (read only) |
| `{{description}}`, `{{personality}}`, `{{scenario}}`, `{{persona}}` | `{{ card.description }}`, `{{ card.personality }}`, `{{ card.scenario }}`, `{{ persona.description }}` |
| `{{charPrompt}}`, `{{charInstruction}}` | `{{ card.system_prompt }}`, `{{ card.post_history }}` (the card's own prompts) |
| `{{random::a::b::c}}` | `{{ random('a', 'b', 'c') }}` |
| `{{pick::a::b::c}}` | `{{ pick(['a', 'b', 'c'], 'some-key') }}` (the key names the choice) |
| `{{roll:1d20}}` | `{{ roll('1d20') }}` |
| `{{if …}}…{{/if}}` | `{{#if …}}…{{/if}}` |
| `{{trim}}` | usually nothing (lines of control tags disappear), or `~` |

The [converter](/check/) does this for you when you open a SillyTavern preset, and it lists anything it could not
translate.

## Where MORS Logic is used

Presets use Logic in block texts and conditions, option conditions, and the conditions and replacement
text of regex rules. Each location can read specific values. For example, a regex rule cannot read the
character card. The [Preset specification](/spec/preset/0.1/) lists the allowed inputs.

The Lore and Agents drafts also designate fields for Logic. In an Agents 0.2 file the prompt template
can use Logic while `memory.functions` uses [MORS ME](memory-expressions.md). In Logic,
`null or 'P1'` returns `true`. In ME 0.2, `["or",null,"P1"]` returns the string `"P1"`.
The [draft migration plan](../reference/memory-migration.md) shows how to preserve that ID
when a future Agents format adopts Logic's Boolean rules.

## Further reading

- [MORS Logic 0.1](/spec/logic/0.1/), the specification, for app developers.
- [Declare your choices](/guides/preset-options/), on the options that `opt.*` reads.
- [Presets that remember](/guides/chat-state/), on `chat.*` values, captures and picks.
- [Why did that happen?](/guides/traces/), on traces and replaying a turn.
