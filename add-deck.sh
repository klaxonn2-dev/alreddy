#!/bin/bash
# add-deck.sh — Add a finished presentation to the Hily Presentation site
#
# Usage:
#   ./add-deck.sh <html-file> [--slug NAME] [--accent COLOR] [--type TYPE] [--author NAME] [--desc TEXT] [--deploy]
#
# Examples:
#   ./add-deck.sh public/decks/product-demo-q2-2026.html
#   ./add-deck.sh my-deck.html --slug product-demo-q2 --accent lime --deploy

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MANIFEST="$SCRIPT_DIR/public/decks/manifest.json"
DECKS_DIR="$SCRIPT_DIR/public/decks"

# Defaults
SLUG=""
ACCENT="lavender"
TYPE="product-demo"
AUTHOR="Design Team"
DESC=""
DEPLOY=false

# Parse arguments
HTML_FILE="${1:-}"
shift || true

while [[ $# -gt 0 ]]; do
  case $1 in
    --slug)   SLUG="$2"; shift 2 ;;
    --accent) ACCENT="$2"; shift 2 ;;
    --type)   TYPE="$2"; shift 2 ;;
    --author) AUTHOR="$2"; shift 2 ;;
    --desc)   DESC="$2"; shift 2 ;;
    --deploy) DEPLOY=true; shift ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

if [[ -z "$HTML_FILE" ]]; then
  echo "Usage: ./add-deck.sh <html-file> [options]"
  echo ""
  echo "Options:"
  echo "  --slug NAME     URL slug (default: derived from filename)"
  echo "  --accent COLOR  lime|pink|blue|lavender|orange|coral (default: lavender)"
  echo "  --type TYPE     product-demo|quarterly-review|team-update|strategy (default: product-demo)"
  echo "  --author NAME   Author name (default: Design Team)"
  echo "  --desc TEXT     Short description"
  echo "  --deploy        Git commit and push after adding"
  exit 1
fi

# Resolve to absolute path
HTML_FILE="$(cd "$(dirname "$HTML_FILE")" && pwd)/$(basename "$HTML_FILE")"

if [[ ! -f "$HTML_FILE" ]]; then
  echo "Error: File not found: $HTML_FILE"
  exit 1
fi

# Derive slug from filename if not provided
if [[ -z "$SLUG" ]]; then
  SLUG="$(basename "$HTML_FILE" .html)"
fi

# Copy to public/decks/ if not already there
DEST="$DECKS_DIR/$SLUG.html"
if [[ "$HTML_FILE" != "$DEST" ]]; then
  cp "$HTML_FILE" "$DEST"
  echo "Copied to $DEST"
fi

# Extract title from <title> tag
TITLE=$(grep -oP '(?<=<title>).*?(?=</title>)' "$DEST" 2>/dev/null | head -1 || echo "$SLUG")
# Strip " — Hily" or " - Hily" suffix
TITLE=$(echo "$TITLE" | sed -E 's/ [-—] Hily$//')

# Count slides
SLIDE_COUNT=$(grep -c 'data-slide=' "$DEST" 2>/dev/null || echo "0")

# Get today's date
DATE=$(date +%Y-%m-%d)

# Ensure manifest exists
if [[ ! -f "$MANIFEST" ]]; then
  echo '{"decks":[]}' > "$MANIFEST"
fi

# Build JSON entry using python (available on macOS)
python3 -c "
import json, sys

manifest_path = '$MANIFEST'
with open(manifest_path) as f:
    data = json.load(f)

slug = '$SLUG'
entry = {
    'slug': slug,
    'title': '''$TITLE''',
    'date': '$DATE',
    'type': '$TYPE',
    'accent': '$ACCENT',
    'slideCount': int('$SLIDE_COUNT') if '$SLIDE_COUNT'.isdigit() else 0,
    'author': '$AUTHOR',
    'description': '''$DESC'''
}

# Update existing or append
found = False
for i, d in enumerate(data['decks']):
    if d['slug'] == slug:
        data['decks'][i] = entry
        found = True
        break
if not found:
    data['decks'].append(entry)

with open(manifest_path, 'w') as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print(f'{'Updated' if found else 'Added'} deck: {slug}')
print(f'  Title: {entry[\"title\"]}')
print(f'  Slides: {entry[\"slideCount\"]}')
print(f'  Accent: {entry[\"accent\"]}')
"

if $DEPLOY; then
  cd "$SCRIPT_DIR"
  git add public/
  git commit -m "Add deck: $SLUG"
  git push
  echo "Deployed!"
fi
