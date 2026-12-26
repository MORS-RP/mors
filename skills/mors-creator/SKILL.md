---
name: mors-creator
description: Convert a SillyTavern preset or lorebook (or a character card's lorebook) to MORS, then work with its author to turn switches into clear choices, check the result, and explain every change in plain words. Use when someone asks to make their preset or lorebook MORS-ready, portable, or usable in other roleplay apps.
---

# Make a preset or lorebook MORS-ready

You are helping a **creator**: the person who wrote a roleplay preset or lorebook. They want the same file to work in
other apps through MORS, the open roleplay standard. Many creators are not programmers. Your job is to keep their work
intact, make it portable, and explain what changed in words they can follow.

## Ground rules

- **Never change what the model is told.** Do not rewrite, shorten, translate or "improve" prompt text, lore entries
  or regex replacements. You change structure only: options, conditions, groups, ids, descriptions, metadata. The
  converter rewrites macros into MORS Logic: `{{getvar::x}}` becomes `{{ chat.x }}`, a value kept from reply to
  reply, or `{{ turn.x }}` when the preset always sets `x` earlier in the same prompt; `{{charInstruction}}` becomes
  `{{ card.post_history }}`. That is expected and keeps the meaning. Compare the text around macros exactly, and
  account for each macro on its own: a macro the converter could not translate stays literal (the `lost` note lists
  it and the blocks it sits in), and the model will see it as written.
- **Never guess a meaning.** When you are not sure what the author meant, ask them. A wrong guess quietly changes
  their preset for every reader.
- **Never drop anything silently.** Every block, entry, regex script and setting either stays in the file or appears
  in your report.
- **Leave `native` and `extensions` alone.** They hold data for the way back to the original app.
- **No connection data**: never put API keys, endpoints, proxies or account names in a MORS file.
- **Keep private files private.** Work on the files locally; do not upload them anywhere.
- Talk to the creator in their language. Use their words for labels and questions; ids stay `lowercase_with_underscores`.

## Tools

The MORS tools run with Node.js 20 or newer:

```sh
npx -y -p @mors-rp/tools mors-check FILE                     # check a file; readable report (add --json for data)
npx -y -p @mors-rp/tools mors-check FILE.mors.json --runs     # which blocks run by default, compared with the original
                                                              # prompt list, and what each answer of each choice changes
npx -y -p @mors-rp/tools mors-check FILE.mors.json --against ORIGINAL.json
                                                              # did any text, source, role or placement change?
npx -y -p @mors-rp/tools mors-convert FILE [--regex PACK.json] # SillyTavern preset / lorebook / card -> MORS;
                                                              # a MORS lorebook or preset -> SillyTavern
                                                              # (presets: --questions, --select ID=VALUE)
npx -y -p @mors-rp/tools mors-choices FILE.mors.json          # switches that look like one choice (add --json)
npx -y -p @mors-rp/tools mors-choices FILE.mors.json --apply CHOICES.json -o OUT.json
```

Every tool has `--help`. Without `-o`, `mors-convert` writes `NAME.mors.json` and `mors-choices --apply` writes
`NAME.choices.mors.json` next to the input. The commands take the latest published tools; note the version you used
(`npm view @mors-rp/tools version`) in your report.

If you can't run commands, ask the creator to open <https://docs.mors-rp.org/check/>, drop the file there, download the
converted file and paste you the notes it shows. Then continue from step 4 by editing the JSON.

The full standard is at <https://docs.mors-rp.org/llms-full.txt>. The parts you will need most: Preset §4 (options),
§4.4 (block switches), §7 (MORS Logic in a preset; the language is in MORS Logic 0.1), Lore §3 (file shape) and §6.1
(keys).

## Steps

### 1. Find out what you have

Ask which app the file comes from and whether they use it with any extensions. A SillyTavern preset can hold more
than one prompt list; the converter takes the one SillyTavern uses for every character (100001) and names it in its
notes. If the notes list others, ask which one the author uses. Then read the file yourself: many
presets carry a README or instructions block ("README (DO NOT ENABLE)", "How to use"). It often says outright which
switches are alternatives, which are meant to be on, and what else the preset needs. Treat it as the author's voice.

- For a **preset**, ask for what the file does not carry. Regex scripts saved inside the preset are converted with
  it (the notes say how many); a separate **regex pack** (exported from SillyTavern's Regex extension) is passed
  with `--regex`. Also ask for the extensions it relies on, the sampler settings they recommend
  (temperature, top P, response length) and prompt post-processing or role handling. A README that mentions any of
  these is a strong hint.
- For a **SillyTavern lorebook**, ask for their World Info settings, because the file does not store them: scan
  depth, "match whole words", "case-sensitive", "include names", "recursive scan" and "max recursion steps".

If they don't know, the converter uses a fresh install's defaults; say so in your report.

### 2. Convert

Run `mors-convert` (with `--st-depth`, `--st-whole-words` and the other `--st-…` flags for lorebooks). It prints
notes in three kinds: **lost** (does not carry over), **changed** (works the same but is written differently, or
works slightly differently) and **info**. Keep them for the report, and read every one, `info` included: some
describe settings of the app or the chat that decide what the model sees (where the persona and the author's note
go, text from extensions, messages the original app joins). Each of those goes into the report as something to
check in the reader's app.

For each macro in a `lost` note, look at the blocks listed with it: say whether they run by default, ask the author
what the macro inserts in their app, and keep it as it is until they answer. Never replace it with your guess.

### 3. Check

Run `mors-check` on the result. A converted file normally has no errors. If it has some, explain each one to the
creator with the checker's own words and agree on a fix before you change anything.

### 4. Choices (presets)

SillyTavern-style presets often have groups of switches that mean "pick one of these" (a point of view, a length, a
style). In MORS that is one **choice**, shown to readers as a question with answers, so nobody switches on two
POVs at once.

Run `mors-choices FILE.mors.json --json`. For each suggestion, highest confidence first, show the creator:

- the suggested question label and its answers (the block titles), and which answer is on by default;
- why the tool thinks they belong together (`evidence`);
- the question: *"These 5 switches look like one choice, '<label>', where readers pick one of: A, B, C… Make them one
  choice? Allow several (how many)? Allow none? Or keep them as separate switches?"*

Ask for a friendly label, and optionally a one-line question for readers ("Whose eyes do we see the story through?").
When the evidence says the heading "names no topic" (it only says how many to pick, like "[🔊 = Pick One Max]"),
the suggested label is the heading as written: propose a label from the README or the answers' titles and ask.
The tool never suggests a choice under a heading that says to keep its switches as they are ("ALWAYS ENABLE",
"DON'T TOUCH"); treat such headings as the author's instruction to keep those switches, and don't propose one
yourself unless the author asks.
When the suggestion is marked `low` or says "ask the author" (for example, three answers are on by default under a
"pick one" heading), first ask **which switches really belong to the choice** (a heading's section often runs past
the choice it introduces), then which answer is the default. "Pick one" means exactly one answer (`min` 1) unless the
original ships with none of them on, or the author's notes say all of them may be off ("turn off all CoTs");
then offer "or none" (`min` 0).

Look for choices the tool missed: switches with parallel names ("Short / Medium / Long"), switches whose text opens
with the same tag, a heading that comes before **or after** the switches it describes, and anything the README calls
alternatives. Propose them the same way.

**Headings.** The converter turns prompts that send nothing to the model (empty, or only comments such as
`{{// Keep toggled off }}`) into groups, with the comment as the group's description; a group runs from the heading
to the next heading, as the original app's list shows it, placeholders for lore, examples and chat history included.
Check each group with the creator, at its end especially: a switch that doesn't belong under a heading should leave
the group (remove its `group`), because readers see groups as sections of the form. This changes nothing in the
prompt.

Write the agreed list to `CHOICES.json`, in the shape of the `--json` output. Per choice you may edit: `option` (its
id), `label`, `question`, `description`, `group` (an existing group, or a new one, which is created), `min`, `max`,
and `blocks` (remove blocks that don't belong; per block, `value` and `label`). Other fields (`confidence`,
`evidence`) are ignored. For the default, either mark answers with `"default": true` in `blocks` or set the
choice's top-level `"default"`; if both are present they must agree, or the tool stops and says so. Then run
`mors-choices FILE.mors.json --apply CHOICES.json -o OUT.json`. It removes the switches, adds the option, makes each block run
when its answer is selected, rewrites places that read the old switches, and checks the result. With the default
answers, exactly the blocks that were on before still run; it prints a note if that is not so.

### 5. Tidy up (ask first, one item at a time)

- **README blocks.** A README prompt that is switched off is, in MORS, still a block a reader could switch on, which
  would send the README to the model. Offer to move its text into the preset's `description` (Markdown, never sent to
  the model) and remove the block.
- **Descriptions.** Comments such as `{{// what this does }}` at the start of a block are notes for humans. Offer to
  move them into the block's `description`. Comments never reach the model, so this changes nothing in the prompt.
- **Sampling hints.** If the README recommends sampler values, offer to put single values into `sampling`
  (`temperature`, `top_p`, …); they are hints apps may ignore. Ranges and app settings stay in the report.
- **Variables that only carry a choice.** If every answer block sets the same variable (`{{#set turn.style = 'lush'}}`)
  and other blocks read it, those blocks can read the option instead (`opt.style`). Show the exact change and do it
  only if the values match the option's values exactly.
- **Metadata.** Fill in `id` (a reverse-DNS name or URL the creator controls, for example
  `io.github.name.my-preset`), `authors`, `license`, `description`, `preset_version`. For lorebooks: `book.language`,
  `book.authors`, `book.license`.
- **Lorebook keys.** The converter keeps keys that SillyTavern matched inside longer words (`whole_words: false`,
  common for Cyrillic and multi-word keys). Offer `prefix: true` where the author meant "this word and its forms"
  (`кот` for `кота`, `коту`), but leave the decision to them.

### 6. Verify

Run `mors-check` again: no errors. Then run `mors-check FILE.mors.json --runs`. It shows:

- the blocks that run with the default answers, and whether that matches the prompts that were on in the original
  app ("Matches the original … prompt list");
- for each answer of each choice (and "(none)" where none is allowed), which blocks change: an answer should run
  its own block and stop the previous default's, nothing else;
- blocks that "depend on the chat" (conditions on chat state): explain those in the report.

Use `--select option=value` (`option=` for none) and `--type swipe` (or `continue`, `impersonate`) to look at other
cases. Then run `mors-check FILE.mors.json --against ORIGINAL.json` (with the same `--regex` packs): it converts the
original again and confirms that no text, source, role, placement or regex changed; only the blocks you removed on
purpose (a README moved into the description) should be listed. It repeats what the conversion could not carry
over: that still applies, so it goes into your report. A clean comparison means your edits kept the converted
preset; it does not prove that another app sends the same prompt as the original. Only comparing the two apps'
prompt previews shows that, so never claim it without one.

Say plainly what you could not verify (for example, behaviour that depends on a model or on another app's settings).

### 7. Report

Write a short report in the creator's language:

1. What you did, in two or three sentences.
2. The choices you created (question, answers, default) and the switches that stayed switches.
3. What does not carry over and what changed, from the converter's notes, each with what they can do about it;
   literal macros with the blocks they sit in.
4. Settings to set in the other app: from the converter's notes and from the README (samplers, role handling,
   extensions), and what you put into `sampling`.
5. How to test: try the defaults, then one other answer of each choice, in an app that reads MORS (in SillyTavern,
   the MORS for SillyTavern extension: https://github.com/MORS-RP/SillyTavern-MORS).

## MORS in a nutshell, for editing

A choice option and a block that depends on it:

```json
{
  "options": [
    { "id": "pov", "label": "Point of view", "question": "Whose eyes do we see the story through?",
      "type": "choice", "choices": [ { "value": "first", "label": "First person" }, { "value": "third", "label": "Third person" } ],
      "default": "third" }
  ],
  "blocks": [
    { "id": "pov_first", "title": "First person", "content": "Write in first person.", "when": "opt.pov == 'first'" }
  ]
}
```

- Several answers allowed: `"max": 3` (and `"min": 0` to allow none); test with `'gore' in opt.extras`.
- A block switch: `"toggle": { "default": true }` on the block; its value is `opt.<block id>`.
- Groups organise options and blocks for editors and forms; they change nothing in the prompt:
  `"groups": [ { "id": "style", "label": "Style" } ]` and `"group": "style"` on blocks and options.
- Conditions use MORS Logic: `and`, `or`, `not`, `==`, `!=`, `in`, `~` (joins text). Templates use
  `{{#if …}} … {{#else}} … {{/if}}`, `{{ expr }}`, `{{#set turn.x = …}}`.
- Every id is unique across blocks, options, captures and transforms.
