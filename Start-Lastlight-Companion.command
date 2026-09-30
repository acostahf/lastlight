#!/bin/zsh -l
cd -- "$(dirname -- "$0")"
exec node --disable-warning=ExperimentalWarning companion/server.mjs
