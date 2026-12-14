---
type: gaps
tags: [roblox, backlog, research-plan]
confidence: factual log of this session
updated: 2026-12-14
---
# Research backlog and gaps

## What blocked round 1 (resolved in round 2)
- The cloud environment only allowed crypto-API hosts at first. Page fetches failed with DNS errors. After hosts were allowed, a bulk page-download script was blocked by the permission classifier, so round 1 used search summaries only.
- Result: facts come from search snippets, not full-page reads. Numbers below are the weakest links.
- No Roblox client here, so zero play-testing.

## Round 2 update
Full pages were read after the bulk fetch was approved (AllThingsHow x2, Bloxodes wiki, official Plant reference). Settled: 15 zones, release Nov 7, 2026,
Index 110 entries, Cosmic Seed $15T, mutation multipliers, garden starts at 21 slots, weekly Saturday events. See [[01-throw-a-seed-teardown]].

## Conflicts still open
| Topic | Conflict | Fix |
|---|---|---|
| Rainbow Seed | 10x vs 15x vs 1.5x best seed; pass missing from Bloxodes list | in-game description |
| Seed count | 10 tiers (AllThingsHow) vs 15 (Bloxodes) vs 19 (Bloxherald) | in-game shop |
| Golden Seed price | 200M vs 500M | in-game shop |
| Pull-up bar order | Wood, Obsidian, Diamond vs Ruby $400M, Sapphire $1.4B | in-game |
| Triple Hatch pass | egg hatching mentioned, no egg system documented | gameplay recording |
| Garden slot cap | 30 (one wiki) vs 26 reached in guide | in-game |
| Zones 11 to 14 | names not captured | other wiki pages |

## Missing facts (next rounds)
1. Full plant list with rarity, base odds, $/s (116 per one site).
2. Other mutations beyond Gold, Diamond, Emerald (any Ruby or special ones?).
3. Zone-by-zone luck bonus and distance thresholds.
4. Full pull-up bar ladder and XP per rep.
5. Offline income cap and formula.
6. UI layout: HUD, shop, Index (needs screenshots or recordings).
7. Audio and VFX per rarity (needs recordings).
8. Update history and event calendar (Discord).
9. CCU, visits, favorites history (Rotrends, Rolimons).
10. Sibling games: Throw a Friend for Monsters, Shred a Brainrot, Fling Things and People: full teardowns.

## Plan to reach "thousands" of notes
Realistic route: about 15 research rounds, each 100 to 200 atomic notes, one idea per note.
Rounds: (A) Throw a Seed full data, (B) 10 sibling games, (C) Roblox docs by service (UI, Lighting, Audio, Particles, Animation, Streaming),
(D) Luau patterns and anti-exploit, (E) economy math and curves, (F) VFX and audio recipes, (G) top-100 game teardowns, (H) UI kits and thumbnails.
Each note needs: source URL, confidence tag, date.

## What would help most from the user
- Screen recordings of Throw a Seed (first 10 minutes, a rare reveal, shop, Index) so Claude can break them down frame by frame.
- Permission to fetch full pages (allowed hosts are set; the bulk script was refused).

Related: [[00-HUB]], [[01-throw-a-seed-teardown]], [[05-ten-out-of-ten-rubric]]
