# Duskfall

[Play Duskfall](https://loopback-games.github.io/duskfall/) in a phone or desktop browser.

Guide falling shapes into a nine-column valley. An outlined piece shows where the current shape will land. Try a hard drop on your first turn to see a three-row clear.

## Playing

| Action          | Keyboard                    | Playfield gesture      |
| --------------- | --------------------------- | ---------------------- |
| Move            | Left / right arrows         | Drag sideways          |
| Rotate          | Up arrow or X, Z to reverse | Tap                    |
| Soft drop       | Down arrow                  | Drag down              |
| Hard drop       | Space                       | Flick down             |
| Hold or swap    | C                           | Swipe up               |
| Pause or resume | P or Escape                 | Pause or Resume button |

You can hold once per turn. The opening pieces are fixed, then pieces come from shuffled sets. Every fifth piece carries a star. Completing its row also clears its column. Fill the spawn area and the run ends.

- A soft drop earns one point per cell. A hard drop earns two.
- Clearing rows earns 100 times the square of the row count, plus 250 for each distinct star column. The current level multiplies that total.
- Every eight rows raise the level. The music speeds up with the pieces until level 14, when each theme plays 50% faster than at the start.

Switch between Sunset Valley, Aurora Lake, and Orbit Sands to change the landscape and music. The game saves the theme, audio preferences, and best score in local storage when available. Audio starts with a user gesture.

## Development

From a checkout with [mise](https://mise.jdx.dev/) installed, run the following commands.

```sh
mise install
mise exec -- just setup
mise exec -- just run
```

Open [localhost on port 8000](http://127.0.0.1:8000/). Run `just build` after editing source files, then reload the page. The static site is in `dist/`.

- `just test` checks the engine with Node.
- `just e2e` runs Chromium gameplay, viewport, and accessibility checks with Playwright and axe.
- `just ci` installs the pinned tools and packages, builds, checks formatting, runs ESLint, tests, and scans for secrets. GitHub Pages publishes the tested build after a successful push to main.

The browser loads only HTML, CSS, and compiled TypeScript modules. Canvas 2D draws the scenes, sprite lettering, blocks, and effects. Web Audio generates oscillator voices, noise percussion, and event sounds. There are no image files, sample packs, remote fonts, runtime packages, or backend services.
