#!/bin/bash
# Phục vụ (lại) một thư mục dist/ bằng máy chủ tĩnh của Python. Dùng: bash e2e/xay-kenh/phuc-vu.sh <cổng> <thư mục dist>
P="${1:?cổng}"; D="${2:?thư mục dist}"
pkill -f "http.server $P " 2>/dev/null
sleep 0.5
LOG="${TMPDIR:-/tmp}/xay-kenh-http$P.log"
cd "$D" && nohup python3 -m http.server "$P" --bind 127.0.0.1 > "$LOG" 2>&1 &
sleep 1
curl -s -o /dev/null -w "phuc vu $P: %{http_code}\n" "http://127.0.0.1:$P/tai-khoan/"
