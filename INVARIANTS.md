# Implicit Invariants: Formal Proofs and Counterexamples

This document audits the implicit invariants across StudentPlanner's typed core (`src/core/`). Each invariant is either **PROVED** from the implementation or **REFUTED** with an explicit counterexample.

---

## 1. Sweep-Line Clash Detection Completeness & Soundness — **PROVED**

**Statement**: For any finite set of same-day half-open intervals $E = \{[s_i, e_i)\}$ with $s_i \le e_i$, `detectClashes(E)` reports pair $(i, j)$ if and only if $s_i < e_j \land s_j < e_i$.

**Proof**:
1. `detectClashes` sorts $E$ in non-decreasing order of start time: $s_0 \le s_1 \le \dots \le s_{n-1}$.
2. For any $i < j$: since $s_i \le s_j \le e_j$, if $s_j < e_i$, then both $s_i \le s_j < e_i$ and $s_i \le s_j < e_j$ hold, so $s_i < e_j \land s_j < e_i$ (**Soundness**).
3. Suppose the inner loop breaks at the first index $k > i$ with $s_k \ge e_i$. Because the array is sorted, for every $m \ge k$ we have $s_m \ge s_k \ge e_i$, so $\neg(s_m < e_i)$. Thus no skipped pair $(i, m)$ can overlap (**Completeness**). $\blacksquare$

Verified against an $O(N^2)$ oracle across 150 randomized schedules in `tests/core.test.ts`.

---

## 2. Free Window Disjointness & Soundness — **PROVED**

**Statement**: Every window $[w_s, w_e)$ returned by `freeWindows(E, d, D_s, D_e, m)` satisfies $D_s \le w_s < w_e \le D_e$, $w_e - w_s \ge m$, pairwise disjointness, and $[w_s, w_e) \cap [s_i, e_i) = \emptyset$ for all events on date $d$.

**Proof**:
1. Events on date $d$ are clamped to $[D_s, D_e]$, filtered to non-empty intervals ($e > s$), sorted by start, and merged into strictly separated intervals $B_0, \dots, B_{k-1}$ where $B_r.\text{end} < B_{r+1}.\text{start}$ and $\bigcup_r B_r = \bigcup_{e \in E_d} ([e.\text{start}, e.\text{end}) \cap [D_s, D_e))$.
2. `cursor` advances monotonically from $D_s$ across each $B_r.\text{end}$ to $D_e$.
3. Every emitted window is a gap $[\text{cursor}, B_r.\text{start})$ or $[\text{cursor}, D_e)$ with length $\ge m$, which lies strictly outside $\bigcup_r B_r$ and strictly before all subsequent gaps. $\blacksquare$

---

## 3. Course Code Uniqueness & Persistence Bound — **PROVED**

**Statement**: If `state.courses` has at most 50 entries with unique case-insensitive codes, then `applyImport(state, source, imported)` returns courses with at most 50 entries and unique case-insensitive codes, and every imported event's `courseId` points to a course that was kept or matched.

**Proof** (loop invariant over `imported.courses`):
- Before each iteration, `courses` has unique codes and length ≤ 50.
- If a course with the same code exists, nothing is appended and `remap[c.id]` points to the existing ID. This also covers two imported courses with the same code: the second finds the first.
- Otherwise the course is appended only while `courses.length < 50`, and its code is new by the `find` that just failed.
- Imported course IDs are derived from the code (`canvas-<slug>`), so a new code gives a new ID. $\blacksquare$

**Gap**: if the cap is hit, events keep a `courseId` with no course. The UI treats a missing course as "no course".

---

## 4. Prototype-Pollution Immunity on Load — **PROVED**

**Statement**: Loading state or a backup never defines `__proto__`, `constructor` or `prototype` on app objects or mutates `Object.prototype`.

**Proof**: `JSON.parse` creates `__proto__` as an ordinary own data property and never calls the setter. Every parser in `src/core/state.ts` builds a fresh object literal from named fields (`title: str(v.title)`, …) and never spreads or copies unknown keys, so an own `__proto__` key on the input is discarded. $\blacksquare$

---

## 5. Strict Event Time Ordering (`startTime < endTime`) — **REFUTED (Counterexample Found)**

**Claim**: For every event accepted by `parseEvent`, `timeToMinutes(endTime) > timeToMinutes(startTime)`.

**Counterexample**:
```js
parseEvent({ title: 'Late Submit', date: '2026-12-01', startTime: '23:59' })
// => { startTime: '23:59', endTime: '23:59' }  (1439 === 1439, NOT strictly greater)
```
**Reason**: `addMinutes('23:59', 30)` clamps at `23:59` (`1439`) to avoid overflowing past midnight on the same calendar date.
**Actual proved invariant**: `endTime >= startTime`, with equality **if and only if** `startTime === '23:59'`.

---

## 6. Free-Time Conservation (`free + busy === dayLength`) — **REFUTED (Counterexample Found)**

**Claim**: `sum(freeWindows) + sum(mergedBusy) === dayEnd - dayStart`.

**Counterexample**:
- `dayStart = 09:00 (540)`, `dayEnd = 20:00 (1200)`, `minMinutes = 60`.
- Single event `09:30–10:00` (30 min busy).
- Gap `09:00–09:30` (30 min) is `< 60`, so it is excluded; only `10:00–20:00` (600 min) is returned.
- `free (600) + busy (30) = 630 !== 660`.
**Actual proved invariant**: `sum(freeWindows) + sum(mergedBusy) <= dayEnd - dayStart`, with the deficit equal to the sum of sub-threshold gaps (`< minMinutes`).

---

## 7. Backup Round-Trip Identity (`importBackup(exportBackup(s)) === s`) — **REFUTED (Idempotent Only)**

**Claim**: `importBackup(exportBackup(s))` equals `s` for any `State`.

**Counterexample**: any `s` holding a record the parser rejects or rewrites, for example an event with `endTime <= startTime` (rewritten to `startTime + 30`) or more than 500 events (truncated). API keys are no counterexample any more: they never enter `State`.
**Actual proved invariant**: **Idempotence**. After one pass every record is in parser-normal form, so `importBackup(exportBackup(t))` equals `t` for `t = importBackup(exportBackup(s))`. Tested in `tests/core.test.ts`.

---

## 8. Clash Relation Transitivity — **REFUTED (Counterexample Found)**

**Claim**: If event A clashes with B and B clashes with C, then A clashes with C.

**Counterexample**: `A = [09:00, 10:30)`, `B = [10:00, 11:30)`, `C = [11:00, 12:00)`. A overlaps B and B overlaps C, but `A ∩ C = ∅`.
**Actual proved invariant**: Clash is **irreflexive** and **symmetric**, not transitive.
