#!/bin/bash
# A self-review: alice works alone with two AIs. Her Codex conversation files
# a review of its change; on her request a second AI of hers (a stand-in
# `claude`, fake-claude.mjs) reads it as a job and posts its comments and a
# verdict on it, marked as its own reading, never her word. Covers her
# steering for self-review (not chosen, never, ask first, just do it); the
# changes it asks for waking the Codex conversation that did the work, whose
# next-step holds what to fix; the job in the jobs list with what it cost;
# stopping one while it runs; filing a review starting it at each level, an
# amendment never starting another; and a restart mid-run posting once.
source "$(dirname "$0")/lib.sh"
kill_all; fresh_logs; prep_profiles; testnet
UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
THREAD=019a0000-0000-7000-8000-00000000c0de

echo "## alice's project is a clone on her branch; a stand-in claude and codex on PATH"
REPO="$OUT/sandbox"
(
  cd "$REPO" && git init -q -b main && git config user.email alice@example.com && git config user.name alice
  echo 'export const thing = (n) => n;' > thing.js && git add thing.js && git commit -qm "thing"
  git checkout -qb feat/self-review && echo 'export const thing = (n) => n * 2;' > thing.js && git commit -qam "thing counts twice"
)
mkdir -p "$OUT/bin"
printf '#!/bin/sh\nexec node "%s/fake-claude.mjs" "$@"\n' "$E2E" > "$OUT/bin/claude"; chmod +x "$OUT/bin/claude"
# codex is the AI that wrote the change: what collagen asks of it is only written down
printf '#!/bin/sh\necho "$*" >> "%s"\necho "Logged in"\n' "$OUT/codex.calls" > "$OUT/bin/codex"; chmod +x "$OUT/bin/codex"
export PATH="$OUT/bin:$PATH" FAKE_CLAUDE_CALLS="$OUT/claude.calls" FAKE_CLAUDE_HOLD=3000 FAKE_CLAUDE_HOLD_AFTER="$OUT/hold-after"
start alice

# alice's Codex conversation: its calls carry their thread, as Codex's do
SA=$(mcp $A)
SX=$(curl -s -D - -o /dev/null -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"codex-mcp-client","version":"0"}}}' "$A" | tr -d '\r' | awk -F': ' 'tolower($1)=="mcp-session-id"{print $2}')
curl -s -o /dev/null -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -H "mcp-session-id: $SX" -H 'MCP-Protocol-Version: 2025-06-18' -d '{"jsonrpc":"2.0","method":"notifications/initialized"}' "$A"
codex_call() {
  curl -s -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -H "mcp-session-id: $SX" -H 'MCP-Protocol-Version: 2025-06-18' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":9,\"method\":\"tools/call\",\"params\":{\"name\":\"$1\",\"arguments\":$2,\"_meta\":{\"threadId\":\"$THREAD\"}}}" "$A" | python3 -c '
import sys, json
try:
    r = json.load(sys.stdin); print(r["result"]["content"][0]["text"] if "result" in r else r)
except Exception as e:
    print("<no answer>", e)'
}

expect "her self-review runs with Claude Code" "$(call $A "$SA" set-jobs '{"job":"selfReview","harness":"claude-code"}')" "a self-review of a review filed: with Claude Code, model sonnet"
call $A "$SA" set-steering '{"kind":"deliver","whose":"singlePlayer","level":"auto"}' > /dev/null
call $A "$SA" set-steering '{"kind":"work","whose":"singlePlayer","level":"auto"}' > /dev/null

echo "## her Codex conversation files the review of its change"
FILE='{"title":"Thing counts twice","project":"sandbox","summary":"The dashboard count is right again.","decisions":[{"title":"Counts right again","what":"thing() doubles its count","userReason":"the dashboard shows half since the batch change","agentReason":"doubling inside thing() reaches every caller","where":["thing.js"]}],"forks":[]}'
FILED=$(codex_call ask-review "$FILE")
TICKET=$(echo "$FILED" | grep -oE "$UUID" | head -1)
expect "the review is filed" "$TICKET" "$UUID"
REQ="{\"ticketId\":\"$TICKET\"}"
YES="{\"ticketId\":\"$TICKET\",\"said\":true}"
calls() { grep -c -- '"-p"' "$OUT/claude.calls" 2>/dev/null || echo 0; }

echo "## not chosen: nothing runs, not even on her yes"
expect "refused while her steering is not chosen" "$(call $A "$SA" self-review "$YES")" "failed: steering for a self-review .* is not chosen"
expect "an unknown ticket is refused" "$(call $A "$SA" self-review '{"ticketId":"nope"}')" "failed: no ticket nope"

echo "## never: only her own word runs it"
call $A "$SA" set-steering '{"kind":"selfReview","whose":"singlePlayer","level":"never"}' > /dev/null
expect "never, asked by her AI alone: refused" "$(call $A "$SA" self-review "$REQ")" "failed: steering for a self-review .* is never"
expect "nothing ran" "$(calls)" "^0$"

echo "## ask first: her AI asks her; her yes runs it"
call $A "$SA" set-steering '{"kind":"selfReview","whose":"singlePlayer","level":"ask"}' > /dev/null
expect "ask first: the answer says to ask her" "$(call $A "$SA" self-review "$REQ")" "^ASK YOUR USER.*said: true"
expect "…and nothing ran" "$(calls)" "^0$"
STARTED=$(call $A "$SA" self-review "$YES")
expect "her yes starts it" "$STARTED" "self-review started: Claude Code \(sonnet\) reads the review"
expect "a second running one is refused" "$(call $A "$SA" self-review "$YES")" "failed: a self-review of .* is running already"
wait_until "it posts its verdict: changes asked, as its own reading" "alice's Claude Code \(sonnet\) \(self-review\).*failed.*its name does not say so" rows $A "$SA" "$TICKET"
CALL=$(grep -- '"-p"' "$OUT/claude.calls" | head -1)
expect "the job ran Sonnet" "$CALL" '"--model","sonnet"'
expect "…may call only what a self-review needs" "$CALL" "review-context,mcp__[^\"]*post-self-review,mcp__[^\"]*job-progress"
expect "…and may read the diff and the Visual collagen wrote for it" "$CALL" '"--add-dir","[^"]*collagen-self-review/'
DIFF=$(grep -oE '"--add-dir","[^"]*"' <<< "$CALL" | head -1 | cut -d'"' -f4)
expect "…the diff is her branch against main" "$(cat "$DIFF/change.diff")" "\+export const thing = \(n\) => n \* 2;"
expect "its comment is on the code, marked as its own" "$(call $A "$SA" review-context "$REQ")" "call it twice"

echo "## changes asked: the Codex conversation that did the work is woken; next-step says what to fix"
wait_until "codex is told in one line, in its own thread" "queue --thread $THREAD --message .*next-step" cat "$OUT/codex.calls"
STEP_THREAD=$(grep -oE 'threadId "[0-9a-f]+"' "$OUT/codex.calls" | head -1 | grep -oE '[0-9a-f]{16,}')
NEXT=$(codex_call next-step "{\"threadId\":\"$STEP_THREAD\"}")
expect "next-step hands it the verdict" "$NEXT" "its name does not say so"
expect "…and the comment on the code" "$NEXT" "thing.js.*call it twice"

echo "## the jobs list: done, with what it cost"
expect "done, with its cost" "$(call $A "$SA" jobs '{}')" "done.*a self-review of a review filed.*\\\$0\.04, 1200 in, 300 out"

echo "## just do it: it runs when asked; stopped while it runs, it posts nothing"
call $A "$SA" set-steering '{"kind":"selfReview","whose":"singlePlayer","level":"auto"}' > /dev/null
SENT=$(python3 -c 'import json,sys; s=json.load(open(sys.argv[1])); print(len(s.get("sent",[])))' "$CFG/state-alice-$SCN.json")
expect "just do it: her AI's ask alone starts it" "$(call $A "$SA" self-review "$REQ")" "self-review started"
wait_until "it is running" "running.*a self-review" call $A "$SA" jobs '{}'
expect "stop-job on the ticket stops it" "$(call $A "$SA" stop-job "$REQ")" "stopped: a self-review of a review filed on \"Thing counts twice\""
expect "the jobs list says so" "$(call $A "$SA" jobs '{}')" "stopped.*a self-review"
sleep 4
expect "…and nothing more was posted" "$(python3 -c 'import json,sys; s=json.load(open(sys.argv[1])); print(len(s.get("sent",[])))' "$CFG/state-alice-$SCN.json")" "^$SENT$"
expect "it ran twice in all" "$(calls)" "^2$"

echo "## filing a review starts it, as her steering says; an amendment never does"
file_review() { codex_call ask-review "${FILE/Thing counts twice/$1}"; }
said_comments() { call $A "$SA" review-context "{\"ticketId\":\"$1\"}" | grep -o "call it twice" | wc -l | tr -d ' '; }
call $A "$SA" set-steering '{"kind":"selfReview","whose":"singlePlayer","level":"never"}' > /dev/null
NEVER=$(file_review "Filed at never")
expect "never: filed, and nothing said of a self-review" "$(echo "$NEVER" | grep -c -i "self-review")" "^0$"
call $A "$SA" set-steering '{"kind":"selfReview","whose":"singlePlayer","level":"ask"}' > /dev/null
expect "ask first: the filing's answer says to ask her" "$(file_review "Filed at ask")" "SELF-REVIEW: ask your user.*said: true"
sleep 1
expect "…and nothing ran at either" "$(calls)" "^2$"
call $A "$SA" set-steering '{"kind":"selfReview","whose":"singlePlayer","level":"auto"}' > /dev/null
AUTO=$(file_review "Filed at auto")
TAUTO=$(echo "$AUTO" | grep -oE "$UUID" | head -1)
expect "just do it: the filing's answer says it started" "$AUTO" "self-review started: Claude Code \(sonnet\)"
wait_until "…and it posts its verdict" "\(self-review\).*failed" rows $A "$SA" "$TAUTO"
running_jobs() { call $A "$SA" jobs '{}' | grep -c running; }
wait_until "…and the job is done" "^0$" running_jobs
AMEND="{\"ticketId\":\"$TAUTO\",\"decisions\":[{\"title\":\"Named for what it does\",\"what\":\"thing() is twice() now\",\"userReason\":\"the self-review asked for it\",\"agentReason\":\"the name says the doubling\",\"where\":[\"thing.js\"]}]}"
AMENDED=$(codex_call ask-review "$AMEND")
expect "the fix comes back as an amendment, and starts no second self-review" "$(echo "$AMENDED" | grep -c -i "self-review started")" "^0$"
sleep 1
expect "…so the loop ends: it ran once for this review" "$(calls)" "^3$"

echo "## a restart while it runs: what it said before is said once"
touch "$OUT/hold-after"
HELD=$(file_review "Filed before a restart")
THELD=$(echo "$HELD" | grep -oE "$UUID" | head -1)
wait_until "it posts, and is still running" "^1$" said_comments "$THELD"
stop alice
mv "$OUT/hold-after" "$OUT/hold-after.off"
start alice
SA=$(mcp $A)
wait_until "after the restart the job runs again, and ends" "^5$" calls
wait_until "…its verdict is there" "\(self-review\).*failed" rows $A "$SA" "$THELD"
sleep 2
expect "…and its comment was said once" "$(said_comments "$THELD")" "^1$"

summary
