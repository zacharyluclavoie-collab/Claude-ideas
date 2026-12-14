---
type: design-template
tags: [roblox, throw-genre, game-loop, design]
confidence: inference (built from [[01-throw-a-seed-teardown]] and sibling games; not play-tested)
updated: 2026-12-14
---
# "Throw a ..." genre playbook

Sibling games seen in trackers (CCU numbers are snapshots, trackers disagree): Throw a Friend for Monsters (Yeet Lab, listed
~5.1K players, rank #164, Nov 2026), Throwing Simulator (~5.1K), Throw A Friend (peak 3.3K), Fling Things and People (~31K, March 2026),
Shred a Brainrot (Do Little). The shared idea: **a skill-timed launch, a distance result, an idle payoff.**

## The six-part skeleton (every "Throw a X" should have all six)
1. **Stat grind** (train a muscle): small number goes up, visible bar, instant feedback. Throw a Seed: pull-ups.
2. **Skill moment** (timed tap or aim): 2 to 4 seconds, readable on a phone, forgiving window, perfect-zone reward.
3. **Travel spectacle** (camera follows the thrown thing): zones change color, sound and particles; each zone passed adds a visible luck tick.
4. **Reveal** (roll result): suspense beat of 0.5 to 1.5 s, rarity color, big sound for rare, shareable moment.
5. **Idle economy** (garden / base / pets): earns while offline; buying a better thrown item multiplies the loop.
6. **Collection** (Index): completion percent, mutation variants, "what am I missing" pull.

## Why it works (inference, tag it unverified in any final doc)
- Skill moment gives agency, so luck feels earned. Pure gacha feels cheap.
- Distance multiplies luck, so grinding stats feels like a straight path to rarer results.
- Offline income gives a reason to return (D1 retention). Index gives a reason to stay (D7).
- Every throw is a 10 to 20 second clip: good for TikTok and Shorts spread. See [[03-viral-and-retention-research]].

## Theme swap table (same engine, new skin)
| Skin | Thrown item | Result | Idle payoff |
|---|---|---|---|
| Seed | seed | plant | garden cash |
| Egg | egg | creature | farm pets |
| Gem | gem | crystal | mine income |
| Fish | bait | fish | aquarium |
| Brainrot | meme item | character | base income |
Keep the theme single and clear. Brand IP (named characters, logos) is off limits.

## Differentiators to beat the reference (ideas, untested)
- Perfect-timing streak bonus; visible luck number building during flight.
- Throw replays and a one-tap share clip.
- Daily quest with free luck, season track with free and paid lanes.
- Phone-first thumb zones; auto-throw as a QoL pass.
- Guaranteed pity luck after N dry throws (must be disclosed under [[04-platform-rules-and-tech]]).

Related: [[05-ten-out-of-ten-rubric]], [[06-one-prompt-build-recipe]], [[00-HUB]]
