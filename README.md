# Exponential Idle Save Game Editor

Edit your save from the Android and iOS game [Exponential Idle](https://conicgames.github.io/exponentialidle/index.html), or let the editor work out the best use of your stars and students.

**Open the editor: <https://habjo.net/ExponentialIdle-SaveGameEditor/>**

## Why this version

This is a fork of the [original editor](https://github.com/UnknownCollections/ExponentialIdle-SaveGameEditor) by UnknownCollections, which was last updated in July 2021. The game has changed since then, so this version brings the editor up to date:

- **Works with newer saves.** It has been updated for save version 149. The original was made for versions up to 123.
- **Better star and student results.** Auto Stars counts the stars you get from achievements, and Auto Students takes the theory income research into account.
- **Theory simulation.** See which theory gives the most τ right now, how to set it up and when to publish.
- **Private and offline.** Auto Stars runs in your browser instead of sending your progress to another website.
- **Easier on phones.** Copying and pasting works on iPhone, and there is always a text box to fall back on.
- **Harder to lose track.** You can see which save is loaded and go back to the original.
- **Fewer edited marks.** Auto Stars and Auto Students no longer mark your save as edited.
- **Simpler code.** There is no build step, and the encryption code is readable instead of obfuscated.

## Before you start

- **Back up your save.** Keep a copy of the original somewhere safe, such as a notes app. There is no warranty for broken or lost saves.
- **You need an in-game purchase.** The editor only opens saves that have the Permanent Ad Reward or one of the donations, to support the game's developer.
- **Your save may get marked as edited.** This may keep you off the game's leaderboard. Auto Stars and Auto Students don't set the mark, but any other change does, and a mark that is already there is never removed.

## How to use it

1. In the game, open Settings, then Import/Export, and choose Export To Clipboard.
2. In the editor, tap **Paste**, or paste the save into the text box yourself.
3. Use a quick action, or change values in the sections below and tap **Save**.
4. Tap **Copy**, then import the save in the game.

The text box always holds the result of your last save or quick action. If your browser blocks the clipboard, copy the text from there. **Restore original** undoes everything since you loaded the save.

### Quick actions

| Button | What it does |
| --- | --- |
| +1 Offline Week | Moves the time you closed the game back by a week, so the game calculates a week of offline progress |
| Auto Stars | Spends your stars on the best permanent variable levels |
| Auto Students | Spends your free students on the best research |

Quick actions use the save in the text box, or the one in your clipboard if the box is empty. The line under the text box shows when the loaded save was made. After playing some more, paste your new save first, or you will be changing the old one.

### Theory simulation

After loading a save, open **Theory Simulation** to see which of your theories raises τ the fastest. Tap a theory for its milestones, what to buy and when to publish. **Idle** is for leaving it to auto-buy, **Active** for buying some upgrades by hand. It only shows advice and doesn't change your save. Expect the real game to be a few percent off.

### Privacy

Your save stays in your browser. All quick actions run there too, without an internet connection.

More questions are answered in the [FAQ](https://habjo.net/ExponentialIdle-SaveGameEditor/#/faq).

## Running it yourself

[Download the code](https://github.com/jorduino/ExponentialIdle-SaveGameEditor/archive/refs/heads/master.zip), extract it and open `docs/index.html`. You need Chrome or Edge 103, Firefox 113, Safari 16.4, or anything newer.

To open it on a phone in the same Wi-Fi network, run `python3 -m http.server 8080 --directory docs` and go to `http://<your computer's IP address>:8080`. Browsers block the clipboard on such addresses, so copy and paste by hand.

## Development

There is no build step. The `docs` folder is the website: edit a file and reload the page. GitHub Pages publishes what is on the `master` branch.

| File | Contents |
| --- | --- |
| `docs/index.html` | The page and the HTML templates of all components |
| `docs/css/style.css` | Changes to the theme |
| `docs/js/app.js` | The interface, using [Vue](https://vuejs.org) |
| `docs/js/save.js` | Loading and exporting saves, big numbers and theories |
| `docs/js/crypto.js` | Encryption and decryption |
| `docs/js/optimizers.js` | The quick actions |
| `docs/js/stars.js` | The calculation behind Auto Stars |
| `docs/js/theories.js` | The formulas and prices of theories 1 to 8 |
| `docs/js/simulate.js` | The calculation behind the theory simulation |
| `docs/js/translations.js` | Texts from the game, in 23 languages |
| `docs/vendor/` | Copies of Vue and the Bootswatch theme. The only change is that the theme no longer loads a font from Google |
| `tests/` | Tests for everything except the interface |

Run the tests with `npm test`. This needs a recent version of [Node.js](https://nodejs.org), but no `npm install`.

### Save format

A save is a JSON object, compressed with gzip, given a 4-byte length prefix, encrypted with DES and encoded as base64. Every value in the object is itself JSON text. The editor only replaces the values you change, so it keeps anything it doesn't recognize.

### Supporting a new version of the game

Saves from an unknown version still open, but show a warning. To support one:

1. Load a save from the new version, change something, and check that the game accepts the result.
2. Add its `SaveVersion` to `KNOWN_SAVE_VERSIONS` in `docs/js/save.js`.
3. Add the stars given by any new achievements to `ACHIEVEMENT_STARS` in `docs/js/optimizers.js`. Auto Stars and Auto Students need them to know your total.

## Problems

If something doesn't work, [open an issue](https://github.com/jorduino/ExponentialIdle-SaveGameEditor/issues) and include what you changed. Don't post your save publicly unless you're happy to share it.

## Credits

- [Exponential Idle](https://conicgames.github.io/exponentialidle/index.html) by Gilles-Philippe Paillé at Conic Games. Community: [Reddit](https://www.reddit.com/r/ExponentialIdle), [Discord](https://discord.gg/S9UheTC)
- [Original save game editor](https://github.com/UnknownCollections/ExponentialIdle-SaveGameEditor) by UnknownCollections
- Star optimizer formulas and [achievement rewards](https://exponential-idle.fandom.com/wiki/Achievements) from the [Exponential Idle Wiki](https://exponential-idle.fandom.com/wiki/Instructions), with results checked against the [star optimizer](https://github.com/1ekf/ExidleStars) by Eaux Tacous#1021
- [Student optimizer](https://github.com/Niedzielan/ExponentialIdleStudentOptimiser) formulas by Niedzielan, with Milla and AfuroZamurai
- Theory prices and starting values from the [theory simulator](https://exponential-developers.github.io/sim-3.0/) by XLII and the Exponential Developers, whose results were also used for comparison. None of its code is used
- Theory equations and strategies from the [Exponential Idle Guides](https://exponential-idle-guides.netlify.app/) and the [wiki](https://exponential-idle.fandom.com/wiki/Theories)

The [acknowledgments page](https://habjo.net/ExponentialIdle-SaveGameEditor/#/acknowledgments) also lists the authors of those guides and strategies, the game's translators and the open source software used.

## License

This project is in the public domain under the [Unlicense](LICENSE). The files in `docs/vendor/` are under the MIT license.
