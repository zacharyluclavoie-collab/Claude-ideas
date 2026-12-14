---
type: research
tags: [roblox, retention, discovery, virality, grow-a-garden, steal-a-brainrot]
confidence: research finding (trade press, Roblox docs; peaks differ by source)
updated: 2026-12-14
---
# Viral and retention research

## Roblox's own guidance (official docs)
- D1 retention = share of new players who return the next day. D7 = share who return on day 8.
- D1 depends on the core loop, first-time experience and performance. Roblox says to get players into the fun in about 5 minutes or less.
- D7 depends on the progression system.
- Benchmarks in the dashboard are for your reference only. They are not a ranking signal.
- New players (first 30 days) can get extra tutorials, tooltips and simpler content.
- Source: https://create.roblox.com/docs/en-us/production/analytics/retention

## Discovery (official)
- Home "Recommended for You" has two stages: retrieval, then ranking. Signals include engagement, retention, monetization.
- Signals are per-user averages, so a small engaged game is not punished.
- Users brought by ads, friends, search or social media are NOT counted in ranking signals.
- A June 2026 Roblox post says the updated algorithm surfaces games that retain players over time.
- Source: https://create.roblox.com/docs/discovery.md and https://about.roblox.com/newsroom/2026/06/optimizing-discovery-great-games-reach-millions-players-roblox
- Gap: no official word on how icon, thumbnail or click-through rate is weighted.

## Third-party benchmark
GameAnalytics 2025 Roblox report: short-session games (0 to 6 min) struggle, D1 below 10%. Double-digit D1 is typical when sessions run 19+ minutes.
Source: https://www.gameanalytics.com/cn/reports/2025-roblox-report. No D7 number found.

## Virality case studies (peaks differ by source; treat as rough)
| Game | Reported peak CCU | Loop | Spread engine |
|---|---|---|---|
| Grow a Garden | ~21.9M (July 2025) | plant, wait, harvest, rotating seed shop | constant updates, events, shareable moments |
| Steal a Brainrot | ~25.4M (another source says 24M) | buy, earn, steal or be stolen from | clips of stealing, meme characters, short-form video |
Takeaway: virality sets the peak; retention (steady updates) sets the landing. Grow a Garden held better than Steal a Brainrot after peak (one analysis).
Critique to avoid: perks that require real money to progress, aimed at kids. Keep free progression meaningful.
Sources: https://freesystems.substack.com/p/the-algorithm-behind-steal-a-brainrot , https://www.gamesradar.com/games/mmo/with-21-million-concurrent-players-roblox-hit-grow-a-garden-is-bigger-than-half-of-steam-combined-but-players-are-already-flooding-another-far-weirder-competitor

## Rules for Claude from this note
1. First 5 minutes: throw once within 30 seconds of spawn, see a reveal within 60 seconds, earn first idle cash within 3 minutes.
2. Build the D1 hook (offline income, daily reward) before D7 content (Index, seasons).
3. Plan an update cadence in the brief: events and new zones keep the game alive after the spike.
4. Design every core moment to be a clip (distance counter, rarity banner, shareable stat).

Related: [[02-throw-genre-playbook]], [[05-ten-out-of-ten-rubric]], [[07-research-backlog-and-gaps]], [[00-HUB]]
