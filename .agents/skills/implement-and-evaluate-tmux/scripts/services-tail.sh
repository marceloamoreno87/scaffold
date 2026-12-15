#!/usr/bin/env bash
# services-tail.sh — runs in the right pane of a team's tmux window.
# Waits for service log files to be created by the team's evaluator (which
# triggers `./scripts/init.sh`), then `tail -F`s them so the user sees service
# output live alongside the codex TUI.
#
# Inputs (positional):
#   $1  worktree_abspath  e.g. /Users/wesley/.../.codex/worktrees/F05-folder-organization
#
# Files watched (relative to worktree): every .pids/*.log.
#
# Uses `tail -F` (capital F) which:
#   - tolerates files that don't exist yet (retries)
#   - follows file rotation/recreation
#   - prints `==> filename <==` headers between sources

set -uo pipefail

worktree="${1:?usage: services-tail.sh <worktree_abspath>}"
pids_dir="$worktree/.pids"

echo "═══════════════════════════════════════════"
echo " $(basename "$worktree")"
echo " watching: .pids/*.log"
echo "═══════════════════════════════════════════"

# Wait for at least one file to exist before starting tail (otherwise tail -F
# spams "cannot open" errors). Quiet loop — no periodic chatter.
while ! compgen -G "$pids_dir/*.log" > /dev/null; do
    sleep 5
done

# Services start one after another. Restart tail whenever a new log appears.
tail_pid=""
trap '[ -z "$tail_pid" ] || kill "$tail_pid" 2>/dev/null' EXIT
watched=""
while true; do
    current="$(compgen -G "$pids_dir/*.log" || true)"
    if [ "$current" != "$watched" ]; then
        [ -z "$tail_pid" ] || kill "$tail_pid" 2>/dev/null
        watched="$current"
        tail -F "$pids_dir"/*.log 2>&1 &
        tail_pid=$!
    fi
    sleep 5
done
