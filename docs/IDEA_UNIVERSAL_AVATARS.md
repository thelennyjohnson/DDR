# Business idea: universal, owned 3D characters (owner, 17 Dec 2026)

**Idea:** Bitmoji-style character picking that works in any game or app, not just Snap. Characters behave like skins the player owns and can port anywhere. A developer adds one picker and gets a ready-to-animate 3D character.

## What exists today (checked 17 Dec 2026)
- Ready Player Me (the main cross-game avatar API) shut down its public service on 31 Jan 2026 after Netflix bought it. Avatar SDK (a competitor) says Union Avatars has also closed. Treat that claim as unconfirmed.
- MetaPerson by Avatar SDK: selfie to 3D avatar, GLB export, Cloud API. Commercial, so we would pay and depend on it.
- Open Source Avatars (ToxSam): a free registry of VRM avatars with a JSON API on GitHub. Licenses differ per collection (CC0, or CC-BY which needs credit). Only some are suitable.
- VRM is an open humanoid standard that loads in three.js, Unity and Unreal.
- Bitmoji: Snap only.

## The gap
No open service gives developers a picker plus API plus real ownership and portability, and the two biggest closed. A new one must keep avatars usable even if the company disappears (open formats, user-held files).

## Possible model
Hosted picker/embed + API returning VRM/GLB. Developers pay by monthly users; creators sell skins with a revenue share; free CC0 starter set.

## Risks
Both leaders closed, so the business is hard. Licenses and moderation of user-made characters need care. Worth testing inside our own game first.

## For DDR
Plan E: load CC0 VRM characters in three.js, move their bones from our pose data, let players pick. Check each avatar's license first. Web only; Snap uses Bitmoji.
