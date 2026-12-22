# Beat Flash for Spotify (Spicetify)

![Beat Flash](previews/beatFlash.png)

A glowing edge around the screen that flashes on the beat of the current song, in the colours of the album cover. On loud bars a wave of light runs in from the edge.

If you like Beat Flash, a star on this page helps other people find it. Ideas and bugs: open an [issue](../../issues).


Open it:
- Click the Beat Flash button in the Spotify bar.
- Press Ctrl+Alt+B to open or close the settings panel.

Main settings:
- Active, and what happens when Spotify is not in front: saver mode (30 fps), full speed, or off.
- Mode: Bar hammer, Every beat equal, Bars only.
- Color: Cover palette, Cover average (vivid or exact), Rainbow.
- Strength, glow width, base glow, timing.
- Drops hit harder. Bar punch (full screen). Light wave on loud bars.
- Buttons: Test flash, Reset.

## Install

Marketplace: open the Spicetify Marketplace in Spotify, search for "Beat Flash" and click Install.

Manual:
1. Copy `beatFlash.js` to `%appdata%\spicetify\Extensions`.
2. Run `spicetify config extensions beatFlash.js`.
3. Run `spicetify apply`.

## Performance

When Spotify is not the focused window (for example on a second screen while you play), it keeps running in a saver mode at 30 frames per second, so games keep most of their frame time. It only stops while Spotify is minimised or fully hidden.

## Privacy

- Beat Flash sends nothing anywhere. It only reads Spotify's own song analysis.
- Cover images load from Spotify's CDN.
- Settings stay in Spotify's localStorage.
- No analytics. No accounts.

## Photosensitivity warning

Beat Flash flashes the screen on the beat, and Bar punch flashes the full screen. This can be a risk for people with photosensitive epilepsy. Lower Strength or turn off Bar punch. Turn the extension off if you feel unwell.

## More extensions by gergiooooo

They work well together:

- [Live DJ](https://github.com/gergiooooo/spicetify-live-dj): An animated DJ stage for Spotify: beat-synced lights, album-colour walls, lyrics, smooth transitions and an optional announcer (system voice).
- [Car Radio](https://github.com/gergiooooo/spicetify-car-radio): A retro car radio for Spotify with a dot-matrix display, beat LEDs and sing-along lyrics.

## License

MIT. See `LICENSE`.
