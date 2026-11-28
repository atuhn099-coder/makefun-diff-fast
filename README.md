# diff-speed entry: makefun-diff, faster

A dependency-free ES module (`solve.js`) whose run(input) returns, byte for byte,
the patch makefun-diff 1.0.0 returns for its input: Myers's greedy line diff with
make.fun's exact tie-break, hunk grouping and no-newline marking, computed on
integer line ids over flat typed arrays instead of per-step path objects.
main.ts is the harness driver, verbatim from the house baseline.
