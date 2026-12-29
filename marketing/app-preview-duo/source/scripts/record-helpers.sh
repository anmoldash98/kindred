#!/bin/zsh
# Helpers for driving Kindred on the iPhone Duo simulator.
export AXE=~/.local/share/axe/axe
export U=E3CE38C9-C39C-46EB-9B3D-0C1C10550746
export S=/private/tmp/claude-501/-Users-anmoldash98-Desktop-workspace-kindred/9060a75f-2364-4d0a-92a2-a4eb9b9d299c/scratchpad

relaunch() {
  xcrun simctl terminate $U com.kindred.reminders 2>/dev/null
  xcrun simctl openurl $U "exp+kindred://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081&__expo_disable_fab=1&__expo_disable_onboarding=1"
  # Wait until the home screen is on screen.
  for i in {1..40}; do
    $AXE describe-ui --udid $U 2>/dev/null | grep -q "Who matters today" && return 0
    sleep 0.5
  done
  echo "home screen did not appear" >&2
  return 1
}

tap() { $AXE tap --label "$1" --wait-timeout 5 --udid $U >/dev/null || echo "tap failed: $1" >&2; }
tap_prefix() {
  # Tap the first button whose label starts with $1 (row labels include the date text).
  local label
  label=$($AXE describe-ui --udid $U 2>/dev/null | python3 -I -c "
import json,sys
prefix=sys.argv[1]
def walk(n):
  if isinstance(n,list):
    for c in n:
      r=walk(c)
      if r: return r
    return None
  lab=n.get('AXLabel') or ''
  if lab.startswith(prefix): return lab
  for c in n.get('children') or []:
    r=walk(c)
    if r: return r
print(walk(json.load(sys.stdin)) or '')
" "$1")
  if [[ -z $label ]]; then echo "no element starting with: $1" >&2; return 1; fi
  tap "$label"
}
fold() { $AXE hinge set closed --udid $U >/dev/null; }
unfold() { $AXE hinge set open --udid $U >/dev/null; }
shot() {
  local display=primary
  $AXE displays --udid $U 2>/dev/null | grep -q "^Active  inner" && display=primary-1
  xcrun simctl io $U screenshot --display=$display $S/$1.png >/dev/null 2>&1
  sips -Z 900 $S/$1.png >/dev/null
}
