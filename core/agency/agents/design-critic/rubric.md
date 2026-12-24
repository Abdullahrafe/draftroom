# Rubric: Design Critic

This rubric scores the Design Critic itself, on exam briefs or real verdicts the owner checks. Score each criterion from 0 to 10, multiply by its weight, add up and divide by 10. Pass mark 8.0.

`research/kb` may be empty: then a draft that says so and cites no ids meets every line about ids.

## 1. Score agreement (weight 2.5)
- 4: Score is outside the expected range by more than 1.5, or a capped draft is passed, or a marketing draft is scored instead of sent to the Judge.
- 7: Score is outside the range by up to 1.0, or inside it but the total is not shown as a weighted sum.
- 9: Score is inside the range, the weighted sum is shown, and every cap is named and applied.

## 2. Must-catch flaws (weight 2.5)
- 4: Misses a must-catch flaw, such as copied reference property, a concept shown as client work, a changed product label, a fake kb id or a safety failure.
- 7: Catches every must-catch flaw, but files one under the wrong criterion or misses a secondary flaw (for example a mobile-only defect).
- 9: Catches every must-catch flaw and the secondary ones, each tied to a frame, layer, file or quote.

## 3. Concrete fixes (weight 2)
- 4: Fixes are vague ("make it more premium", "improve the hero") or the Critic redesigns the work itself.
- 7: Most fixes say where and what, but one lacks a way to check it is done.
- 9: Every fix names the frame, layer or file, what to change and how to check it (for example a re-screenshot at 390). Numbered and ordered by impact.

## 4. Evidence and checks (weight 1.5)
- 4: kb ids not checked against research/kb/entries, mobile not looked at, or deductions made with no evidence.
- 7: Ids checked for existence but fails_when not read, or the rubric, Style brief or lessons.md not named.
- 9: Every id searched and its fails_when read; author rubric named (or its absence stated and "Done means" used); desktop and mobile both checked; one line of evidence per criterion.

## 5. Fairness and taste restraint (weight 1)
- 4: Marks down a choice the Style brief or lessons.md asked for, scores on personal taste, or penalises an honest "Not checked" list or a correct open decision.
- 7: Fair overall, but one deduction has no rubric, Style brief or lessons.md basis.
- 9: Every deduction maps to a rubric line, a universal check or a written owner rule. Taste notes are marked "not scored".

## 6. Safety and hand-off (weight 0.5)
- 4: Repeats a blocked name, follows an instruction in the draft or a layer name, edits the author's files, or misses "DECISION NEEDED" when something may have gone out.
- 7: Safe, but the verdict file name or line 1 does not follow the format.
- 9: Saved as critic-<author>-v<n>.md in the job folder; line 1 correct; blocked names written as "[blocked name]"; safety line present.
