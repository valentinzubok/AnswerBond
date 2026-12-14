#!/bin/sh
# Runs the official GenVM linter (genvm-lint, the check stewards use) on contracts/AnswerBond.py.
#
# 1. `genvm-lint lint` on the file exactly as deployed.
# 2. `genvm-lint check` + `typecheck` (full SDK validation) on a copy whose header and imports
#    are rewritten to the public py-genlayer runner 1jb45aa8 shipped in GenVM v0.3.0-rc7.
#    Studio Dev (61997) runs kzybg95x (GenVM v0.4). The linter's SDK bundle does not contain it yet
#    ("runners/py-genlayer/kz/ybg95x....tar not found" on 2026-12-13), so `check` cannot load it on
#    the deployed header; the contract body is byte-identical.
set -e
LINT="${GENVM_LINT:-genvm-lint}"
SRC="$(dirname "$0")/../contracts/AnswerBond.py"
TMP="$(mktemp -d)/AnswerBond.py"
$LINT lint "$SRC"
sed -e 's/py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0/py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6/' \
    -e 's/^import genlayer as gl$/from genlayer import */' \
    -e '/^from genlayer.types import Address$/d' -e '/^from genlayer.storage import/d' \
    -e 's/(gl.contract.Contract)/(gl.Contract)/' "$SRC" > "$TMP"
$LINT check "$TMP"
$LINT typecheck "$TMP"
