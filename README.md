# Ride A Fish

A multiplayer Decentraland SDK7 scene by Pandaymeta Studio for Creator Success V0.

Ride a fish around a tropical island. Eat green food and smaller fish to grow, evade the Hammerhead and larger riders, then park at the dock. The Fish Index tracks discoveries, and signed-in players keep their discoveries, coins, and per-mount saved fish size across sessions.

## Play Ride A Fish

The public World is **rideafish.dcl.eth**. [Play Ride A Fish](https://decentraland.org/jump?realm=rideafish.dcl.eth)

Press **E** near the NPC Guide for the tutorial, or beside your fish to board. Use **WASD** to swim and **Space** to jump. Press **E** at the dock to park your fish at its current size. Your fish size is saved after catches, docking, and leaving. If you're eaten, Rean offers a revival for 30% of your last fish size in coins, rounded up, or a free respawn at size 1.

On desktop, press **2** for the 25 m wide view. Right-click to toggle mouse look. Press **1** or **2** to ease back to the standard scroll-wheel camera.

To preview locally, open the project in Decentraland Creator Hub and choose **Play → Desktop Client**.

## V0 features

- Guided first ride, fish growth, Safe Zone and size-100 Danger Zone, with size-based multiplayer combat in the latter.
- Fish Index, hourly species rotations, the Hammerhead and timed Crown Marlin Hunt.
- In-game coins, shield and speed boost pickups, mount shop, revival, and online / global size rankings.
- Signed-in persistent progression. Local preview uses temporary save data.

## Project map

- `src/index.ts`: SDK7 entry point.
- `src/server/`: authoritative arena, player progress, shop, ranking and spawn logic.
- `src/client/` and `src/ui/`: gameplay presentation, interactions, HUD, tutorial, camera and collection panels.
- `src/shared/`: common rules, configuration and messages.
- `scene.json`: World metadata and scene permissions.
- `assets/`: distributable scene assets; see the manifest below for local-only assets.
- [Game Design Document](design/gdd.md): V0 scope and mechanics.

## Local asset setup

The island’s licensed models and textures are supplied locally. Before previewing or deploying, copy the files listed in the [local asset manifest](design/local-assets.txt) from your Ride A Fish Creator Hub project.

On Windows, run this from the repo root and enter the path to your Creator Hub scene folder.

```powershell
$scene = Read-Host "Creator Hub scene folder"
foreach ($file in Get-Content -LiteralPath "design/local-assets.txt") {
    $source = Join-Path $scene $file
    if (!(Test-Path -LiteralPath $source -PathType Leaf)) { throw "Missing local asset $file" }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $file) | Out-Null
    Copy-Item -LiteralPath $source -Destination $file
}
```

## Build

Use Node.js 18 or newer.

```sh
npm ci
npm run build
```

To preview, use `npm run start` or Creator Hub's Play → Desktop Client after restoring authorized local assets. The deployment script (`npm run deploy`) publishes changes; only use it intentionally after checking the correct World and final build.

For a local multiplayer QA pass, preview twice with distinct test identities; verify that boarding, swimming, catches, docking and rejoining stay consistent. Preview saves are temporary. Verify persistent progression separately with authorized signed-in testing; do not use the live world for destructive tests.

Never commit credentials, .env files, wallet keys, private logs, temporary build output, or third-party assets without redistribution permission. If an asset cannot be publicly shared, keep its manifest/setup instructions current and agree an authorized access route with the Creator Success team.

## Audio credit

The tutorial quest pencil stroke uses the Rhythmic pencil scratching sound from ElevenLabs. [ElevenLabs Sound Effects](https://elevenlabs.io/sound-effects/scratch-paper)

[Game Design Document](design/gdd.md)

## V0 release reference

The 22 December Creator Hub production bundle was compared byte-for-byte by SHA-256 to the public 22 December 2026 deployment. This handover incorporates the later 23 December public source update (6347c9d), with current source compared to the local Creator Hub scene. Live entity: bafkreibuvt2cxy2tbyqit6hpzrav5vdpng2jfm5lbr3425bjuxalvfmwoi. SHA-256: 435d53dd567e814f4ea59e781a8378c0ae7980da3e98f3e9537930ff89ffc42a. For bug reproduction the Foundation can use the live scene, or obtain the raw local assets under an authorized license/access arrangement. Do not download/repost third-party files merely because they were deployed.

## Agreed V0 scope

All eight original acceptance criteria are complete per studio confirmation and the reported playtest sign-off. The [V0 acceptance reconciliation](design/gdd.md#12-v0-scope-completion-against-the-agreed-gdd) maps each criterion to delivered behavior and distinguishes the early-delivered V1 features from the agreed V0 scope.
