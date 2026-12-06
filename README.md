[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/choirunconslet-boop/rubiks-cube-solver-01-run-20261206-entry/rank.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/choirunconslet-boop/rubiks-cube-solver-01-run-20261206-entry/reward.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261206)

# Rubik's Cube solver

A Rubik's Cube solver for the [make.fun "Build the best Rubik's Cube solver" bounty](https://make.fun/c/rubiks-cube-solver-01-run-20261206). One program, `main.ts`, answers all 10 instances of a set: it reads each `/input/<id>/cube.txt` (54-letter facelet string) and writes the solving moves to `/output/<id>/solution.txt`.

## How it works

My own implementation of Kociemba's two-phase algorithm, written from scratch in this session (no copied solver, no library):

- **Phase 1** drives the cube into the subgroup where corners and edges are oriented and the four UD-slice edges sit in the slice, using IDA* over the twist (2,187), flip (2,048) and slice (495) coordinates with combined pruning tables (`slice x twist`, `slice x flip`) built by breadth-first search at startup.
- **Phase 2** finishes the cube with only U/D quarter turns and half turns of R/L/F/B, using IDA*-style depth-first search over corner permutation (40,320), UD-edge permutation (40,320) and slice permutation (24) with combined pruning tables.
- **Shorter, not first**: unlike the house baseline (first solution up to 22 moves), the search keeps improving — every phase-1 depth is tried and each phase-2 finish must beat the best total found so far, so typical solutions are 18–21 moves instead of 20–22.
- **Deterministic**: all search budgets are node counts, never the wall clock, so two runs write byte-identical outputs. No network, no environment reads, no files outside the repository.

## Local verification (practice set)

```sh
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
MAKEFUN_OUTPUT_DIR=out MAKEFUN_REFERENCE_DIR=<kit>/practice/reference \
  MAKEFUN_SCORES_DIR=scores node <kit>/program/scorer/score.ts
```

Practice result: **score 649,939** (10/10 answered, passed), solutions 18–21 moves, whole run ~6.5 s — above the house baseline's 585,405 on the same set.

## Run it

```sh
node main.ts   # reads /input, writes /output (Node 22, no dependencies)
```
