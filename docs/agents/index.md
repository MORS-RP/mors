---
title: Work with an AI agent
description: Hand the MORS work to your AI agent, whether you create presets and lorebooks or maintain a roleplay app.
---

Many creators and developers already work with AI agents. MORS is written so that an agent can do most of the
work: the tools speak plain JSON, every finding has a code and an explanation, and the standard fits in one text file
an agent can read.

Pick the instructions for what you want, copy them into your agent, and give it your file or your repository.

- **[For creators](/agents/creator/)**: your agent converts your SillyTavern preset or lorebook to MORS, asks you
  which switches belong together as one choice, checks the result and explains every change in plain words.
- **[For app developers](/agents/engine/)**: your agent maps your app's code to the MORS specifications, runs the
  conformance cases and writes a gap report with a plan in stages. It changes nothing without your go-ahead.

## What your agent needs

- **An agent that can run commands**, such as a coding agent on your computer (Claude Code, Codex, Cursor and the
  like) or a cloud agent with a shell. A chat assistant without code execution can still follow the creator
  instructions if you use the [checker](/check/) yourself and paste it the results.
- **Node.js 20 or newer**, for the MORS tools (`npx -y -p @mors-rp/check mors-check`, `mors-convert`,
  `mors-choices`).
- **Your file stays with you.** The tools run on your computer; nothing is uploaded.

## Two ways to give it the instructions

- **Copy and paste.** Each page shows the instructions in a box with a copy button. Paste them into a new
  conversation, then attach your file or point the agent to your repository.
- **As a skill.** The same instructions are available as Agent Skills that agents can load on their own:
  [mors-creator](/skills/mors-creator/SKILL.md) and [mors-engine](/skills/mors-engine/SKILL.md). Put the folder
  where your agent looks for skills.

## For agents reading this

The whole standard (specifications and guides) is in one file: [llms-full.txt](/llms-full.txt), with an index at
[llms.txt](/llms.txt).

:::note[Merge says]
An agent is a helper, not the author. When it asks you whether five switches are really one choice, it is asking
because only you know.
:::

The instructions on these pages are released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/): copy,
change and share them freely.
