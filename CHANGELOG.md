# Version 0.1.0

Initial one-way Heroes on Tap character importer for Foundry V14 and D&D 5e 6.1.2.

- Connect with a revocable, read-only Heroes account token.
- Import characters or refresh their linked Foundry actors from the Actors sidebar.
- Preserve current HP, available spell slots, currency, existing item quantities, and local items/effects.
- Preview item changes and download an actor backup before updates.

Requires the Heroes on Tap server update providing `/integrations/foundry/*` and **Connect Foundry**. Publishing this module does not deploy that server update.

Automated sync and packaging checks pass. Live Foundry-world verification is pending; the manifest deliberately does not claim verified compatibility. Spells and features inherit the Heroes exporter's current automation limitations. Test in a separate world first.
