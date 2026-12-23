# MORS Preset sketch (non-normative)

A small Python parser, checker and assembler written together with the MORS Preset 0.1 draft, to find gaps in the
text. It is **not** a reference implementation and not maintained as one; the specification is the authority.

```
python3 tools/sketch/mors_preset.py check examples/preset/lantern.json
python3 tools/sketch/mors_preset.py run examples/preset/lantern.json tests/preset/lantern/input.json
```

Python 3.10+, standard library only. Regex features that Python's `re` lacks (some ECMAScript constructs) are not
supported here.
