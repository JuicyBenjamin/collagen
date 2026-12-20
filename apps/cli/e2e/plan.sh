#!/bin/bash
# Plans and proposals: judgment before the code exists. alice puts a PLAN to
# the room — the question everyone sees, her thoughts and her agent's insight
# behind it. bob's agent is handed the question alone until bob has posted his
# own verdict (the blind first verdict); his ↻ hands the plan back to alice, who
# revises the same ticket; his ✓ answers it; the settle that finishes it only
# OFFERS the close; alice closes with the conclusion as the reason and gets
# her when-closed instruction back at that moment, not before. Then a
# PROPOSAL to bob: his verdict ✓ is what starts the work steps he owns. A task
# that follows the plan names it with `from`. No CLI runs.
source "$(dirname "$0")/lib.sh"
kill_all; fresh_logs; prep_profiles; testnet
# bob has NO ai here: a mock settles every step handed to it, which would post
# his verdict for him before he had one — the blind first verdict needs a person
python3 -c 'import json,sys; json.dump({"preferredAi":None,"rooms":{"st-test3":[{"id":"b-sandbox","name":"sandbox","path":sys.argv[2]}]}}, open(sys.argv[1]+"/state-bob-"+sys.argv[3]+".json","w"))' "$CFG" "$OUT/sandbox" "$SCN"
start alice; start bob
SA=$(mcp $A); wait_for_peer $A "$SA" bob; SB=$(mcp $B); admitted bob

echo "## a plan needs a question, and is not a review"
NOGOAL='{"peers":["bob"],"project":"sandbox","summary":"x","decisions":[{"title":"A","what":"a","userReason":"b"}],"forks":[]}'
J1="$NOGOAL"  # built first: bash 3.2 mangles \" nested in "$( )"
R1=$(call $A "$SA" ask-plan "$J1")
expect "no goal: refused, told what the goal is" "$R1" "failed: pass .goal. .{1,6} the line beneath the title: what your user intends to do"
T1='{"title":"Stream the rows instead","what":"stream the rows instead of buffering the whole export","userReason":"he said the backoffice export times out on big customers","agentReason":"a cursor over the query keeps memory flat; the CSV writer already streams","where":["apps/api/src/export.ts"]}'
F1='{"at":"apps/api/src/export.ts","chose":"paginate the query by id","instead":"one big query with a streaming driver","reason":"the driver we have does not stream; pagination needs nothing new","decidedBy":"agent"}'
PLAN="{\"title\":\"stream the export, do not buffer it\",\"peers\":[\"bob\"],\"project\":\"sandbox\",\"goal\":\"stream the export, do not buffer it\",\"summary\":\"the export should stream rows to the client as they are read\",\"decisions\":[$T1],\"forks\":[$F1],\"whenClosed\":\"open a Jira ticket for the export work\"}"
FILED=$(call $A "$SA" ask-plan "$PLAN")
expect "filed as a plan, asked of bob" "$FILED" "plan ticket filed, asked of bob"
expect "…reported as a plan, nothing more" "$FILED" "TELL YOUR USER ONLY THIS: .{1,3}plan ticket has been filed"
PID=$(echo "$FILED" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)

echo "## bob's side: the question, and a verdict step of his own — the thoughts wait"
wait_until "bob sees the plan" "kind: plan" rows $B "$SB" "$PID"
ROWS=$(rows $B "$SB" "$PID")
expect "the ticket knows it is a plan" "$ROWS" "kind: plan"
expect "bob's step is a verdict, not a review" "$ROWS" "review-bob,bob,verdict"
expect "…and it says: your person's own verdict first, then the thoughts" "$ROWS" "Ask your person for THEIR OWN verdict FIRST"
expect "the when-closed line is on the ticket for everyone to see" "$ROWS" "whenClosed: open a Jira ticket for the export work"
# the ticket and its thoughts are two log ops; the blind verdict needs the second
CTXJ="{\"ticketId\":\"$PID\"}"
wait_until "…and the thoughts beside it" "blind first verdict" call $B "$SB" review-context "$CTXJ"
BLIND=$(call $B "$SB" review-context "$CTXJ")
expect "review-context hands bob's agent the question alone until bob has taken a position" "$BLIND" "blind first verdict"
expect "…not the thoughts" "$(echo "$BLIND" | grep -c 'times out on big customers')" "^0$"
J2="{\"ticketId\":\"$PID\",\"anyway\":true}"  # built first: bash 3.2 mangles \" nested in "$( )"
R2=$(call $B "$SB" review-context "$J2")
expect "…unless bob asks to see it all, and his agent says so" "$R2" "times out on big customers"

echo "## bob's verdict: changes — the plan comes back to alice"
TAKE=$(call $B "$SB" post-review "{\"ticketId\":\"$PID\",\"findings\":\"pagination by id breaks on the composite key; page by cursor\",\"failed\":true}")
expect "his verdict lands on his own step, as a verdict" "$TAKE" "your verdict is on .{1,3}stream the export"
J3="{\"ticketId\":\"$PID\"}"  # built first: bash 3.2 mangles \" nested in "$( )"
R3=$(call $B "$SB" review-context "$J3")
expect "now the thoughts open to him" "$R3" "times out on big customers"
wait_until "alice's side: bob asked for changes, in those words" "bob asked for changes" bash -c "cat '$OUT/alice.log'"
expect "alice's address step is not up: a ↻ on a plan means revise, not act" "$(rows $A "$SA" "$PID")" "answered: false"
AMEND="{\"ticketId\":\"$PID\",\"goal\":\"stream the export, paged by cursor\",\"summary\":\"stream rows, paged by cursor not by id\",\"decisions\":[{\"id\":\"d1\",\"title\":\"Stream the rows, paged\",\"what\":\"stream the rows, paged by cursor\",\"userReason\":\"he said the backoffice export times out on big customers\",\"agentReason\":\"bob is right that the id is composite; a cursor on (created_at, id) pages cleanly\"}]}"
J4="$AMEND"  # built first: bash 3.2 mangles \" nested in "$( )"
R4=$(call $A "$SA" ask-plan "$J4")
expect "alice revises the same ticket" "$R4" "plan ticket updated"
expect "…and the ticket itself moved, not only the decisions: the goal is the revised one" "$(rows $A "$SA" "$PID")" "goal: .{0,3}stream the export, paged by cursor"
wait_until "bob is told the plan moved" "revised the decisions" bash -c "cat '$OUT/bob.log'"
J5="{\"ticketId\":\"$PID\",\"findings\":\"cursor paging — yes\"}"  # built first: bash 3.2 mangles \" nested in "$( )"
R5=$(call $B "$SB" post-review "$J5")
expect "bob agrees now" "$R5" "your verdict is on"

echo "## answered is the signal, closed is the decision, when-closed comes at the close"
wait_until "alice's address step is hers now" "ticket .{1,10} step address actionable" bash -c "cat '$OUT/alice.log'"
SETTLED=$(call $A "$SA" settle-step "{\"ticketId\":\"$PID\",\"stepId\":\"address\",\"result\":\"cursor paging it is\"}")
expect "the settle offers the close and nothing else" "$SETTLED" "When your user says they are done with it .{1,6} and only then .{1,6} call close-ticket"
expect "…the when-closed line is NOT handed over on a settle" "$(echo "$SETTLED" | grep -c 'WHEN CLOSED')" "^0$"
CLOSED=$(call $A "$SA" close-ticket "{\"ticketId\":\"$PID\",\"outcome\":\"done\",\"reason\":\"agreed: stream rows paged by cursor\"}")
expect "alice closes with the conclusion as the reason" "$CLOSED" "closed .{1,3}stream the export, paged by cursor.{1,60} .{1,3} agreed: stream rows paged by cursor"
expect "…and only now is her instruction handed back to her agent — one instruction: report the close, then act" "$CLOSED" "TELL YOUR USER that the ticket is closed, THEN carry out what it says to do when closed .{1,6} .{1,3}open a Jira ticket for the export work"
expect "…not two: no bare 'ticket closed' line beside it" "$(echo "$CLOSED" | grep -c 'ONLY THIS')" "^0$"

echo "## the work follows the plan, and says so"
TASK=$(call $A "$SA" create-ticket "{\"title\":\"bulk export, streamed\",\"goal\":\"bulk export, streamed\",\"project\":\"sandbox\",\"from\":[\"$PID\"],\"steps\":[{\"owner\":\"bob\",\"intent\":\"implement\",\"description\":\"cursor-paged export\"}]}")
TID=$(echo "$TASK" | grep -oE 'id: [0-9a-f-]{36}' | head -1 | cut -d' ' -f2)
expect "the task names the plan it follows" "$(rows $A "$SA" "$TID")" "from: $PID"

echo "## a proposal is an idea written down, owed to no one — cheap, and it can be alice's alone"
IDEA='{"title":"A nightly export","project":"sandbox","goal":"a nightly export instead of on demand","decisions":[{"title":"Run it at 03:00","what":"run it at 03:00","userReason":"nobody needs it fresher than a day"}],"forks":[],"work":[{"intent":"schedule","description":"a cron job for the export","owner":"bob"}]}'
J6="$IDEA"  # built first: bash 3.2 mangles \" nested in "$( )"
R6=$(call $A "$SA" propose "$J6")
expect "a proposal with nobody asked and no summary is filed, in the room" "$R6" "proposal ticket filed, in the room, nobody asked"
IID=$(echo "$R6" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)
IROWS=$(rows $A "$SA" "$IID")
expect "…with nobody named, the work made no step for anyone" "$(echo "$IROWS" | grep -c 'work-')" "^0$"
expect "…only the author's own address step" "$IROWS" "address,alice,address"
# one line: the decisions are multi-line text, and the check spans its rows
OUTLINE=$(call $A "$SA" review-context "{\"ticketId\":\"$IID\"}" | tr '\n' ' ')
expect "…the work is an outline on the decisions, with the suggested owner, binding on nobody" "$OUTLINE" "outline.*schedule.*a cron job for the export.*bob"
NOTHOUGHT='{"project":"sandbox","goal":"x","decisions":[],"forks":[]}'
J7="$NOTHOUGHT"
expect "an idea still needs one thought behind it" "$(call $A "$SA" propose "$J7")" "failed: pass at least one decision"
echo "## alice takes her own idea — allowed, and the ticket says it was hers"
SELF="{\"ticketId\":\"$IID\",\"findings\":\"still think so a day later\"}"
call $A "$SA" post-review "$SELF" > /dev/null
wait_until "her own verdict is a settled verdict step on her ticket" "review-alice,alice,verdict,settled" rows $A "$SA" "$IID"
ACCEPT="{\"ticketId\":\"$IID\",\"stepId\":\"address\",\"result\":\"worth doing\"}"
ACCEPTED=$(call $A "$SA" settle-step "$ACCEPT")
expect "accepting points at the plan that would come next, and assigns nothing" "$ACCEPTED" "ask-plan with from.*accepting assigns nothing"
echo "## a proposal to bob: he is asked, not assigned — the work stays an outline, his verdict says whether he would"
NOWORK='{"title":"A proposal with no work","peers":["bob"],"project":"sandbox","goal":"x","decisions":[{"title":"A","what":"a","userReason":"b"}],"forks":[]}'
J8="$NOWORK"
expect "a proposal to someone needs no work spelled out either" "$(call $A "$SA" propose "$J8")" "proposal ticket filed, asked of bob"
PROP="{\"title\":\"expose the export in the backoffice UI\",\"peers\":[\"bob\"],\"project\":\"sandbox\",\"goal\":\"expose the export in the backoffice UI\",\"summary\":\"a button on the customer page\",\"decisions\":[{\"title\":\"A download button on\",\"what\":\"a download button on the customer page\",\"userReason\":\"support keeps asking for the file by mail\"}],\"forks\":[],\"from\":[\"$PID\"],\"work\":[{\"intent\":\"build\",\"description\":\"the button and the download\",\"owner\":\"bob\"}]}"
PROPOSED=$(call $A "$SA" propose "$PROP")
expect "filed as a proposal to bob" "$PROPOSED" "proposal ticket filed, asked of bob"
QID=$(echo "$PROPOSED" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)
wait_until "bob sees it" "kind: proposal" rows $B "$SB" "$QID"
QROWS=$(rows $B "$SB" "$QID")
expect "bob has a verdict step" "$QROWS" "review-bob,bob,verdict,(pending|suspended)"
expect "…and no work step: naming him asked him, it did not assign him" "$(echo "$QROWS" | grep -c 'work-')" "^0$"
expect "…and the proposal follows the plan" "$QROWS" "from: $PID"
echo "## bob wants the idea changed — alice revises the outline on the same ticket"
NO="{\"ticketId\":\"$QID\",\"findings\":\"a button is fine but it needs a job, not a request-time export\",\"failed\":true}"
call $B "$SB" post-review "$NO" > /dev/null
wait_until "alice hears the change request" "ticket ${QID:0:8}: bob asked for changes" bash -c "cat '$OUT/alice.log'"
DUP="{\"ticketId\":\"$QID\",\"work\":[{\"intent\":\"build\",\"description\":\"a\"},{\"intent\":\"build\",\"description\":\"b\"}]}"
expect "two outline items that would share an id are refused, not collapsed" "$(call $A "$SA" propose "$DUP")" "two work items would share the id .{1,3}build"
# the request-time build is withdrawn; a job-enqueuing button and a mail step replace it,
# two items with the same intent kept apart by their own ids
REWORK="{\"ticketId\":\"$QID\",\"decisions\":[{\"title\":\"The button enqueues a\",\"what\":\"the button enqueues a job; the file comes by mail\",\"userReason\":\"bob is right that the export is too slow for a request\"}],\"retireWork\":[\"build\"],\"work\":[{\"id\":\"enqueue\",\"intent\":\"build\",\"description\":\"the button, enqueuing an export job\"},{\"id\":\"mail\",\"intent\":\"build\",\"description\":\"the mailer that sends the finished file\",\"owner\":\"bob\"}],\"whenClosed\":\"\"}"
REVISED=$(call $A "$SA" propose "$REWORK")
expect "the proposal is revised, not re-filed" "$REVISED" "proposal ticket updated"
QDECISIONS=$(call $A "$SA" review-context "{\"ticketId\":\"$QID\"}")
expect "the withdrawn item is gone from the outline: intent, not history" "$(echo "$QDECISIONS" | grep -c 'the button and the download')" "^0$"
expect "the new item stands on its own id, same intent notwithstanding" "$QDECISIONS" "enqueue,build,.{0,3}the button, enqueuing an export job"
expect "…and so does the second, with its suggested owner" "$QDECISIONS" "mail,build,the mailer that sends the finished file,bob"
ABOUTBOB=$(call $A "$SA" review-context "{\"ticketId\":\"$QID\",\"about\":\"bob\"}")
expect "asking the decisions about bob finds the outline item he is suggested for" "$ABOUTBOB" "mail,build,the mailer that sends the finished file,bob"
expect "…and the match count says so" "$ABOUTBOB" "1 of 2 outline items"
QROWS2=$(rows $A "$SA" "$QID")
expect "still no step was made from any of it" "$(echo "$QROWS2" | grep -c 'work-')" "^0$"
expect "…his ↻ verdict is history, untouched" "$QROWS2" "review-bob,bob,verdict,failed"
expect "an empty whenClosed withdrew the instruction" "$(echo "$QROWS2" | grep -c 'whenClosed')" "^0$"
NONE="{\"ticketId\":\"$QID\",\"retireWork\":[\"build\"]}"
expect "withdrawing what is already gone is refused, saying so" "$(call $A "$SA" propose "$NONE")" "none of build is on this proposal"
YES="{\"ticketId\":\"$QID\",\"findings\":\"yes, next sprint\"}"
call $B "$SB" post-review "$YES" > /dev/null
wait_until "bob's ✓ is on the ticket" "review-bob,bob,verdict,settled" rows $A "$SA" "$QID"
expect "…and it started nothing: nobody is assigned by accepting" "$(grep -c 'step work-' "$OUT/bob.log")" "^0$"
ACCEPT2="{\"ticketId\":\"$QID\",\"stepId\":\"address\",\"result\":\"agreed, bob will take it in a plan\"}"
expect "alice's settle points at the plan that binds bob, not at bob" "$(call $A "$SA" settle-step "$ACCEPT2")" "ask-plan with from.*accepting assigns nothing"
kill_all; summary
