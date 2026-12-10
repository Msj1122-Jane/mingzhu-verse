#!/bin/bash
cd "$(dirname "$0")"
(sleep 1 && open "http://localhost:5178") &
python3 -m http.server 5178
