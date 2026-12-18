# Adaptive Spider World

Adaptive Spider World is a Cal Poly computer science senior project that helps beginners learn programming through block-based puzzles. Players guide a spider around a grid, light beacons in order, and reach the dock. The game introduces movement, loops, and reusable procedures through practice.

The project's goal is to explore whether adapting puzzles to each learner can make practice more approachable and appropriately challenging. The game generates new routes and obstacles, then chooses a puzzle based on what the player has practiced so far. Solving puzzles unlocks new skills and larger boards. Within that progression, the game considers the player's attempts and how long they spend working on a puzzle to choose a suitable next challenge.

The current browser prototype uses Bayesian Knowledge Tracing to estimate skill understanding and a planning model to select practice. The project distinguishes between predicting whether a player will solve their next puzzle and testing whether the practice helps them learn a concept they can apply on a new puzzle. It also explores a possible future use in CoBlop, a collaborative platform for learning introductory programming.

## Run the game

1. Open a terminal in the `python-deployable` folder, or the folder containing `build.py` if you downloaded the standalone source.
2. Run `python build.py` or `python3 build.py` to generate `index.html`.
3. Open `index.html` in your browser and click **Start Game**.

The build uses Python's standard library. The game runs in the browser and saves progress for the current tab. After refreshing, **Continue Game** returns you to the current puzzle. If you have custom spider sprites, keep the `assets` folder beside `index.html`.

## Play

- Click or drag blocks into your program and click **Run** to try it.
- Use **Reset Spider** to see the starting square and direction while keeping your blocks.
- Revise your program using the feedback, then click **Next level** to continue.

After changing files in `src`, run the build command again to update the page.
