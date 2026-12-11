#!/usr/bin/env bash
# Applies Right Lane branding to a checkout right before a build.
#
# It edits upstream files in the build's working copy only. Never commit the
# result: keeping these edits out of git is what keeps upstream merges clean.
# Run from the repository root:  rightlane/scripts/apply-branding.sh
set -euo pipefail

NAME="Right Lane"
root="$(git rev-parse --show-toplevel)"
cd "${root}"
here="rightlane"

warn() { echo "::warning title=Right Lane branding::$*"; }

# 1. In-app logo tile (onboarding, settings, About).
cp "${here}/icons/128x128.png" frame/public/zephium-icon.png
cp "${here}/icons/128x128@2x.png" frame/public/zephium-icon@2x.png

# 1b. Wordmark: the name drawn on the new tab, during onboarding and on the
#     About page. Same export shape as upstream's, so nothing else changes.
cp "${here}/brand/wordmark.ts" frame/src/shared/lib/wordmark.ts
cp "${here}/brand/wordmark.svg" frame/public/zephium-wordmark.svg
sed -i.bak 's/aria-label="Zephium"/aria-label="'"${NAME}"'"/' \
  frame/src/features/settings/components/sections/AboutPage.svelte \
  && rm frame/src/features/settings/components/sections/AboutPage.svelte.bak

# 2. Interface text in every language: only string values change, never keys.
for file in frame/messages/*.json; do
  tmp="$(mktemp)"
  jq --arg name "${NAME}" \
    'walk(if type == "string" then gsub("Zephium"; $name) else . end)' \
    "${file}" > "${tmp}"
  mv "${tmp}" "${file}"
done

# 2b. Onboarding's welcome tagline, in English (rightlane/brand/tagline.txt).
tmp="$(mktemp)"
jq --arg tagline "$(cat "${here}/brand/tagline.txt")" \
  'if has("onb_tagline") then .onb_tagline = $tagline else error("onb_tagline is gone") end' \
  frame/messages/en.json > "${tmp}" && mv "${tmp}" frame/messages/en.json \
  || { rm -f "${tmp}"; warn "Upstream renamed onb_tagline; the welcome screen keeps Zephium's tagline."; }

# 3. macOS permission prompts.
sed -i.bak "s/Zephium/${NAME}/g" desktop/Info.plist && rm desktop/Info.plist.bak

# 4. Native menu labels (app menu, Help, About, Quit, Hide).
changed=0
for file in desktop/src/lib.rs desktop/src/help.rs desktop/src/updates.rs; do
  before="$(grep -c 'menu_text::label("[^"]*Zephium' "${file}" || true)"
  sed -i.bak -E "s/(menu_text::label\(\"[^\"]*)Zephium/\1${NAME}/g" "${file}" && rm "${file}.bak"
  changed=$((changed + before))
done
[[ "${changed}" -gt 0 ]] || warn "No native menu labels matched. Upstream may have moved them; the menus still say Zephium."

# 4b. Command names the keyboard shortcuts list and command search show as
#     written in Rust ("Ask Zephium" has no translated name in the frame).
before="$(grep -c '"Ask Zephium"' crates/zephium-core/src/commands.rs || true)"
sed -i.bak "s/\"Ask Zephium\"/\"Ask ${NAME}\"/" crates/zephium-core/src/commands.rs \
  && rm crates/zephium-core/src/commands.rs.bak
[[ "${before}" -gt 0 ]] || warn "The Ask command's name moved upstream; Settings > Shortcuts still says Ask Zephium."

left="$(jq -r '[.. | strings | select(test("Zephium"))] | length' frame/messages/en.json)"
echo "Right Lane branding applied: ${changed} menu labels, ${left} English strings still mention Zephium."
