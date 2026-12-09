#!/usr/bin/env bash
API="${1:-https://api.welcome-mobi.uz}"
pass=0; fail=0

check() { # nom, kutilgan kod(lar), metod, yo'l, [curl argumentlari...]
  local name="$1" expected="$2" method="$3" path="$4"; shift 4
  local code
  code=$(curl -s -m 10 -o /dev/null -w "%{http_code}" -X "$method" "$API$path" "$@")
  if [[ " $expected " == *" $code "* ]]; then
    echo "PASS  $name ($code)"; pass=$((pass+1))
  else
    echo "FAIL  $name (olindi $code, kutilgan $expected)"; fail=$((fail+1))
  fi
}

J='Content-Type: application/json'
FAKE='user=%7B%22id%22%3A1%7D&auth_date=1&hash=00'

check "bo'limlar tokensiz"            "401"     GET    /api/sections
check "xodimlar ro'yxati tokensiz"    "401"     GET    /api/employees
check "adminlar ro'yxati tokensiz"    "401"     GET    /api/auth/users
check "upload tokensiz"               "401"     POST   /api/upload
check "register yopiq"                "404"     POST   /api/auth/register -H "$J" -d '{}'
check "eski webapp siri"              "403"     GET    /api/employees/telegram/1 -H "x-webapp-secret: eski"
check "verify noto'g'ri bot kaliti"   "403"     POST   /api/employees/verify -H "x-bot-secret: x" -H "$J" -d '{}'
check "webapp sessiyasiz"             "401"     GET    /api/webapp/sections
check "soxta initData sessiya"        "401"     POST   /api/webapp/session -H "$J" -d "{\"initData\":\"$FAKE\"}"
check "so'rovnoma ro'yxati tokensiz"  "401"     GET    /api/adaptation-surveys
check "so'rovnoma available tokensiz" "401"     GET    /api/adaptation-surveys/available
check "so'rovnoma soxta initData"     "401"     GET    /api/adaptation-surveys/available -H "x-telegram-init-data: $FAKE"
check "initData bilan admin amali"    "401"     DELETE /api/adaptation-surveys/000000000000000000000000 -H "x-telegram-init-data: $FAKE"
check "CSRF begona origin"            "403"     POST   /api/auth/logout -H "Origin: https://evil.example"

if curl -sI -m 10 "$API/api/sections" | grep -qi '^x-powered-by'; then
  echo "FAIL  X-Powered-By ko'rinyapti"; fail=$((fail+1))
else echo "PASS  X-Powered-By yo'q"; pass=$((pass+1)); fi

if curl -sI -m 10 "$API/api/sections" | grep -qi '^strict-transport-security'; then
  echo "PASS  HSTS bor"; pass=$((pass+1))
else echo "FAIL  HSTS yo'q"; fail=$((fail+1)); fi

echo; echo "Natija: $pass PASS, $fail FAIL"
