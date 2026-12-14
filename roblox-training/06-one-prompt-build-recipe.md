---
type: recipe
tags: [roblox, luau, pipeline, one-prompt, architecture]
confidence: inference + official reference shape; code NOT tested in Studio
updated: 2026-12-14
---
# One-prompt build recipe

Input: one prompt like "Make a Throw a Gem game". Claude does these steps without asking, picks defaults, and reports what it chose.

## Step 0: Brief (write it first, 10 lines)
Theme swap from [[02-throw-genre-playbook]]; one art style; palette of 5 to 7 colors; phone first; zone count (default 10 to 15);
rarity ladder (default 10 tiers); passes list; update plan.

## Step 1: Project layout (mirrors the official Plant reference)
```
ServerScriptService/Main (Script)        -> requires and starts server systems in order
StarterPlayerScripts/Main (LocalScript)  -> requires and starts client systems in order
ReplicatedStorage/Shared/Config          -> zones, seeds, rarities, passes, prices (data only)
ReplicatedStorage/Shared/Format          -> number formatter (K, M, B, T, Qa)
ServerStorage/Systems: DataService, ThrowService, LuckService, GardenService, EconomyService, TrainingService, ShopService, IndexService, QuestService
StarterPlayerScripts/Systems: ThrowUI, HudUI, ShopUI, IndexUI, Camera, Audio, Juice
```
Config is data. Tuning never touches system code.
Follow the official Plant layout ([[04-platform-rules-and-tech]]): loading screen in ReplicatedFirst only, `--!strict` modules,
prefabs cloned from storage, disable CharacterAutoLoads until player data has loaded, replicate state through the player-data
system first, then attributes, then tags, and use custom remotes last.

## Reference numbers to calibrate against Throw a Seed ([[01-throw-a-seed-teardown]])
- Perfect tap: +20 power. Lucky Throw: 10x luck. Mutation income: Gold 1.5x, Diamond 3x, Emerald 5x.
- Garden: start 21 slots, each extra slot about 2.5x the last. Luck cap noted for Secret plants: 36T.
- Run a live-ops calendar: weekly Saturday event, code redeems, free gifts menu. Put these in Config from day one.

## Step 2: Server authority
- Server runs the throw: client sends only "release" and a timing sample. Server computes power, distance, luck, roll.
- Rate-limit every remote. Validate types and ranges.
- Server computes purchases and income. Offline income computed on join from a saved timestamp, with a cap.

## Step 3: Luck roll (sketch, NOT tested in Studio)
```lua
-- weights[i] is base chance of rarity i; luck > 1 shifts weight toward rarer tiers
local function roll(weights, luck, rng)
	local total, adjusted = 0, {}
	for i, w in ipairs(weights) do
		local boost = 1 + (i - 1) * (luck - 1) * 0.1   -- tune in playtests
		adjusted[i] = w * boost
		total += adjusted[i]
	end
	local r = rng:NextNumber() * total
	for i, w in ipairs(adjusted) do
		r -= w
		if r <= 0 then return i end
	end
	return #weights
end
```
Use the same function to build the live odds table the UI shows. Policy: odds shown must equal odds used ([[04-platform-rules-and-tech]]).

## Step 4: Data
Use ProfileStore. Save: cash, stats, seeds owned, garden plants, index, timestamp, passes cache. Save on leave and every 60 to 120 s.

## Step 5: Juice pass (every action gets visual + sound)
Timed meter with easing, camera follow, zone color change, rarity banner color, particle caps (desktop 400/s, mobile 100/s from the skill),
no more than a few simultaneous tweens on phone.

## Step 6: Look pass
Lighting, Atmosphere, ColorCorrection, Bloom; trim materials; UI kit; icons. Palette from the brief.

## Step 7: Verify loop (per change)
Run, read console, screenshot, look, fix. Playtest with the Studio tools. Then score with [[05-ten-out-of-ten-rubric]].
If Studio tools are down, say so and mark every runtime claim as not tested.

## Step 8: Report
What was built, what was tested, what was not, what the user must click. Never say "done" without proof.

Related: [[01-throw-a-seed-teardown]], [[04-platform-rules-and-tech]], [[00-HUB]]
