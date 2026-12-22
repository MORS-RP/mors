# 0001. Portable rules are normative; engine behaviour is annexed

Status: accepted, 2026-12-22.

**Context.** Engines that read the same lorebook disagree on details: case and word boundaries, scan depth, budget
order, recursion. A standard that copies one engine excludes the others; one that leaves details open can't be
tested.

**Decision.** Each module defines one **portable** behaviour, which is normative and tested. The behaviour of a
specific engine may be documented as `native:<engine>@<version>`: informative, described by golden snapshots and
named deviations from the portable rules. Conformance never depends on a native annex.

**Consequences.** Traces record which policy produced them. Engines can be compared with the portable rules and with
each other; migration tools can use the annexes.
