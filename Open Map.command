#!/bin/bash
# Double-click this file to update the map from the spreadsheets and open it.
cd "$(dirname "$0")"
echo "Updating the map from the spreadsheets..."
echo
python3 tools/build.py
echo
open "app/index.html"
echo "The map is open in your browser. You can close this window."
