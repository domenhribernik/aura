# aura on Windows: design

Date: 2026-12-21
Status: approved in conversation. The owner chose aura's own capture over a second program ("I don't want you to install cava").

## Intent

Type `aura` on Windows and get what Linux gets, from one codebase, set up once and
then forgotten. Linux must keep working exactly as it does.

## Goals

- `npm install` and `npm link` are the whole setup on Windows. No other program, no account, no permission prompt.
- The same styles, colours, flags and keys on both systems.
- Any player that Windows' own media controls can see, not only Spotify.
- What differs between systems sits behind one seam (`src/main/platforms/`), so another system is another file.

## Non-goals

- macOS. It is not Linux: no MPRIS, no PulseAudio, no KWin. It would need its own file behind the same seam.
- The Spotify API: it gives no sound, needs an app and a login, and covers one player.
- Hiding the terminal on Windows: that window may be VS Code, or hold other tabs.
- Changing how Linux hears or reads the music, or its launcher `bin/aura`.

## Approaches

1. **cava on both systems.** The least code, but a second program to install. *Turned down by the owner.*
2. **aura hears the computer itself on Windows.** Electron captures the system's sound; aura works out the bands. Nothing to install. *Chosen.* Tested here first: stereo at 48 kHz, no prompt, 0.15 ms a frame.
3. **The Linux version inside WSL.** It would see neither the Windows player nor its sound.

## How it's built (builder's calls)

- **Seam:** `src/main/platforms/index.js` picks `win32.js`, or `linux.js` for everything else. Each exports
  `startSound(options)` (null when the window listens itself), `startPlayers({ onState })`, `takeTerminal(auraPid)` and `hearInWindow`.
- **Sound:** the window asks for the system's sound (`getDisplayMedia`, answered in the main process with `loopback` and
  aura's own frame as the picture, dropped at once: the screen is never captured). `src/renderer/ears.js` listens,
  `src/renderer/spectrum.js` turns it into bands, bass to treble, 0 to 1.
- **Level:** Windows hands over the player's own volume, so a quiet Spotify is a quiet signal (peak 0.06 here). The level is evened out,
  with a floor so that silence stays silent.
- **Speakers changed, or the capture dies:** listen again. Silence while a song plays counts as that too.
- **Now playing:** `src/main/windows/players.ps1` runs in the PowerShell that ships with Windows, watches the system's media
  sessions and prints a JSON line for each change; `players.js` feeds them to the same `PlayerTable` as Linux. Commands go
  to its stdin, and it ends when that closes, so it can't outlive aura.
- **Covers:** 300 × 300 from Spotify. The helper writes them to a temporary folder and they arrive as `file://`, as on Linux.
- **Launcher:** `bin/aura.js`, which `npm link` turns into an `aura` command. `bin/aura` stays for the existing Linux symlink.
- **Settings:** `%APPDATA%\aura` on Windows; `~/.config/aura` stays on Linux.
- **Line endings:** `.gitattributes` keeps LF everywhere. A Windows checkout broke the example shop and would break `bin/aura`.
- **Forgetting about it:** GitHub runs the tests on Windows and Linux on every push.

## Edge cases

- No player: "Nothing playing", as on Linux. PowerShell blocked or crashing: try again, more and more slowly, and say why with `--verbose`.
- A new title that arrives before its cover or its time: keep the old cover, start the clock at 0.
- A player that gives no length or time: no progress line.
