---
type: rules
tags: [roblox, policy, monetization, datastore, ui, architecture]
confidence: research finding (official docs via search; page bodies not fully read)
updated: 2026-12-14
---
# Platform rules and tech

## Paid random items (matters for luck potions, pity, spins)
- Covers capsules, enhancement items and **probability modifiers (luck boosts, pity systems)**.
- Must show the **actual numerical odds** before purchase. One list-level disclosure is fine when many items share odds.
- Luck-augmenting items must show **updated odds dynamically** while active (the user's true odds).
- Applies to indirect purchases too (in-game currency that was bought with Robux).
- Restricted regions: respect the `ArePaidRandomItemsRestricted` flag; offer direct purchase instead of a random roll.
- Source: https://create.roblox.com/docs/en-us/production/monetization/paid-random-items
- For "Throw a ..." games: show a rarity odds table, and the live luck multiplier that includes potions and passes.

## Monetization (official)
- Game pass: bought once, Robux only. Developer product: repeatable. Creators keep 70% of Robux spent.
- Avoid false urgency ("almost gone" if untrue). Purchases should add to play, not block it.
- Premium Payouts follow time Premium members spend in the game.
- Free and premium season lanes keep non-payers rewarded.
- Sources: https://create.roblox.com/docs/en-us/production/monetization , https://create.roblox.com/docs/production/game-design/monetization-foundations

## Data saving
- Without session locking, an old server can overwrite newer data: data loss and duplication exploits.
- Use a proven module (ProfileStore, successor to ProfileService) or UpdateAsync with pcall, retry and session lock. Save on leave and on a timer.
- ProfileStore is not for leaderboards or global state.
- Sources: https://create.roblox.com/docs/cloud-services/data-stores/best-practices.md , https://devforum.roblox.com/t/profilestore/3190543

## UI on phones
- ScreenGui `ScreenInsets`: `CoreUISafeInsets` (default, use for interactive UI), `DeviceSafeInsets` (notch only), `TopbarSafeInsets`, `None` (full-bleed backgrounds).
- Pattern: background ScreenGui = None, buttons ScreenGui = CoreUISafeInsets. Insets change when orientation changes.
- Many simultaneous tweens can strain phones. Pair every visual pop with a sound. Skip extra particles when many are on screen.
- Gap: official minimum touch-target size not found. Use 44+ px equivalent as a working rule (general-knowledge, not Roblox official).
- Source: https://create.roblox.com/docs/reference/engine/enums/ScreenInsets

## Official reference architecture: "Plant" project
- One Script on the server and one LocalScript on the client as the only entry points. Each system is a ModuleScript singleton started from there.
- Benefits listed: control over startup order, pass objects by reference between systems.
- Contents: plant, water, harvest, sell loop; systems architecture diagram; client-server communication section.
- Source: https://create.roblox.com/docs/en-us/resources/plant-reference-project
- Claude should copy this shape for generated games (see [[06-one-prompt-build-recipe]]).

## Policy guardrails (from the skill)
No brand IP or copied game assets. Server owns truth. Validate every remote. Age rules and DevEx: 13+, 30,000 earned Robux (verify on current docs before quoting).

Related: [[01-throw-a-seed-teardown]], [[05-ten-out-of-ten-rubric]], [[00-HUB]]
