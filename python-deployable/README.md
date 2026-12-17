# Adaptive Spider World

Open **index.html** in a desktop or mobile browser. The grid is on the left with the block palette and Help on the right. On narrow screens, the blocks move below the grid. Use the **Theme** selector to follow your device or choose Light or Dark. Dark uses a black page and tiles with white grid lines.

Click or drag blocks into your program, then click **Run**. Light the beacons in order and finish on the dock. Refine the program after feedback, then click **Next level** or **Try another**. Refreshing preserves the current tab's puzzle, program, and play summary. A new tab starts at level one. The theme preference can carry across sessions. The game runs offline without an account or server.

## Session pacing

Both conditions in each row must be met before the next puzzle uses that grid size. Active time starts at the first game interaction, pauses when the page is hidden, and stops counting after 90 seconds without an interaction. The thresholds are starting settings for a 30–60 minute session. Every stage can keep generating puzzles while the player practices.

| Grid | Active minutes | Puzzles solved | Available new difficulty |
| --- | ---: | ---: | --- |
| 5×5 | 0 | 0 | Guided |
| 6×6 | 6 | 4 | Practice |
| 7×7 | 13 | 8 | Practice with larger layouts |
| 8×8 | 21 | 12 | Stretch |
| 9×9 | 30 | 16 | Longer Stretch patterns |
| 10×10 | 40 | 20 | Longest routes; new puzzles continue |

Loops open after four active minutes and three movement completions. Procedures open after 14 active minutes and four loop completions. Newly introduced skills start with Guided puzzles. Unlocked blocks stay available. At larger sizes, longer known solutions and more beacons make the advanced routes more involved. Each generated puzzle has a construction solution, and multiple programs can satisfy its goal.

The quantities and route families are in `src/curriculum.json`. The generator and the planner use the same route families to propose practice.

## Bayesian Knowledge Tracing

The learner's knowledge is hidden. BKT represents each of movement, loops, and procedures as a separate probability of mastery. Four quantities describe a skill and its candidate puzzle:

| Quantity | Meaning |
| --- | --- |
| Initial mastery | Estimated chance the learner knows the skill before trying it |
| Guess | Chance of solving a puzzle with the skill still unmastered |
| Slip | Chance of failing a puzzle with the skill already mastered |
| Learn | Chance of moving from unmastered to mastered after one practice opportunity |

For mastery belief `b`, the probability of first-run success is `b × (1 − slip) + (1 − b) × guess`. After the first graded run, Bayes' rule revises the belief using the result, and then the learn probability models the possibility of improvement from the practice. Each puzzle gives one update for its focus skill. Retries affect learning progress and the next selection target through the planner. This version uses a no-forgetting transition and provisional parameters in `src/tutor.json`. The tier, grid size, and construction route length can affect the success forecast through guess and slip. [Corbett and Anderson, Knowledge Tracing](https://link.springer.com/article/10.1007/BF01099821)

## Belief-state MDP

- **State** includes BKT mastery for the focus skill, the current tier, and how much support recent outcomes suggest. Collision, beacon, dock, concept, and execution-limit failures can raise the target success chance. Progress between the first and latest tries on recent puzzles of that skill can lower it. The adjustment is bounded.
- **Actions** are eligible practice puzzles, distinguished by tier and construction route length. The pace and skill gates first determine the current grid and available actions.
- **Transitions** are the two BKT updates that follow first-run success or failure. Each branch is weighted by its BKT probability. In forecasts, support eases after success and increases slightly after failure. After a real puzzle, the planner uses observed failure type and retry progress.
- **Reward** values expected mastery growth and penalizes a gap from the adjusted target success chance. It includes a small expected failure cost. The planner scores each eligible action over at most three opportunities, discounting each future step by 0.8. The lookahead holds the current grid and focus skill fixed. After a real run and advance, the app recalculates the policy under the current stage and history.

The **How this level was picked** panel shows BKT mastery before and after the first run, first-run success estimates, and MDP values. Those values are expected rewards on the planner's scale. Time counts toward session pacing. The tracker uses puzzle outcomes to estimate mastery. This is a finite-horizon belief-state planner, the decision formulation used when the underlying state is hidden. [Kaelbling, Littman, and Cassandra, Planning and Acting in Partially Observable Stochastic Domains](https://cs.brown.edu/research/pubs/techreports/reports/CS-96-08.html)

A tab saved under the previous model keeps its puzzle, program, and pacing progress. BKT starts from its configured priors because that version stored aggregate results. The current puzzle's first result is applied once if the player already ran it.

## Edit, build and assess

The standalone game, BKT tracker, and planner run in the browser. The Python build script uses the standard library to assemble the page and its configuration.

```bash
python build.py
node tests/check_game.mjs
node tests/compare_planners.mjs
```

The assessment runs a reproducible comparison between one-step and three-step planning with the same BKT tracker. It reports Brier scores against a fixed-prior forecaster, first-run success rates, and final hidden mastery within a toy simulation. The simulated environment has explicit assumptions about success and learning. Classroom evaluation would require real first-run calibration and a separate measure of transfer to unfamiliar practice puzzles.

If your browser restricts storage for local files, run `python -m http.server 8000` in this directory and visit `http://localhost:8000`. A future deployment can serve the same built HTML as a static file.
