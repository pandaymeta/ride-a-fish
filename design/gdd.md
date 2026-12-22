# Ride A Fish — Game Design Document

**Decentraland Creator Success Program · V0 delivery · 22 December 2026 delivery review**

| | |
|---|---|
| Experience | Ride A Fish |
| Studio | Pandaymeta Studio (Entenium) |
| Live World | [rideafish.dcl.eth](https://decentraland.org/jump/?realm=rideafish.dcl.eth) |
| Repository | [pandaymeta/ride-a-fish](https://github.com/pandaymeta/ride-a-fish) |
| Contact | @Entenium on Discord · pandaymetastudioph@gmail.com |
| Source baseline | 22 Dec 2026 deployed build verified against the live World; 23 Dec public source update `6347c9d` reconciled with the current Creator Hub code. The public source includes the latest boarding and combat refinements. |
| Status | V0 gameplay requirements attained per studio confirmation and Bay’s reported playtest sign-off. Handover materials are being prepared for administrative closure. |

## 0. Summary

Ride A Fish is a multiplayer fish-growth survival and collection game. Players ride their own fish around a tropical island, eat food and smaller fish to grow, evade predators and challenge rivals. They complete a Fish Index, earn in-game coins, unlock mounts and build their largest fish over repeated visits.

The title is a multiplayer successor to the team's award-winning Little Fish experience on The Sandbox. The focus of V0 is a complete, accessible ride–grow–collect–return loop and meaningful multiplayer encounters rather than a large world or complicated onboarding.

## 1. Player promise

Ride a fish. Eat to grow. Chase smaller fish and escape larger ones. Collect new species and return to grow your fish even bigger.

**Pillars:** visible growth, direct size-based competition, persistent collection and progression, and a lively ocean with shared hunts.

## 2. First minutes and how to play

- Find the Beach Guide or follow the arrow toward the dock. The welcome is optional; starting the ride also advances onboarding.
- Press E near your fish to ride; on desktop steer with WASD and jump with Space. Use the corresponding touch movement and interaction controls on mobile.
- The tutorial teaches six tasks through play: ride, eat food, eat a fish, collect a speed booster, collect a shield, return to the dock.
- Eat food and smaller fish; read the size labels to see which rivals or NPCs are safe to approach. Open the Fish Index to see discoveries and the featured-spawn timer.
- Enter the Danger Zone at size 100. Return to the dock to park and take a break. The starter is a Clownfish at size 1.

The first meaningful action is intended to happen quickly, without requiring players to read all dialogue. Exact time-to-first-action and completion metrics remain QA/analytics targets, not measured outcomes in this document.

## 3. Core gameplay loop

| Verb | Interaction and result | Design purpose |
|---|---|---|
| Board | Mount at a dock berth. New mounts begin at size 1. | Resume growth and begin a run. |
| Eat | Collect food and contact a smaller fish. Size grows as catches are awarded. | Immediate feedback and progression. |
| Chase | In the Danger Zone, pursue another rider who is strictly smaller. | Competitive multiplayer with meaningful risk. |
| Dodge | Avoid larger opponents, the roaming Hammerhead and Crown Marlin; jump or use boosts/shields. | Keep movement and risk decisions active. |
| Collect | Wild-fish catches add discoveries and records to the Fish Index; eligible catches award coins. | Give players collection goals that persist. |
| Park / return | Return to the dock and park; switch or buy mounts at the island shop. Signed-in players retain saved progress. | A natural stopping point and reason to return. |

### Areas and balance

The delivered V0 contains two stocked areas, Safe Zone and Danger Zone. The latter unlocks at size 100; PvP requires both riders to be in the Danger Zone. The server prevents entering locked water and resolves catches, growth, protection and rewards. Equal-size fish cannot eat each other. Parked or boarding fish do not participate in combat.

| Rarity | NPC size range in final source |
|---|---:|
| Common | 2–10 |
| Uncommon | 11–50 |
| Rare | 51–300 |
| Epic | 301–1,000 |
| Legendary | 1,001–10,000 |
| Mythic | 10,001–100,000 |
| Secret (Hammerhead) | Dynamic; configured starting size 100,000, cap 1,000,000 |

Food: 20 Safe Zone pickups at +1 growth, 76 Danger Zone pickups at +5. Two power-ups per kind in Safe Zone and eight per kind in Danger Zone. Shield lasts 30 seconds; speed booster lasts 20 seconds; pickups respawn after 10 seconds. Entry protection is 10 seconds. The Hammerhead roams, chases smaller riders and can flee larger riders. Its respawn is configured at five minutes; respawn mass can double, up to the cap.

The numbers above describe the final 22 December source; balance can change in later releases. The server caps wild NPCs at 54. Safe Zone tiers are stocked at 9 Common / 6 Uncommon / 1 Rare; Danger Zone spawn weights are 10% Common, 40% Uncommon, 36% Rare, 10% Epic and 4% Legendary.

### Defeat and persistence

A defeated player returns to the island. Rean offers a free size-1 respawn or a coin-funded restoration of the previous size for 30% of that size, rounded up. Coins and completed discoveries remain. The source checkpoints growth after catches, persists on docking and leaving (including undocked departure), and saves tutorial steps, collection counts/largest finds, best size, and owned mounts/individual mount sizes for signed-in players. A guest/local preview has temporary progress. Failed storage loads should preserve existing records instead of overwriting them.

## 4. Why players return

- **Fish Index:** 25 collectible species, plus the starter Clownfish (26 Book entries total). Collections retain discoveries and catch records.
- **Hourly fish rotations:** common through legendary species have featured UTC spawn windows; the Index shows the schedule. Other fish can still appear outside their peak, depending on rarity.
- **Mount shop:** free starter and six coin-purchasable mounts, each with its own saved size. Players spend earned coins and can equip mounts at the dock. No real-money purchases are described here.
- **Global best-size leaderboard:** the source exposes top 20 global best sizes and a compact online ranking (top 3, plus placement context when appropriate). Public leaderboard rows show names and sizes, not wallet addresses.
- **Mythic Hunt:** Crown Marlin is a timed, shared encounter in the Danger Zone. The source schedules 15-minute hunt windows at the hour and half-hour, with a one-minute warning, a random size of 10,001–100,000 and a strict larger-than catch rule. One successful catch records the discovery and awards the full fish size in growth and ten times the fish size in coins; the hunt ends once caught or when the timer expires. The advertised daily promotional gathering hours are separate from the internal spawn-window configuration. Check the current event listing for times.

Progression creates a reason to come back: grow a mount, complete missing Index entries, unlock another mount, improve the best-size record or join a shared hunt.

## 5. Multiplayer and social design

Riders share the ocean and can see who is bigger. Smaller riders can evade larger ones with movement, jumping and power-ups; the size threshold for the Danger Zone protects the first steps of the experience. The island/dock brings players together before another run. Solo players can still feed, collect and chase NPCs. The initial multiplayer target was 2–4 participants; configured boarding has 20 berth locations in the delivered source, which is not a measured capacity claim.

The authoritative server controls arena state, growth, pickups, catch arbitration, save data and leaderboard scores. Clients handle input, presentation, audio, animation and HUD. Rejoining needs to restore the correct mount and progress without leaving stale rider state. The preview uses temporary saves, so persistent save/rejoin checks require a controlled signed-in test in the intended environment.

## 6. Mobile-first design

The core ride, eat, chase, dodge and dock loop uses the client movement and interaction controls. Short prompts, a clear fish-size display and the fish collection UI are intended to leave touch movement accessible. The delivered source includes mobile-specific asset fallbacks and a desktop camera toggle (2 = 25 m view; 1 or 2 restores scroll-wheel behavior; right-click toggles mouse look). Desktop controls do not establish mobile parity.

Performance targets from the original GDD: 60 FPS desktop / 30 FPS mobile. These are targets only. The final device, multiplayer load and save/rejoin test results should be verified against the actual V0 release.

## 7. World, look and story

A bright tropical island, dock and surrounding ocean. The guide introduces the fish-riding adventure. Clear rarity colors, water effects, visible size numbers and sound cues communicate growth, pickups, catches and threats. Players choose when to explore the Danger Zone or return to the island. Art direction is colorful and approachable, with large, readable visual cues.

## 8. Audience and comparisons

For survival, collection and social competition players, solo or with friends. The original Little Fish provided a simpler eating-and-growing experience; Ride A Fish adds direct avatar riding, persistent mounts and multiplayer encounters. It is not a linear story or equal-power PvP arena.

## 9. V0 delivery and next-stage scope

The final 22 December local source includes the core island and two-zone loop, tutorial, NPC species/rarities, power-ups, PvP, Hammerhead, Crown Marlin hunt, hourly rotation, Index, coin-funded revival, mount shop and leaderboard. These supersede the November application draft's proposed-only descriptions. The 22 December local production bundle matched the public deployed bundle by SHA-256. The 23 December handover source is based on the newer public development commit; local Creator Hub source was compared with that branch. Licensed source assets remain local, and detailed performance QA is separate.

Future-stage work is separate: any further zones, additional species, rebalance, mobile device coverage, capacity/load tuning, social retention experiments, and new event variations require a new agreement and verification. No unapproved future dates or funding commitments are implied.

## 10. Technical and QA reference

- SDK7 / TypeScript; entry point `src/index.ts`.
- Server gameplay and persistence in `src/server/`, client effects/input in `src/client/`, shared configuration/protocol in `src/shared/`, UI in `src/ui/`.
- Source-of-truth rules: `config.ts`, `oceanAreas.ts`, `areaBalance.ts`, `fishRarity.ts`, `mythic.ts`, `fishRotation.ts`, `powerups.ts`, `shark.ts`, `revival.ts`, `leaderboard.ts`.
- Build and licensed asset setup: [README](../README.md), [local asset manifest](local-assets.txt).
- Verify the final public branch, new-player tutorial, both zones, equal-size/entry-shield/PvP outcomes, Marlin catch and expiry, purchases/revival, two-player late join and reconnect, signed-in persistence, and mobile UI/performance. Bay's reported playtest sign-off is distinct from these detailed engineering checks.
- Review title/IP and public redistribution permissions before declaring compliance; licensed third-party models and textures must not be redistributed where prohibited.

## 11. Final 22 December refinements

Contact uses shared fish geometry and hit regions, rather than the older distance-only rule; server-authoritative catch state synchronizes urgent changes. Docking/boarding reach and landing acknowledgement were refined, and the rider camera and visual feedback updated. Revival is now 30% of last size in coins; Mythic rewards are 10 times catch mass in coins. The actual World is rideafish.dcl.eth; an unused older realm constant remains in source and was retained to preserve the delivered build.

## 12. V0 scope completion against the agreed GDD

**Scope baseline:** Ride A Fish GDD & V0 Scope, 8 November draft with the 3 December V0 scope addition and the 2 December playtest changes in Section 9. The studio confirmed on 23 December that the original V0 requirements were attained; Bay's 22 December message notes the playtest sign-off and lists the remaining handover materials. The original shared GDD is preserved separately. This is a delivered-state reconciliation, not a change to the agreed milestones.

The agreed V0 covers a new player's independent first ride; the ride, eat, chase/dodge and dock loop; save/rejoin; Safe and Danger Zones; four sample Fish Index entries, the Danger Zone Hammerhead and powerups; solo and small multiplayer sessions. All eight agreed checklist items are marked complete on the studio's confirmation and playtest sign-off. The evidence below describes delivered implementation; it is not a claim that an independent benchmark of time-to-board, network load, or device FPS was conducted during this documentation review.

| Original sign-off criterion (Section 9) | Delivered implementation and completion |
|---|---|
| First 10 seconds: clear Ride prompt; unaided boarding without prolonged queue | **Complete.** Guide and dock path/red arrow, E/Ride prompt, immediate onboarding and distinct boarding positions. Boarding reach and reservations were refined after playtest. |
| First minute: smooth steering, eat/grow; size and threats understood without verbal coaching | **Complete.** Movement, jump, displayed size, tutorial and growth feedback; refined camera, fish-contact geometry and water effects. |
| Core loop: smaller NPC catch, larger predator, rival chase/escape, dock and save | **Complete.** Server-authoritative catches, strict larger-than rule, Hammerhead in Danger Zone, PvP between Danger Zone riders and dock parking. |
| Persistence: docking and rejoin retain size and Index; loss and undocked exits follow gameplay rules | **Complete.** Persistent per-mount size, discoveries, coins, tutorial and best-size checkpoints. Delivered recovery is more forgiving than the original draft: undocked departure now saves the rider's current mass, and defeat offers a free size-1 restart or revival at 30% of last size in coins. This is an implementation improvement to record, not the old reset rule. |
| Fair recovery: new or defeated riders can restart and rebuild in populated sessions | **Complete.** Safe Zone for early growth, Danger Zone at size 100, no PvP outside Danger Zone, 10-second entry protection and recovery options. |
| Powerups: recognizable shield and noticeable speed boost | **Complete.** Shield and chili speed-booster models, icons, pickup feedback and timers (30-second shield / 20-second boost). |
| Solo and multiplayer: complete loop with 2-4 players, no blocking queues or major control/growth issues | **Complete.** Solo NPC gameplay plus shared rider movement, boarding, authoritative growth, catches, respawn and docking; studio/playtest confirmation. No independent 20-player capacity or FPS measurement is claimed. |
| Content: original fish designs and dock NPC with a recognizable purpose | **Complete per studio confirmation and playtest sign-off.** Updated fish catalogue and NPC Guide/Rean with tutorial, docking and recovery roles. Public redistribution permission for third-party source assets is a separate handover/license checklist item. |

### Scope exceeded, without expanding the accepted V0 requirements

The December 22 delivery also already contains several items originally scheduled for V1: the expanded Fish Index (25 collectible species plus starter), seven mounts and coin shop, online and global size rankings, UTC fish rotations, and the Crown Marlin Mythic Hunt. These are early-delivered additions; they do not create new V0 acceptance requirements or imply the entire proposed V1 milestone is complete. V1's remaining scope, including friend-based spawn bonuses, measured 20-player load/device testing and further tuning, remains subject to agreement. Rebirth, trading, formal crews, additional islands/deep-water regions, and full battle royale are not V0 requirements.

**Delivery conclusion:** V0 gameplay scope is complete per studio confirmation and the Foundation's reported playtest sign-off. The remaining steps are the handover: final public repository and permitted assets, delivered-state GDD/docs, thumbnail/description and optional footage. The reviewed Windows source reproduced the 22 December deployed bundle byte for byte; no new deployment is necessary solely to document the sign-off.
