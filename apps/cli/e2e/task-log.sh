#!/bin/bash
# A task as the log of its work: alice starts her task step, changes code
# and reads a frame of its canvas, and logs two decisions in her words only —
# collagen attaches the code each changed and the frame. Bob, in the room,
# reads the log. Her review of the work takes its decisions from the log and
# comes from the task; work logged with no task gets one filed. No CLI runs.
source "$(dirname "$0")/lib.sh"
kill_all; fresh_logs; prep_profiles; testnet

R="$OUT/sandbox"
git -C "$R" init -q -b main
git -C "$R" config user.email e2e@collagen.test; git -C "$R" config user.name e2e
printf 'one\ntwo\nthree\n' > "$R/cart.ts"; git -C "$R" add -A; git -C "$R" commit -qm base
git -C "$R" checkout -qb feat/pay

start alice; start bob
SA=$(mcp $A); wait_for_peer $A "$SA" bob; SB=$(mcp $B); admitted bob
uuid() { grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1; }

echo "## a task, started"
T='{"title":"Pay from the cart","goal":"checkout in one step","project":"sandbox","steps":[{"owner":"alice","intent":"build","description":"build it"}]}'
TASK=$(call $A "$SA" create-ticket "$T" | uuid)
expect "the task is filed" "$TASK" "^[0-9a-f-]{36}$"
STEP="{\"ticketId\":\"$TASK\",\"stepId\":\"s1\"}" # apart: macOS bash 3.2 brace-expands a {…,…} inside a quoted $(…)
TOOK=$(call $A "$SA" take-step "$STEP")
expect "taking her own step starts it" "$TOOK" "^started: "

echo "## code, a frame read, a decision"
printf 'one\nTWO\nthree\nfour\n' > "$R/cart.ts"
call $A "$SA" open-canvas "{\"ticket\":\"$TASK\",\"beside\":true}" > /dev/null
CANVAS=$(call $A "$SA" get-canvas '{}' | grep -oE '\([0-9a-f]{8}\)' | head -1 | tr -d '()')
call $A "$SA" draw-row "{\"canvas\":\"$CANVAS\",\"title\":\"One page\",\"frames\":[{\"name\":\"Cart\",\"device\":\"desktop\",\"html\":\"<main><button>Pay</button></main>\"}]}" > /dev/null
call $A "$SA" get-canvas "{\"canvas\":\"$CANVAS\",\"frame\":\"A1/Cart\"}" > /dev/null
D1=$(call $A "$SA" log-decision '{"title":"Pay from the cart","what":"The cart pays without a second page","userReason":"one step, as drawn"}')
expect "the code is attached" "$D1" "code cart.ts:2, cart.ts:4"
expect "the frame read is attached" "$D1" "canvas ${TASK:0:8} A1/Cart"

echo "## the next decision is only what moved since, and may deviate from the canvas"
printf 'one\nTWO\nthree\nfour\nfive\n' > "$R/cart.ts"
D2=$(call $A "$SA" log-decision '{"title":"Totals stay","what":"Keep the totals line","instead":["drop it"],"decidedBy":"user","userReason":"people check the sum","deviation":"the drawing has no totals"}')
expect "only the new line" "$D2" "code cart.ts:5;"
expect "it says it deviates" "$D2" "A1/Cart \(deviates from it\)"
expect "a decision with no reason is refused" "$(call $A "$SA" log-decision '{"title":"Colour","what":"blue"}')" "^\"?failed: .*no reason"

echo "## bob reads the log"
wait_until "bob has both decisions" "Totals stay" call $B "$SB" get-ticket "{\"ticketId\":\"$TASK\"}"
LOG=$(call $B "$SB" get-ticket "{\"ticketId\":\"$TASK\"}")
expect "the first, with its code and design" "$LOG" "1,Pay from the cart,The cart pays without a second page,\"one step, as drawn\",\"\",alice \(e2e\),\"cart.ts:2 cart.ts:4\",\"${TASK:0:8} A1/Cart \(frame Cart of row A1, on task"
expect "the fork, with the option not taken" "$LOG" "2,Totals stay,Keep the totals line,people check the sum,drop it,alice \(e2e\),\"cart.ts:5\",\"${TASK:0:8} A1/Cart \(frame Cart of row A1, on task .*\",the drawing has no totals"

echo "## settling with code no decision covers says so"
printf 'one\nTWO\nthree\nfour\nfive\nsix\n' > "$R/cart.ts"
SETTLED=$(call $A "$SA" settle-step "{\"ticketId\":\"$TASK\",\"stepId\":\"s1\",\"result\":\"done\"}")
expect "a decision is due" "$SETTLED" "DECISION DUE: 1 file\(s\), 1 line\(s\) changed"

echo "## the review takes its decisions from the log"
REVIEW=$(call $A "$SA" ask-review '{"title":"Pay from the cart","project":"sandbox","base":"main","summary":"checkout in one step"}')
RID=$(echo "$REVIEW" | uuid)
expect "it is filed without decisions passed" "$RID" "^[0-9a-f-]{36}$"
expect "it says where they came from" "$REVIEW" "Its decisions come from the task \"Pay from the cart\" \[ticket $TASK\]: 2 on its Timeline. 1 file\(s\) changed since its last decision"
CTX=$(call $A "$SA" review-context "{\"ticketId\":\"$RID\"}")
expect "the decision, pointing at its code" "$CTX" "d1,Pay from the cart,The cart pays without a second page,\"one step, as drawn\",\"\",\"cart.ts:2 cart.ts:4\""
expect "the fork, at its code" "$CTX" "f1,\"cart.ts:5\",Keep the totals line,drop it,people check the sum,user"
RT=$(call $A "$SA" get-ticket "{\"ticketId\":\"$RID\"}")
expect "the review comes from the task" "$RT" "from: $TASK"

echo "## a decision logged after the review reaches it too"
D3=$(call $A "$SA" log-decision '{"title":"Six rows","what":"The cart shows six rows","agentReason":"fits the frame"}')
expect "the review has it too" "$D3" "the review \"Pay from the cart\" has it too"
CTX=$(call $A "$SA" review-context "{\"ticketId\":\"$RID\"}")
expect "as its next decision" "$CTX" "d2,Six rows"

echo "## work with no task gets one"
expect "a review with no task files one" "$(call $B "$SB" ask-review '{"title":"Backoffice copy","project":"backoffice","summary":"clearer words","decisions":[{"title":"Plain words","what":"buttons say what they do","userReason":"people were lost","where":["cart.ts:1"]}],"forks":[]}')" "Collagen filed the task \"Backoffice copy\""

summary
