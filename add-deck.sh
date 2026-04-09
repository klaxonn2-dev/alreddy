#!/bin/bash
# Add a presentation deck to the gallery
# Usage: ./add-deck.sh <path-to-html> [--type product-demo|quarterly-review] [--desc "description"]

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DECKS_DIR="$SCRIPT_DIR/public/decks"
MANIFEST="$SCRIPT_DIR/public/manifest.json"

if [ -z "$1" ] || [ ! -f "$1" ]; then
  echo "Usage: ./add-deck.sh <path-to-html-file> [--type TYPE] [--desc DESCRIPTION]"
  echo ""
  echo "Options:"
  echo "  --type    product-demo | quarterly-review (default: product-demo)"
  echo "  --desc    Short description for the gallery card"
  exit 1
fi

HTML_FILE="$1"
shift

TYPE="product-demo"
DESC=""

while [[ $# -gt 0 ]]; do
  case $1 in
    --type) TYPE="$2"; shift 2 ;;
    --desc) DESC="$2"; shift 2 ;;
    *) shift ;;
  esac
done

FILENAME=$(basename "$HTML_FILE")
TITLE=$(python3 -c "
import re, sys
with open(sys.argv[1], 'r') as f:
    html = f.read()
m = re.search(r'<title>(.*?)</title>', html, re.IGNORECASE)
print(m.group(1) if m else sys.argv[2])
" "$HTML_FILE" "${FILENAME%.html}")

SLIDE_COUNT=$(python3 -c "
import re, sys
with open(sys.argv[1], 'r') as f:
    html = f.read()
count = len(re.findall(r'data-slide=', html))
if count == 0:
    count = len(re.findall(r'class=\"slide\"', html))
print(count)
" "$HTML_FILE")

TODAY=$(date +%Y-%m-%d)

cp "$HTML_FILE" "$DECKS_DIR/$FILENAME"

python3 -c "
import json, sys
with open(sys.argv[1], 'r') as f:
    manifest = json.load(f)

entry = {
    'title': sys.argv[2],
    'filename': sys.argv[3],
    'date': sys.argv[4],
    'type': sys.argv[5],
    'slideCount': int(sys.argv[6]) if sys.argv[6] != '0' else None,
}
if sys.argv[7]:
    entry['description'] = sys.argv[7]

# Remove existing entry with same filename
manifest = [d for d in manifest if d.get('filename') != entry['filename']]
manifest.append(entry)

with open(sys.argv[1], 'w') as f:
    json.dump(manifest, f, indent=2)
" "$MANIFEST" "$TITLE" "$FILENAME" "$TODAY" "$TYPE" "$SLIDE_COUNT" "$DESC"

echo ""
echo "Added: $FILENAME"
echo "  Title: $TITLE"
echo "  Type: $TYPE"
echo "  Slides: $SLIDE_COUNT"
echo "  Date: $TODAY"
[ -n "$DESC" ] && echo "  Desc: $DESC"
echo ""
echo "Gallery updated. Deploy with: vercel --prod"
