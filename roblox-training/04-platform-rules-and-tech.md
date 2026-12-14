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

## Official reference architecture: "Plant" project (full page read, updated by Roblox Dec 11, 2026)
Game: https://www.roblox.com/games/14353060924/Plant. Use cases it covers: session and player data, UI view management, client-server networking, FTUE, hard and soft currency purchases.
- **Data model**: Workspace = static world plus an empty Folder for per-player farms. ReplicatedFirst = loading screen only (smaller is faster). ReplicatedStorage = Dependencies, Instances (prefabs), Source (shared code). ServerScriptService = one Script entry. ServerStorage = template Farm model cloned per player, plus server-only Source. SoundService = non-positional sounds.
- **Entry points**: one `start` LocalScript in ReplicatedFirst and one Script in ServerScriptService. Pros: control of startup order, pass objects by reference. Cons: less isolation, no Actors/multithreading. Multiple entry points are non-deterministic in order.
- **Server systems**: Network (creates remotes, validates arg types), PlayerDataServer (DataStore, in-memory data, replicates changes), Market (soft currency, sell), FarmManagerServer (rebuild farm from data on join, remove on leave), PlayerObjectsContainer, TagPlayers, FtueManagerServer, CharacterSpawner (CharacterAutoLoads off until data has loaded), CollisionGroupManager.
- **Client systems**: Network, PlayerDataClient, MarketClient, LocalWalkJumpManager (multipliers so scripts don't fight over WalkSpeed), FarmManagerClient (components from CollectionService tags), UISetup (UI layers, camera effect when menus open), FtueManagerClient, CharacterSprint.
- **Replication order of preference**: 1) player data system (e.g. `PlayerDataServer.setValue(player, "coins", 5)` and the client subscribes), 2) attributes (set before parenting so they arrive with the instance), 3) CollectionService tags, 4) custom remote through the Network module. Fewer bespoke remotes = fewer rules to track.
- **Code style**: strict typechecking everywhere (`--!strict`), classes via `new()` and composition (not inheritance), `destroy()` disconnects connections and destroys children, singletons are ModuleScripts that return one object (require caching), prefabs are cloned instead of built in code.
- Source: https://create.roblox.com/docs/en-us/resources/plant-reference-project.md
- Claude should copy this shape for generated games (see [[06-one-prompt-build-recipe]]).

## Policy guardrails (from the skill)
No brand IP or copied game assets. Server owns truth. Validate every remote. Age rules and DevEx: 13+, 30,000 earned Robux (verify on current docs before quoting).

Related: [[01-throw-a-seed-teardown]], [[05-ten-out-of-ten-rubric]], [[00-HUB]]
