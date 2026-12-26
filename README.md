# Exponential Idle Save Game Editor

Save game editor for the Android and iOS game Exponential Idle.

## Running the Editor

- **Access the live version directly:**
<https://habjo.net/ExponentialIdle-SaveGameEditor/>

- **Download and run offline in browser:**
<https://github.com/jorduino/ExponentialIdle-SaveGameEditor/archive/refs/heads/master.zip>

1. Extract `master.zip` to folder
2. Open `docs/index.html` in a modern, ever-green web browser
  
## Development

There is no build step. `docs/` is the website: edit a file, reload the page, and push to publish it.

- `docs/index.html`: the page, including the HTML templates of all components
- `docs/js/app.js`: the interface, using [Vue](https://vuejs.org)
- `docs/js/save.js`: loading and exporting saves, big numbers and theories
- `docs/js/crypto.js`: encryption and decryption
- `docs/js/optimizers.js`: the quick actions and optimizers
- `docs/js/translations.js`: texts from the game
- `docs/vendor/`: unmodified copies of Vue and the Bootswatch "Superhero" theme for Bootstrap

Run the tests with `npm test`. They need a recent version of [Node.js](https://nodejs.org), but nothing has to be installed.

### Supporting a new version of the game

A save is a list of keys, and keys this editor doesn't know are kept and shown under `Raw Data`. After checking that a save
from the new version works, add its `SaveVersion` to `KNOWN_SAVE_VERSIONS` in `docs/js/save.js`.

## FAQ

### Why did you create this?

I was curious how the game worked internally. So I decided to make this app a by-product of that information.

### Why do you require an in-game purchase to use this app?

Initially, I didn't have this in place. However, I realized that this app can give you the advantages of one of the in-game purchases (Permanent Ad Reward). This means the app could lessen the game creator's monetary support. So, I either had to kill this project or implement the purchase requirement.

### How are the save games encrypted?

The game compresses the save with gzip and encrypts it with DES. The code is in `docs/js/crypto.js`. It used to be obfuscated, but it no longer is.

### Why did you make this open-source at all?

It is my deepest hope that someone can use any or all of this code to learn something new.

### Where did the translations come from?

The game has a beautiful language mechanism and a fantastic team of translators. Where possible, I tried to use game keywords so that this app could be automatically translated, even at a small cost of clarity.

### I am one of the authors of one of the translations. Unfortunately, I do not want you to use my work. Can you remove it?

Send a pull request with the `docs/js/translations.js` file edited and proof that you are its author to remove your work.

### If I load and export a save without changing anything, the save data string changes. Why?

Your data stays the same, but the save is marked as edited and is compressed again, which changes the text.

### The app doesn't work

Make an issue in this app's GitHub repo following the proper issue guidelines.

### The app corrupted my save

As noted on the main page, this app is not responsible for any broken save. Therefore, make a backup of your save first.

### The app froze my phone

This can happen if the game attempts to load an invalid save. If this happens, please make an issue in this app's GitHub repo and include what you changed.

### What are some practical, non-cheaty things you can do?

- Automatically update your permanent star levels and students without having to enter each value into the game manually.
- Recover your game if you lost it and don't want to start over.
- See more accurate numbers that get truncated in game for space-saving reasons.
- Edit long auto-prestige and auto-supremacy formulas easier.
- Test different game play methods quickly to find optimal speed running strategies.

### What are some practical, kinda-cheaty things you can do?

- Change the current in-game time to speed through offline progress (maximum 1 week at a time).
- Change the automation rate to be much faster than what the star bonus reward gives you. Careful, you might lag your game!
- Unlock the minigames early because you fucking love minigames.
- Unlock auto-buy for Theories you haven't even unlocked yet; skip the initial grind!
- Change the default acceleration rate to act like you're always holding the acceleration button.

### What's the Raw Data section?

This is all the data from the save game in its *(mostly)* raw form. Editing values in other sections will update the Raw Data section as well, sometimes in multiple places. Be careful editing directly in this area as there are fewer checks for invalid inputs.

### I changed some things, but they didn't affect the game at all. What things can you not do?

Some items require something to be changed in multiple places in `Raw Data`. If you're directly editing in `Raw Data` you may need to edit things in multiple places.

There are also some things in the save game that the game will not load when doing an import from paste:

- Any of the items in `Raw Data > Option`
- Any of the items in `Raw Data > Rewards`
- Any of the items in `Raw Data > Session` that relate to purchases or asks
- `Raw Data > Session > HasGoneBackwardInTime`
- Any of the items in `Raw Data > Statistics` that relate to installation time

### What about other games?

If the game works similarly (import/export of save games), and the game is interesting, email me.

## License

```plaintext
This is free and unencumbered software released into the public domain.

Anyone is free to copy, modify, publish, use, compile, sell, or
distribute this software, either in source code form or as a compiled
binary, for any purpose, commercial or non-commercial, and by any
means.

In jurisdictions that recognize copyright laws, the author or authors
of this software dedicate any and all copyright interest in the
software to the public domain. We make this dedication for the benefit
of the public at large and to the detriment of our heirs and
successors. We intend this dedication to be an overt act of
relinquishment in perpetuity of all present and future rights to this
software under copyright law.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR
OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,
ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.

For more information, please refer to https://unlicense.org/
```

## Acknowledgements

### Exponential Idle game by `Gilles-Philippe Paillé @ Conic Games`

- Download and play the game at: <https://conicgames.github.io/exponentialidle/index.html>
- Reddit Community: <https://www.reddit.com/r/ExponentialIdle>
- Discord Community: <https://discord.gg/S9UheTC>

### Original Exponential Idle Save Game Editor by `UnknownCollections`

<https://github.com/UnknownCollections/ExponentialIdle-SaveGameEditor>

### Find the full attributions and acknowledgements

<https://jorduino.github.io/ExponentialIdle-SaveGameEditor/#/acknowledgments>
