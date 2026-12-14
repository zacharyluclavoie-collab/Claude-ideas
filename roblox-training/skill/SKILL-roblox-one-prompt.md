---
name: roblox-one-prompt
description: Use when Zac asks for a full Roblox game from one prompt, especially "Throw a ..." style idle-luck games. Runs the brief, build, juice, look, verify, score loop and reports honestly.
---
# Roblox one-prompt build (extends roblox-game-quality)

Draft for review. Copy into the plugin only after Zac approves. Knowledge lives in the notes folder `roblox-training/` (hub: 00-HUB).

## Order
1. Read hub 00-HUB, then 02-throw-genre-playbook, 04-platform-rules-and-tech, 06-one-prompt-build-recipe.
2. Write the 10-line brief. Do not ask questions unless the answer changes the build.
3. Build with the recipe layout (one Script + one LocalScript entry, ModuleScript systems, Config as data).
4. Server owns throws, luck, income, purchases. Validate and rate-limit remotes.
5. Show real odds in UI; live luck includes potions and passes.
6. ProfileStore for data. Offline income capped.
7. Juice and look passes. Phone size check with ScreenInsets.
8. Score with 05-ten-out-of-ten-rubric. Red flags cap at 6.
9. Report: built, tested, not tested, what to click. Never fake footage or claim untested things.

## Hard rules
No brand IP. No require(assetId) from free models. task.* not wait(). Disconnect connections. Anything not run in Studio is labeled "not tested".
