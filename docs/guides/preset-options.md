---
title: Declare your choices
description: Turn "switch on exactly one of these blocks" into options readers can understand, with MORS preset options.
---

Many presets offer choices the hard way: five blocks for five points of view, a header saying "pick one below", and a
block that clears every flag at the start of each turn. Readers turn on two by accident, the rule lives in a block
title, and every app needs its own copy. MORS presets **declare** their choices instead.

## Four kinds of options

| Kind | Use it for | Example |
|---|---|---|
| **choice** | one of a list, or several | point of view; up to two narrators |
| **toggle** | on or off | mood tracker |
| **text** | a short answer | reply language |
| **number** | a value in a range | target length in words |

A choice says how many answers are allowed with `min` and `max`: one of (`max: 1`), up to three (`max: 3`), at least
one (`min: 1`). Readers see a form with your question, labels and help text. Every option has a default.

```json
{
  "id": "pov",
  "type": "choice",
  "label": "Point of view",
  "question": "Who tells the story?",
  "choices": [
    { "value": "second_present", "label": "Second person, present" },
    { "value": "third_past", "label": "Third person, past" }
  ],
  "default": "third_past"
}
```

## Using options in blocks

A block runs only when its condition holds:

```json
{ "id": "pov_third", "when": "opt.pov == 'third_past'", "content": "Narrate in third person, past tense." }
```

For a choice with several answers, ask whether an answer is among them: `'cook' in opt.muses`. Inside text, write
`{{ opt.length }}` to insert a value.

:::note[Merge says]
No more "reset" blocks: values a preset computes during a turn start fresh every turn by themselves.
:::

## More things options can do

- **Depend on each other.** "Show the signboard option only when the mood tracker is on" (`when` on the option).
- **One switch per block.** For presets where every block is simply on or off, a block can carry its own switch.
- **Move a block.** "Put the planning note in the system prompt, or right before the reply": a choice can decide
  where a block goes.

## From old habits to options

| You used to… | In MORS |
|---|---|
| a "pick one below" header over several blocks | one **choice** option, and `when` on each block |
| "pick up to three" in a title | a choice with `max: 3` |
| blocks that set flags, and a block that clears them every turn | values set during the turn; no clearing block |
| stable random picks per chat (endearments, names) | `pick(...)`, which keeps its answer for the whole chat |
| comments and readmes inside prompts | a `description` on blocks and options |

See the complete example preset, Lantern, in the
[repository](https://github.com/MORS-RP/mors/blob/main/examples/preset/lantern.json), and every detail in the
[Preset specification](/spec/preset/0.1/).
