---
type: rubric
tags: [roblox, qa, scoring, quality]
confidence: inference (our own standard, built from the research notes)
updated: 2026-12-14
---
# 10/10 rubric (100 points, divide by 10)

A build is "10/10" only at 95+ AND no red flag below. Score honestly. Anything not tested scores 0 for that line.

| # | Area | Pts | Pass means |
|---|---|---|---|
| 1 | Core loop works end to end | 15 | train, throw, travel, reveal, place, earn, buy, repeat with no dead ends |
| 2 | First 5 minutes | 10 | first throw under 30 s, first reveal under 60 s, first idle cash under 3 min ([[03-viral-and-retention-research]]) |
| 3 | Feel / juice | 10 | timed tap has feedback, camera follow, sound on every action, rare reveal is a moment |
| 4 | Look | 10 | one art style, palette, lighting set, no default grey Plastic |
| 5 | Phone UI | 10 | safe insets, readable text, thumb reach, tested at phone size |
| 6 | Economy and progression | 10 | smooth cost curve, visible next goal, offline income capped sensibly |
| 7 | Retention hooks | 8 | daily reward, quests, Index, event slot |
| 8 | Monetization fairness | 7 | passes add and never block, odds disclosed incl. live luck ([[04-platform-rules-and-tech]]) |
| 9 | Data safety | 5 | session lock or ProfileStore, save on leave and timer, tested rejoin |
| 10 | Performance | 5 | 60 FPS desktop, stable on phone, no per-frame waste |

## Red flags (cap score at 6/10 until fixed)
- Client decides rewards or odds. Any remote without server validation.
- Odds hidden for luck potions or random rolls.
- Data not saved or no session lock.
- Not seen on a phone-size view.
- Copied brand IP or assets.
- Claims of "tested" without a Studio run.

## Honest report template
Built: ... Tested in Studio: ... NOT tested: ... Score per row with one line of proof each. Next fix: ...

Related: [[01-throw-a-seed-teardown]], [[06-one-prompt-build-recipe]], [[00-HUB]]
