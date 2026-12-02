#!/bin/sh
set -eu

uuid=$1
mkdir -p build
profile=$(mktemp -d "$(pwd)/build/nested.XXXXXXXX")
trap 'rm -rf -- "$profile"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export XDG_CONFIG_HOME="$profile/config"
export XDG_DATA_HOME="$profile/data"
export XDG_CACHE_HOME="$profile/cache"
export XDG_STATE_HOME="$profile/state"
export GSETTINGS_BACKEND=keyfile
export GIO_USE_VFS=local
extensions="$XDG_DATA_HOME/gnome-shell/extensions"
mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_STATE_HOME" "$extensions"
cp -R dist "$extensions/$uuid"

if gnome-shell --help 2>&1 | grep -q -- '--devkit'; then
    set -- --devkit --wayland
else
    set -- --nested
fi

dbus-run-session -- sh -c '
    profile=$1
    shift
    printf "%s\n" "$DBUS_SESSION_BUS_ADDRESS" > "$profile/bus"
    printf "Nested profile: %s\n" "$profile"
    exec gnome-shell "$@"
' sh "$profile" "$@"
