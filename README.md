# Oathline

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ombobsss/makefun-oathline-2026/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ombobsss/makefun-oathline-2026/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github)

A turn-based tactics game for make.fun's "Make the best
turn-based tactics game" bounty, entered at
https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

Four banner-knights cross the salt flats to bring down Chief
Varg. Their whole doctrine is one golden rule: allies who stand
shoulder to shoulder are linked by an **oathline** - their
attacks deal +2 damage and hits on them land 2 softer. Break
formation to chase a kill and the oath breaks with it.

![Oathline gameplay](screenshots/1-cover.jpg)

## The idea

Most tactics games reward spreading out. Oathline rewards the
shield-wall. Every decision is a tension between reach and
togetherness: the lancer wants to dart ahead, the arbalest
wants the mesa top, the mender wants to stay close enough to
heal - and the oathline pays you, in damage dealt and damage
denied, for keeping the line unbroken while you do it. The
raiders swear the same oath in their pack, so pulling one
raider away from its packmates is a tactic in itself.

## How it plays

- **Activations in speed order.** Units act one at a time,
  fastest first, knights and raiders interleaved. The turn
  order strip along the bottom always shows who acts next.
- **Move, then strike.** Blue tiles are the move reach (brush
  and mesa tops cost 2), red corner brackets mark raiders in
  weapon range, and hovering any raider shows the full honest
  preview before you commit: damage, hit chance, brush cover,
  mesa-top bonus, oathline modifiers, lethality, and the
  counterattack a surviving melee defender will make.
- **Four knights, four abilities.** Bram the Vanguard raises a
  Shieldwall over his oath-neighbours; Sella the Lancer drives
  a Piercing Line through a rank of raiders; Ivo the Arbalest
  rains a Bolt Volley on a 3x3 patch (friendly fire is real);
  Tamsin the Mender heals and cleanses burn and poison.
- **Terrain that changes the plan.** Brush gives cover
  (-15% to be hit), mesa tops give ranged units +1 range and
  +10% hit, boulders block sight and movement, and brine
  pools can only be crossed by the plank bridge. A Threat
  overlay paints every tile the raiders could strike next.
- **A campaign that ends.** Three battles - the Salt Flats,
  a road choice between the Broken Aqueduct and the elite
  Dune Ambush, then Chief Varg's Mesa. Draft one of three
  boons after each victory (a gilded oath, aegis banners,
  swift sandals...), choose the road on the map, and carry
  your wounds with you: HP persists between battles and
  fallen knights stay fallen.
- **Raiders that think.** The enemy AI scores every tile it
  can reach: expected damage, kills, cover, high ground,
  pack-oath adjacency, and fear of the knights' answering
  threat. Hexers poison, archers volley clustered knights,
  and the chief bellows a warcry that shields his guard.

Controls: mouse to move and strike; arrow keys or WASD plus
Enter also work, A for attack mode, Q for the ability, Space
to wait, T for the threat overlay, H for help, M to mute.
Sound is synthesized with WebAudio; there are no assets and
no network requests.

## Running it

Serve `game/` with any static server, or open
`game/index.html` in desktop Chrome. Add `?seed=N` for a
different run of hit rolls and boon drafts, and
`?shot=cover|ability|map` for the staged screenshot states
declared in `shots.json`.

The entry program is `main.ts` (Node 22, standard library
only). It copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the vendored make.fun
library:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html`, `game/styles.css` - the page shell
- `game/src/data.js` - classes, terrain, campaign maps, boons
- `game/src/rules.js` - movement reach, line of sight, the
  oathline, damage previews, ability targeting, threat tiles
- `game/src/ai.js` - raider activation planning
- `game/src/render.js` - every screen on one canvas, including
  unit silhouettes, overlays, the preview panel and turn strip
- `game/src/main.js` - campaign flow, activations, combat
  resolution, animation and input
- `game/src/shots.js` - the staged screenshot states
- `game/src/audio.js`, `game/src/rng.js` - synthesized sound
  and the seeded random stream
- `vendor/makefun-game.ts` - the kit library, unchanged
- `screenshots/` - three real renders: mid-battle cover with a
  lethal preview, a Bolt Volley footprint at the aqueduct, and
  the campaign road map

## License

MIT, see `LICENSE`.
