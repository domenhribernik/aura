// Runs inside KWin, not in aura: src/main/terminal.js prepends AURA_PID,
// ANCESTOR_PIDS and SCRIPT_NAME and loads it over D-Bus. Living in KWin means
// the terminal comes back even if aura crashes or is killed.
(function () {
  // Only real terminals are hidden: the parent may also be an editor with a
  // built-in terminal, and that has to stay.
  const TERMINALS =
    /^(.*\.)?(kitty|konsole|alacritty|foot|footclient|wezterm|wezterm-gui|ghostty|gnome-terminal.*|terminal|ptyxis|tilix|terminator|xterm|urxvt|st)$/i;

  const isOurTerminal = (w) =>
    Boolean(w) &&
    w.normalWindow &&
    ANCESTOR_PIDS.indexOf(w.pid) !== -1 &&
    TERMINALS.test(String(w.resourceClass));

  // One terminal process can own several windows: the active one is where
  // `aura` was typed, otherwise take the topmost.
  function findTerminal() {
    if (isOurTerminal(workspace.activeWindow)) return workspace.activeWindow;
    const matches = workspace.stackingOrder.filter(isOurTerminal);
    return matches.length ? matches[matches.length - 1] : null;
  }

  let terminal = findTerminal();
  let aura = null;

  function onAdded(w) {
    if (aura || !w || w.pid !== AURA_PID || !w.normalWindow) return;
    aura = w;
    if (terminal) terminal.minimized = true;
  }

  function onRemoved(w) {
    if (w === terminal) terminal = null;
    if (!aura || w !== aura) return;
    if (terminal) {
      terminal.minimized = false;
      const here = terminal.onAllDesktops || terminal.desktops.indexOf(workspace.currentDesktop) !== -1;
      if (here) workspace.activeWindow = terminal; // never drag the user to another desktop
    }
    callDBus('org.kde.KWin', '/Scripting', 'org.kde.kwin.Scripting', 'unloadScript', SCRIPT_NAME);
  }

  workspace.windowAdded.connect(onAdded);
  workspace.windowRemoved.connect(onRemoved);
  workspace.stackingOrder.forEach(onAdded);
})();
