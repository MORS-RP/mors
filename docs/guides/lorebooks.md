---
title: A lorebook that travels
description: How lore entries reach the prompt, which settings mean different things in different apps, and how to write a book that behaves the same in every app that follows MORS.
---

Most lorebooks already work across apps. The trouble hides in a few settings that **look** the same everywhere but
aren't. This guide explains how an entry reaches the prompt and what to watch for.

## How an entry reaches the prompt

On every turn, the app looks at the last few messages and asks each entry a series of questions:

1. **Is it on?** Disabled entries never fire.
2. **Is it mentioned?** One of its **keys** appears in the scanned messages, or the entry is **always on**.
3. **Do the extra conditions hold?** Secondary keys ("only if *dragon* is also mentioned", "not if *windmill* is"),
   a minimum or maximum chat length, a specific greeting.
4. **Does the dice roll say yes?** Only if you gave it a **chance** below 100%.
5. **Does it win its group?** Entries in one group compete; only one gets in.
6. **Does it pull others in?** An entry's text can mention keys of other entries, or fire a tag that wakes them up.
7. **Does it fit?** When there is more lore than room, entries with lower **priority** are left out first.
8. **Where does it go?** Before or after the character description, at a depth in the chat, or in a named outlet
   (a place you name yourself and the preset positions; see the [glossary](/reference/glossary/)).

Every step is written down precisely in the [Lore specification](/spec/lore/0.1/), and a trace shows where each
entry stopped.

## Settings that differ between apps

| If your book relies on… | What differs between apps | What to do |
|---|---|---|
| Whole-word matching | Some apps match whole words by default, others don't. | Set it explicitly on the book. |
| How many messages are scanned | Defaults range from 2 to 5 to the whole chat. | Set the scan depth explicitly. |
| Regex keys | Lookahead, lookbehind and backreferences are refused by some apps. | Use plain keys, or simple patterns. |
| Macros inside entries | Only `{{char}}` and `{{user}}` are portable; other macros differ from app to app. | Don't put other macros in entry text. |
| "Order" | Apps use it both for placement and for what gets cut. MORS splits it: **order** says where, **priority** says who survives the budget. | Set priority for entries that must not be cut. |
| Chance inside groups | Some apps roll the dice after picking the group winner, MORS before. | For "one at random", keep chance at 100% and use group weights. |
| "Delay" | In some apps it means "after N messages in the chat", in others "keyword present N turns in a row". MORS only has the first: a minimum chat length. | Use a minimum chat length. |
| Always-on entries | Some apps never drop them; in MORS they can be cut when lore doesn't fit. | Mark entries that must always fit as budget-exempt. |
| Max recursion 0 | Means "off" in MORS, "unlimited" in some apps. | Write the number of passes you want, or "unlimited". |
| Outlets | An outlet the preset doesn't place is **dropped** in MORS, never moved elsewhere. | Make sure your preset places every outlet you use. |

:::note[Merge says]
If the same book does different things in two apps, that is exactly what MORS is here to catch. Tell us which entry
and which apps.
:::

## Checklist before you share a book

The [checker](/check/) goes through most of this list for you. Drop a SillyTavern lorebook or a character card there
and it also gives you the same book in MORS to download, with a list of anything that works differently; a MORS book
comes back as a SillyTavern lorebook the same way.

- Scan depth and whole-word matching are set explicitly.
- Entries that must always be present are budget-exempt; important ones have a priority.
- Entry text contains no macros except `{{char}}` and `{{user}}`, and no hidden instructions in comments.
- Regex keys, if any, are simple (no lookahead or backreferences).
- Groups use weights for randomness, not chance.
- Every named outlet you use is placed by the presets you recommend.
- The book says which language it is in.
