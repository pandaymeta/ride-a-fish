# Ride A Fish

A Decentraland SDK7 test scene by Pandaymeta Studio for Creator Success V0.

Ride a fish around a tropical island. Eat green food and smaller fish to grow, evade the Hammerhead and larger riders, then park at the dock. The Fish Index tracks discoveries, and signed-in players keep their discoveries, coins, and parked fish size across sessions.

## Play the sample

The test scene is open for public testing in **rideafish.dcl.eth**. [Play Ride A Fish](https://decentraland.org/jump?realm=rideafish.dcl.eth)

Press **E** near the NPC Guide for the tutorial, or beside your fish to board. Use **WASD** to swim and **Space** to jump. Press **E** at the dock to park your fish at its current size. Your fish size is saved after catches, docking, and leaving. If you're eaten, Rean offers a revival for 30% of your last fish size in coins, rounded up, or a free respawn at size 1.

On desktop, press **2** for the 25 m wide view. Right-click to toggle mouse look. Press **1** or **2** to ease back to the standard scroll-wheel camera.

To preview locally, open the project in Decentraland Creator Hub and choose **Play → Desktop Client**.

## Local island assets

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

## Audio credit

The tutorial quest pencil stroke uses the Rhythmic pencil scratching sound from ElevenLabs. [ElevenLabs Sound Effects](https://elevenlabs.io/sound-effects/scratch-paper)

[Game Design Document](design/gdd.md)
