# makefun-diff, faster — entry for diff-speed-01-run-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/atuhn099-coder/makefun-diff-fast/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/atuhn099-coder/makefun-diff-fast/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A dependency-free ES module (`solve.js`) whose run(input) returns, byte for byte,
the patch makefun-diff 1.0.0 returns for its input: Myers's greedy line diff with
make.fun's exact tie-break, hunk grouping and no-newline marking, computed on
integer line ids over flat typed arrays instead of per-step path objects.
~1.8x faster than the house baseline on the practice set.

main.ts is the harness driver, verbatim from the house baseline.

## Run it

```sh
node main.ts
```

Reads /input/cases.json (or $MAKEFUN_INPUT_DIR), writes /output/answers.json
(or $MAKEFUN_OUTPUT_DIR).
