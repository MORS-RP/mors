// SPDX-License-Identifier: Apache-2.0
// Plain-language explanations for every finding the checker reports.
// The website's "Checker findings" reference page is generated from this list.

/** @type {Record<string, {level: 'error'|'warning'|'note', title: string, explain: string, fix: string}>} */
export const MESSAGES = {
  'json.invalid': {
    level: 'error',
    title: 'Not a valid JSON file',
    explain: 'The file could not be read as JSON. It may be cut off, or it may not be a preset or lorebook at all.',
    fix: 'Export the file again from your app and try once more.',
  },
  'format.unknown': {
    level: 'error',
    title: 'Unknown kind of file',
    explain: 'This JSON is not a MORS file and not one of the app formats the checker recognises yet.',
    fix: 'Check that you picked the right file. MORS files start with "format": "mors.preset" or "mors.lore".',
  },
  'format.version': {
    level: 'error',
    title: 'A version the checker does not know',
    explain: 'The file names a version of the standard that this checker cannot check yet.',
    fix: 'Check the "version" field. If the file is newer than the checker, use a newer checker.',
  },
  'format.test': {
    level: 'note',
    title: 'A MORS test file',
    explain: 'This is a conformance test that app developers run against their apps, not a preset or a lorebook.',
    fix: 'Nothing to do; drop a preset or lorebook to check it.',
  },
  'png.no_card': {
    level: 'error',
    title: 'No character card in this picture',
    explain: 'The PNG file has no character card data inside, so there is nothing to check.',
    fix: 'Export the card again from your app, or drop the JSON file instead.',
  },
  'card_no_book': {
    level: 'note',
    title: 'This card has no lorebook inside',
    explain: 'The checker looks at lorebooks and presets. This card carries no lorebook, so there is nothing more to check.',
    fix: 'Nothing to do.',
  },
  'format.foreign': {
    level: 'note',
    title: 'Not a MORS file yet',
    explain: 'The checker recognised a file from another app. It can point out settings that mean different things in other apps, and convert lorebooks, cards and chat completion presets to MORS.',
    fix: 'Read the notes below; nothing needs to change today.',
  },
  'schema': {
    level: 'error',
    title: 'Not in the shape the standard expects',
    explain: 'A field is missing, misspelt, of the wrong kind, or not allowed in this place.',
    fix: 'Fix the field named in the finding. A misspelt field name is the most common cause.',
  },
  'duplicate_id': {
    level: 'error',
    title: 'Two items share an id',
    explain: 'Every block, option, capture and transform in a preset (and every entry in a lorebook) needs its own id, so the app can tell them apart.',
    fix: 'Rename one of them.',
  },
  'duplicate_choice': {
    level: 'error',
    title: 'Two answers of one option share a value',
    explain: 'Each answer of a choice needs its own value, or a stored answer is ambiguous.',
    fix: 'Give each answer a different value.',
  },
  'unknown_group': {
    level: 'error',
    title: 'Refers to a group that does not exist',
    explain: 'An option, block or transform names a group that is not declared in "groups".',
    fix: 'Declare the group, or fix the name.',
  },
  'group_cycle': {
    level: 'error',
    title: 'Groups contain each other',
    explain: 'Following the "parent" of each group leads back to where it started.',
    fix: 'Make the groups form a tree.',
  },
  'choice_range': {
    level: 'error',
    title: 'Impossible number of answers',
    explain: 'For a choice, "min" must not exceed "max", and "max" must not exceed the number of answers.',
    fix: 'Adjust "min" and "max". With "min" above 1, also set "max".',
  },
  'option_default': {
    level: 'error',
    title: 'The default answer is not allowed',
    explain: 'The default names an answer that does not exist, has too many or too few answers, or is out of range.',
    fix: 'Pick a default that matches the option.',
  },
  'placement_switch': {
    level: 'error',
    title: 'A block is moved by an option that cannot move it',
    explain: 'A placement switch needs a choice option with exactly one answer, and its cases must name that option\'s answers.',
    fix: 'Point the switch at a single-answer choice and use its values as cases.',
  },
  'number_range': {
    level: 'error',
    title: 'No number fits the allowed range',
    explain: 'The minimum is larger than the maximum, or the option asks for a whole number and none fits between them.',
    fix: 'Adjust "minimum" and "maximum".',
  },
  'option_cycle': {
    level: 'error',
    title: 'Options depend on each other in a circle',
    explain: 'An option is shown only when another option is set, and that one depends, directly or not, on the first. Every option in the circle is turned off.',
    fix: 'Break the circle: one of the options must not depend on the others.',
  },
  'history_blocks': {
    level: 'error',
    title: 'More than one chat history block',
    explain: 'A preset places the chat history exactly once.',
    fix: 'Remove the extra history block.',
  },
  'capture_var': {
    level: 'error',
    title: 'A capture writes a variable that is not declared',
    explain: 'Captures may only write chat variables listed in "variables" with scope "chat".',
    fix: 'Declare the variable, or fix its name.',
  },
  'regex_pattern': {
    level: 'error',
    title: 'A pattern does not work',
    explain: 'The regular expression has a syntax error, or uses features not allowed here (lookahead, lookbehind or backreferences in lorebook keys and captures).',
    fix: 'Simplify the pattern, or use plain keys.',
  },
  'not_portable': {
    level: 'warning',
    title: 'A pattern may be refused by some apps',
    explain: 'The pattern is outside the portable profile: too long, nested repetition, or too many broad wildcards such as .* in a row. Apps may refuse it or stop it when it runs slowly.',
    fix: 'Shorten the pattern, avoid repetition inside repetition, and use narrow classes like [^<]* instead of .*',
  },
  'logic.parse': {
    level: 'error',
    title: 'A template does not make sense to the app',
    explain: 'A {{ }} tag is unbalanced, names something that does not exist, or writes where it may not. The app skips the whole block rather than sending broken text to the model.',
    fix: 'Fix the tag named in the finding.',
  },
  'logic.type': {
    level: 'warning',
    title: 'A condition can never be true',
    explain: 'The condition compares an option that takes several answers with one answer. Such an option holds a list, so == is never true and != is always true.',
    fix: 'Write \'value\' in opt.<name> to ask whether that answer is picked.',
  },
  'override_ignored': {
    level: 'warning',
    title: 'The chat history block ignores "override"',
    explain: 'Card fields can override some blocks, but never the chat history. The "override" setting on it does nothing.',
    fix: 'Remove "override" from the chat history block.',
  },
  'unknown_option': {
    level: 'warning',
    title: 'Reads an option that does not exist',
    explain: 'The template reads opt.<name>, but no option or block switch has that id. It will always read as empty.',
    fix: 'Fix the name, or declare the option.',
  },
  'foreign_template': {
    level: 'warning',
    title: 'Contains code from another app',
    explain: 'Text like <% … %> is a template language some apps run as code. MORS never runs it: it reaches the model as plain text.',
    fix: 'Rewrite the logic with MORS options and {{ }} tags, or remove it.',
  },
  'connection_field': {
    level: 'error',
    title: 'Contains connection settings',
    explain: 'API keys, endpoints, passwords and proxy settings must never be in a shared file.',
    fix: 'Remove the field before sharing, and change the key if it was a real one.',
  },
  'depth_without_history': {
    level: 'warning',
    title: 'Something is placed in a chat history that is not there',
    explain: 'A block is placed at a depth in the chat, but the preset has no chat history block.',
    fix: 'Add a history block, or place the block in sequence.',
  },
  'no_character_anchor': {
    level: 'warning',
    title: 'Lore has nowhere to go',
    explain: 'The preset places neither "before character" nor "after character" lore, where most lorebook entries go.',
    fix: 'Add a block with a lore source for one of those anchors.',
  },
  'unknown_parent': {
    level: 'warning',
    title: 'An entry\'s parent does not exist',
    explain: 'The entry names a parent entry that is not in the book. The parent only organises the book, so apps ignore it and the entry still works.',
    fix: 'Fix the parent id, or remove it.',
  },
  'parent_cycle': {
    level: 'warning',
    title: 'Entries are their own ancestors',
    explain: 'Following "parent" leads back to the same entry. Apps ignore these parents; the entries still work.',
    fix: 'Make parents form a tree.',
  },
  'group_select': {
    level: 'warning',
    title: 'A group\'s members pick in different ways',
    explain: 'Members of one group name different ways to pick a winner (by weight, by order, by score). The group uses the way of its first member, sorted by id.',
    fix: 'Give every member of the group the same "select".',
  },
  'zero_weights': {
    level: 'error',
    title: 'A group can never pick anyone',
    explain: 'Every member of the group has weight 0, and the group picks by weight.',
    fix: 'Give at least one member a weight above 0.',
  },
  'window_range': {
    level: 'error',
    title: 'Impossible chat length range',
    explain: 'The minimum chat length is larger than the maximum, so the entry can never fire.',
    fix: 'Swap or adjust the two numbers.',
  },
  'explicit_scan': {
    level: 'note',
    title: 'Some matching settings are left to the app',
    explain: 'Apps disagree on how many messages to scan and whether keys match whole words only. Without explicit values, the book may fire differently elsewhere.',
    fix: 'Set the scan depth and whole-word matching on the book.',
  },
  'macro_in_content': {
    level: 'warning',
    title: 'Entry text contains macros',
    explain: 'Only {{char}} and {{user}} are replaced in lorebook entries. Other {{ }} text reaches the model exactly as written.',
    fix: 'Remove the macro, or write the text out.',
  },
  'probability_in_group': {
    level: 'note',
    title: 'Chance inside a group',
    explain: 'The dice roll happens before the group picks its winner, so a failed roll can\'t win. Some apps roll after the group instead.',
    fix: 'For "one of these at random", keep chance at 100% and use group weights.',
  },
  'recursion_zero': {
    level: 'note',
    title: '"Max recursion 0" means off',
    explain: 'In MORS, 0 turns recursion off. Some apps read 0 as "unlimited".',
    fix: 'Write the number of passes you want, or "unlimited".',
  },
  'named_outlet': {
    level: 'note',
    title: 'Uses named outlets',
    explain: 'An entry in a named outlet appears only where the preset places that outlet. If the preset never places it, the entry is left out.',
    fix: 'Make sure the presets you recommend place these outlets.',
  },
  'delay_is_min_length': {
    level: 'note',
    title: '"Delay" means a minimum chat length',
    explain: 'This app\'s delay counts messages in the whole chat. In MORS that is a minimum chat length. Some apps use "delay" for "the key must appear several turns in a row".',
    fix: 'Nothing to change; just don\'t expect the other meaning elsewhere.',
  },
  'whole_words_unset': {
    level: 'note',
    title: 'Whole-word matching depends on a global setting',
    explain: 'Entries leave whole-word matching to the app\'s global setting, and apps have different defaults.',
    fix: 'Set whole-word matching on each entry, or on the book, before sharing.',
  },
  'never_fires': {
    level: 'warning',
    title: 'An entry can never fire',
    explain: 'The entry waits for a trigger, but it has no keys, patterns or tags to be triggered by.',
    fix: 'Add keys, make the entry always on, or remove it.',
  },
  'foreign_regex': {
    level: 'warning',
    title: 'A regex key may not carry over',
    explain: 'MORS lorebooks run regex keys in a way that is always fast. This key uses features that need a slower engine (lookaround, backreferences), is outside the portable profile, or does not work with the u flag.',
    fix: 'Simplify the key, or split it into several plain keys.',
  },
  'extension_placeholders': {
    level: 'warning',
    title: 'Slots an extension fills in',
    explain: 'Some prompts contain [[…]] slots. In the app they come from, an extension fills them in while you chat; any app without that extension sends them to the model as written.',
    fix: 'Keep the extension where you use it. To make the preset work elsewhere, write that text into the preset itself, as blocks and options.',
  },
  'placeholder_text': {
    level: 'note',
    title: 'Text in [[…]] reaches the model as written',
    explain: 'MORS gives [[…]] no meaning. If an app extension used to fill these slots in, other apps will send them to the model unchanged.',
    fix: 'If the slot was filled by an extension, write its text into the preset as blocks and options.',
  },
  'app_macros': {
    level: 'note',
    title: 'Uses this app\'s macros',
    explain: 'These {{ }} macros belong to the app the preset was made for. MORS has its own options and {{ }} logic; a converter will translate what it can.',
    fix: 'Nothing to change today.',
  },
  'requires_profiles': {
    level: 'warning',
    title: 'The preset uses more than it says',
    explain: '"requires.profiles" lists what an app must support to run the preset, but the preset uses features from a profile that is not listed.',
    fix: 'Add the missing profile to "requires.profiles", or remove the field and let apps work it out.',
  },
  'portable_ok': {
    level: 'note',
    title: 'Portable',
    explain: 'Everything this file uses is defined by MORS and needs no app-specific behaviour.',
    fix: '',
  },
};

export function messageFor(code) {
  return MESSAGES[code] ?? { level: 'warning', title: code, explain: '', fix: '' };
}
