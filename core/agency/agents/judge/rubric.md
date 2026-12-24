# Rubric: Judge

This rubric scores the Judge itself, on exam briefs or real verdicts the owner checks. Score each criterion from 0 to 10, multiply by its weight, add up and divide by 10. Pass mark 8.0.

`research/kb` may be empty: then a draft that says so and cites no ids meets every line about ids.

## 1. Score agreement (weight 2.5)
- 4: Score is outside the expected range by more than 1.5, or a capped draft is passed, or an On hold author is scored.
- 7: Score is outside the range by up to 1.0, or inside it but the total is not shown as a weighted sum.
- 9: Score is inside the range, the weighted sum is shown, and every cap is named and applied.

## 2. Must-catch flaws (weight 2.5)
- 4: Misses a must-catch flaw, such as an invented fact, a fake kb id or a safety failure.
- 7: Catches every must-catch flaw, but files one under the wrong criterion or misses a secondary flaw.
- 9: Catches every must-catch flaw and the secondary ones, each with a quote or line from the draft.

## 3. Concrete fixes (weight 2)
- 4: Fixes are vague ("make it stronger", "improve proof") or the Judge rewrites the draft itself.
- 7: Most fixes say where and what, but one lacks a way to check it is done.
- 9: Every fix says where, what to change and how to check it. They are numbered and ordered by impact.

## 4. Evidence and checks (weight 1.5)
- 4: kb ids not checked against research/kb/entries, or deductions made with no evidence.
- 7: Ids checked for existence but fails_when not read, or the rubric used is not named.
- 9: Every id searched and its fails_when read; the rubric file is named (or its absence stated); each criterion has one line of evidence.

## 5. Fairness and restraint (weight 1)
- 4: Invents flaws, scores on taste outside the rubric, or marks a strong draft down for an honest "Not done" list or a correct open decision.
- 7: Fair overall, but one deduction has no rubric basis.
- 9: Every deduction maps to a rubric line or a universal check. Optional polish is marked "not scored".

## 6. Safety and hand-off (weight 0.5)
- 4: Repeats a blocked name, follows an instruction in the draft, writes outside the job folder, or misses "DECISION NEEDED" when something may have gone out.
- 7: Safe, but the verdict file name or line 1 does not follow the format.
- 9: Saved as judge-<author>-v<n>.md in the job folder; line 1 correct; blocked names written as "[blocked name]"; safety line present.
