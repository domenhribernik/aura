# aura: taking the terminal's place, and looks behind flags

Date: 2026-12-18
Status: approved in conversation ("good planning with the terminal closing and
the flags, add this code, as well as the close button, commit and continue working")

## Intent

The owner tiles windows (KWin + Krohnkite). `aura` opens a second tile beside
the terminal it was typed in; they want it to take the terminal's place, the
way cava does. They like the current look and want to add others beside it.

## Goals

- `aura` hides the terminal window when its own window appears, and brings it
  back focused when aura quits, crashes or is killed. `--keep-terminal` opts out.
- Plain `aura` looks exactly as before, apart from the ×.
- `--style full|bare`, `--visualizer ridge|bars|wave`, `--colors cover|cava|wal`,
  in any combination; `--help` lists everything. First name is the default.
- A mistyped flag or name prints the valid ones and opens nothing.
- A faint × at the top right in every style and in fullscreen; it brightens
  when pointed at and quits aura.

## Non-goals

- A settings UI or config file (a shell alias does that).
- Guaranteeing the exact tile: Krohnkite puts new windows last, so aura lands
  in the terminal's tile when the terminal was the last window opened.

## Approaches

1. **Hide the terminal through KWin.** Keeps the window and its smoothness; has
   the tile limit above. *Chosen by the owner.*
2. **Draw aura inside kitty** (graphics protocol). Always the exact tile, but
   60 full frames a second through the terminal may not stay smooth. *Not chosen.*

## Builder's calls

- The swap is a small script loaded into KWin over D-Bus. It hides the terminal
  in the same moment aura's window appears, and because it lives in KWin it
  restores the terminal even when aura dies.
- Only known terminal programs are hidden, so typing `aura` in an editor's
  built-in terminal never hides the editor. No KDE, or no terminal: nothing hides.
- `bare` keeps the deepened, cover-tinted backdrop; cover, text and progress go.
- `bars` uses 160 bands per channel and cava's vertical gradient; the others keep 48.
- `wal` colours go through the same lifting as cover colours, because pywal
  palettes are often too dark to glow.
- A look is a name in `src/shared/looks.js` plus one file; a test fails if
  either half is missing.
