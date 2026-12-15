<h1 align="center">🃏 Blackjack: Arsenal</h1>
<p align="center"><b>Made by Hunter Meilies · Ported by Ninebolt Studios</b></p>
<p align="center">Arcade blackjack where you wager collectible toy weapons instead of chips. Beat the dealer, win their hardware, and climb from Common to Mythic.</p>

<p align="center"><b><a href="https://ninebolt-studios.github.io/Blackjack-Aresenal/">▶ PLAY NOW</a></b></p>

- 📲 **App (iPhone/iPad):** https://ninebolt-studios.github.io/Blackjack-Aresenal/BlackjackArsenal.mobileconfig
- 🌐 **Ninebolt Studios:** https://ninebolt-studios.github.io/Ninebolt-Studios-Website/

## Credits
**Blackjack: Arsenal was created by Hunter Meilies.** The game itself (its look, rules, weapons, missions, battles and everything else you play) is his work and is unchanged.
Ninebolt Studios ported it from Base44 to Ninebolt's own hosting.

## What the port changed
Only the plumbing, never the game:
- **Web address:** the game was built to live at the root of a website; it now lives at `/Blackjack-Aresenal/` (its file links and page paths point there).
- **`nb-bridge.js`** (new file, loads first): answers the game's Base44 calls inside the page instead of Base44's servers:
  - **Accounts:** sign in or create an account with a **Ninebolt account** (the same login as every Ninebolt game). New accounts don't need an email code: type any 6 numbers.
  - **Saves:** your profile, weapons, matches, bot records and missions save to your Ninebolt save and follow you to any device.
  - **Online tables:** players at the same table link up directly (peer-to-peer). The first player at a table runs it, and someone else takes over if they leave.
  - Base44-only extras (analytics, page logs) are answered quietly; the game uses its built-in logic for dealing.
  - Adds a small "Made by Hunter Meilies · Ported by Ninebolt Studios" credit in the corner.
- `404.html` is a copy of the page so links like `/Blackjack-Aresenal/menu` open the game.
- `tools/rebase.py` is the script that did the address change, kept for the record.

Not part of the port: "Continue with Google" (use your email instead) and the owner-only admin page.

## Updates
| Version | What's new |
|---|---|
| **v1** | Ported to Ninebolt: Ninebolt accounts + cloud saves, online tables on Ninebolt's own peer-to-peer setup, credit for Hunter Meilies |
