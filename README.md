# Heroes on Tap for Foundry VTT

The module bundles themed artwork from Game-icons.net. The release archive includes artist credits and the license in `icons/CREDITS.md`. [Artwork credits](https://github.com/djplasmid/heroes-on-tap-foundry/blob/main/heroes-on-tap/icons/CREDITS.md).

Import and refresh characters from your self-hosted [Heroes on Tap](https://github.com/djplasmid/heroes-on-tap) server. Changes flow **only into Foundry**. No character edits are sent back to Heroes.

Targets **Foundry V14 (build 371)** and **D&D 5e 6.1.2**. Live verification inside Foundry is pending; this is an initial release for testing.

## Install

In Foundry Setup → Add-on Modules → Install Module, paste this into **Manifest URL**:

```text
https://github.com/djplasmid/heroes-on-tap-foundry/releases/latest/download/module.json
```

Install, then enable **Heroes on Tap** under Manage Modules in your world. Only the host installs the module; players connect their own accounts in that world. Future releases are available through Foundry's module update controls.

The Heroes server must also be updated to a version exposing `/integrations/foundry/*` and the **Connect Foundry** button. Installing this module does not update your server.

## Connect and import

1. In Heroes, choose **All characters → Connect Foundry**.
2. Enter the Foundry URL you use, create a token, and copy it. The token is shown once.
3. In Foundry's Actors sidebar, click **Heroes on Tap**. Enter your Heroes server URL and token.
4. Choose a character. After later changes in Heroes, select it again to refresh the linked actor.

To import several characters at once, choose a campaign under **Campaigns**. The preview lists which eligible characters will be created, updated, or skipped. A campaign DM can sync the full roster when their Foundry permissions allow it. The results list any failures. Before updates, Foundry downloads one JSON array containing the original actors. To restore one actor, save its entry as a separate JSON file and use that actor's Import Data command.

Select **Remember this connection on this browser** to keep the token when you close Foundry. Otherwise, the connection lasts for the tab session. Both options are scoped to the Foundry world and user. **Disconnect Heroes** clears the saved connection. Revoking the key in Heroes invalidates all copies. Characters are available only if you own them or are their campaign DM. Shared-key Heroes installations act as one shared host account.

Players need Foundry's Create Actor permission for their first import, and Owner permission to update an actor. A GM can instead import a campaign character and assign ownership to its player. No permission bypass or GM relay is used.

## Update behavior

Updates refresh build data and exported item definitions while preserving current/temporary HP, available spell slots, currency, existing quantities and equipment/attunement state, effects, ownership, and Foundry-only items. Imported items are matched by module flags, preserving their embedded IDs. Removed imported items are deleted after confirmation. A JSON backup downloads before changes begin.

Feature/spell/inventory identities use type, name, and duplicate occurrence. Renaming an item in Heroes is removal plus addition; reordering identical duplicates may change their matches. Existing manually imported JSON actors are not automatically linked. The first module import creates a new actor. Duplicate linked actors are rejected.

Updates are several document operations, not a transaction. If interrupted, some changes may have applied; retry or restore the downloaded JSON through Foundry's Import Data command. Avoid simultaneous imports into one actor from multiple clients.

This module reuses Heroes' exporter. Descriptive spells/features may still require manual Foundry automation configuration, and no advancement workflow is provided.

## Hosting

Use HTTPS for both applications; HTTP localhost is permitted for development. Tokens are tied to the Foundry origin (scheme, hostname, and port). Different player-facing hostnames need separate connections.

If a reverse proxy adds an Authelia forward-auth gate, route **only `/integrations/foundry/*`** directly to Heroes, preserving Authorization and Origin headers and OPTIONS requests. Heroes authenticates that path with its read-only token. Keep other paths protected. Built-in Heroes OIDC sign-in is independent of the token connection.

If another module replaces the Actors sidebar, a script macro can open the importer:

```js
game.modules.get('heroes-on-tap').api.open();
```

## Test in a world

Import a character with origins, a class, weapon, and spells. Spend HP and a slot; change gold and an item quantity; add a local item/effect. Change the build in Heroes, refresh twice, and verify the changed build, preserved play state, and absence of duplicates. Test item removal, species replacement, player permissions, and token revocation.

## Development and releases

Node.js 24+ and Python 3 are sufficient; no package dependencies are required.

```sh
npm test
npm run check
python3 build.py
```

`dist/module.json` and `dist/heroes-on-tap.zip` are the release assets. The ZIP contains the manifest at its root for Foundry's installer. Only explicitly listed module files and public documentation are packaged.

To release, update the version in `heroes-on-tap/module.json` and `package.json`, update the manifest's version-specific `download` URL, and edit `CHANGELOG.md`. Push to `main`. GitHub Actions tests and packages the module, creates a draft release with both assets, then publishes it as latest. Existing releases are not overwritten. A failed draft upload should be repaired or removed before retrying. Pull requests run checks without publishing.
