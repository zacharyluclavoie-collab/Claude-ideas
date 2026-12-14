---
type: gaps
tags: [roblox, backlog, research-plan]
confidence: factual log of this session
updated: 2026-12-14
---
# Research backlog and gaps

## What blocked round 1
- The cloud environment only allowed crypto-API hosts at first. Page fetches failed with DNS errors. After hosts were allowed, a bulk page-download script was blocked by the permission classifier, so round 1 used search summaries only.
- Result: facts come from search snippets, not full-page reads. Numbers below are the weakest links.
- No Roblox client here, so zero play-testing.

## Conflicts to settle
| Topic | Conflict | Fix |
|---|---|---|
| Zone count | 15 (official listing) vs 20 or 21 (other wikis) | read official page and play |
| Rainbow Seed | 10x vs 15x vs 1.5x best seed | in-game description |
| Seed prices | Golden 200M vs 500M, Cosmic 5T vs 15T | in-game shop |
| Index size | 43 vs 110 vs 116 | in-game Index |
| Garden slots | 30 max (one wiki) | in-game |
| Release date | Nov 7, 2026 (one source) | Roblox page |

## Missing facts (next rounds)
1. Full plant list with rarity, base odds, $/s (116 per one site).
2. Mutation list with multipliers and odds.
3. Zone-by-zone luck bonus and distance thresholds.
4. Pull-up bar tiers, costs, training XP curve.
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
