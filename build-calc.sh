#! /bin/bash
set -euo pipefail

cd /app/calc
npm ci --ignore-scripts
npm run compile