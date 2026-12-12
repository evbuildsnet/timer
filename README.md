<img src="assets/icon.svg" width="64" height="64" alt="">

# Übertime

Watch time flow.

Scroll to a number and tap to start a silent timer. The blue tide drains over the whole session. The liquid inside the numerals drains each minute, and the light on the arc moves one mark every five seconds. In the final minute the display turns pink and the big number counts seconds. At zero a red pulse opens into overtime.

Scroll below 1 to the watch face for a sunrise stopwatch. Tap to pause or resume, and swipe while paused to reset. Reduce Motion keeps the same time cues with whole-second updates.

One Flutter codebase for iOS and the web.

## Run

```sh
flutter run -d <your-iphone> --release   # phone (sign into Xcode > Settings > Accounts first)
flutter run -d web-server                # browser
flutter test                             # engine + layout tests
```

Web release: `flutter build web --release --wasm --no-web-resources-cdn`, then host `build/web` on any static host. It works offline after the first visit.

## How it's built

- `lib/engine/`: the session state machine. A timer and a stopwatch are one signed clock: negative is time left, positive is time counted.
- `lib/glyphs/`: Roboto Flex numerals baked into outlines by `tool/build_glyphs.py`. Width and weight are interpolated in Dart, so numbers fit the screen exactly on every platform.
- `lib/ui/`: layout (`geometry.dart`), painter (`scene.dart`), input, springs and frame loop (`stage.dart`).
- `shaders/world.frag`: the fragment shader draws the tide, the liquid inside the glyphs and the radial transitions between modes.

QA deep links (debug builds, or builds made with `--dart-define=QA=true`): `?scene=running,25,-754` (kind, minutes, signed seconds).

Font: Roboto Flex, SIL Open Font License 1.1.
