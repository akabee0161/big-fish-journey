# Big Fish Journey (オオモノ釣りの旅, big-fish-journey)

A fishing adventure for ages 5 to 10: travel rivers and seas, catch fish, and show the big ones to people who open the way ahead.

*[日本語の README](README.md)*

▶ [Play](https://ankardo.com/play/big-fish-journey/) (phone in portrait or PC; free, with no ads or sign-up; in Japanese)

<img src="https://ankardo.com/screenshots/big-fish-journey/03.png" width="280" alt="Big Fish Journey">

## How to play

- Tap a place to walk there, and tap people to talk
- Tap the water to cast your line
- When a fish bites, flick away from the direction it runs to pull it in
- Every catch goes into a picture book, where you can hear its name

## Development

Written in TypeScript with Vite. You need Node.js 22 or later.

```bash
npm ci
npm run dev     # development server
npm test        # tests
npm run build   # type check and build
```

| Path | Contents |
|---|---|
| `src/data/` | Data for places, fish, and the map |
| `src/game/`・`src/world/` | Rules for fishing and the journey, and path finding |
| `src/scenes/`・`src/render/` | Each screen, and drawing |
| `src/audio/` | Sound effects and voices |
| `*-asset-forge/` | Copies of the tools for pixel art, illustrations, and voices |

GitHub Actions publishes a preview when changes are merged to `develop`, and the live version when they are merged to `main`.

## Documentation (in Japanese)

- [Development guide](docs/development.md): detailed rules, and how to build and check the game
- [`docs/story/story.md`](docs/story/story.md): the story and rules for the dialogue
- [`CLAUDE.md`](CLAUDE.md): the rules Claude follows

## License and credits

- Voices for the fish names: VOICEVOX:ずんだもん (Zundamon; [terms](https://zunko.jp/con_ongen_kiyaku.html), in Japanese)
- Character illustrations: made with an image generation AI (Animagine XL 4.0) through [illust-asset-forge](https://github.com/akabee0161/illust-asset-forge)
