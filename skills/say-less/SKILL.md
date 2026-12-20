---
name: say-less
description: Use when writing any text a person sees in collagen — the review page, the TUI, banners, labels, hints, empty states, errors. Collagen exists to cut through noise: say the fact, not the explanation.
---

# Say less

AI is bloating everything; collagen is the tool that cuts through it and
leaves the signal. Every line a person reads must earn its place. Under-
explaining is the goal, not a risk.

## The rule

- **Say what it is, not why.** "Assumption-based review by Juicy" — not who
  does or does not use what, how it was built, what was read, or what to do.
- **One line beats a paragraph.** A banner is a label. A hint is a few words.
- **Don't guess at people.** Say what happened ("not filed by its author"),
  never a story about them ("does not use collagen").
- **Detail is one step away, not on the surface.** Sources, reasons and
  instructions live where a reader goes on purpose (the decisions panel, the docs,
  an agent's review-context) — not in what everyone sees.
- **Numbers that mean "you have something to do" stay**; counts that only
  describe go.
- **A title is a few words; the question goes beneath it.** What someone
  asked ("Does it make sense to build Delta into collagen as is…") is a
  subtitle at most. The title is "Collagen as a shell around Delta".
- **Plain words for how tickets relate.** Never "grew into", "grew from" or
  "grown": say "follow-up", "came from", "relations".
- **A title names what is measured, in the reader's words.** "Tool calls",
  "Tokens in and out", "Harnesses", "Compactions" — never a metaphor ("who
  does the work", "what the tools cost to carry") or a sentence about the
  app ("what collagen did in Collagen").
- **No subtitle that repeats what is already there.** Not the chart ("which
  tools agents call most" over a bar of tool calls), not the legend ("open
  and closed" over an Open/Closed legend), not the title in more words. A
  subtitle only adds a fact the chart lacks ("15 runs, $2.12").
- **Plain nouns over invented phrases.** Sessions, not "conversations that
  acted in this room"; jobs, not "what collagen ran itself".
- **No dot separators on the web.** " · " between things is for the TUI,
  where space is short. On a page, layout separates them: columns, labels,
  lines of their own. A row of dots reads as AI-made.
- **Nothing shown because the data has it.** Ids, queue order, "answered" on
  something that is plainly answered, the same model on every card: say it
  once where it helps, or not at all.
- **A key hint is the key and a bare verb.** `c copy invite`, `enter open`,
  `esc back` — the object only when the verb alone is unclear. Not a
  sentence about the key ("c copies an invite"), not where it leads ("esc
  back to the list"), not what else could be done.
- **Never second or first person.** Text a person reads names the thing,
  not the reader or the app: "Element", not "You see"; "Added", not "We
  added"; no "you", "your", "you'll", "we", "our", "let's". A legend or a
  heading is a noun; a sentence says what happens ("Disagree opens Which
  option, and why?"), not what someone experiences.
- **The terminal has no room.** A label there is a word or two: a count and
  a noun ("2 relations"), never a phrase ("2 grew from it", "in ♛ epic"). A
  glyph that the tabs already teach needs no word beside it.

Agent-facing text (tool descriptions, outcomes) may explain more — agents
need instructions — but what an agent is told to tell the person is a line.

## Bugs this would have caught

- The assumed-review banner was three lines: who does not use collagen, how
  the AI inferred it, every source read, and what to do — and it was wrong
  about the person. It is now "Assumption-based review by Juicy · 0 of 5 checked".
- A ticket row said "in ♛ Better Review Experience" and "4 grew from it".
  Now "♛ Better Review Experience" and "4 relations".
- The investigation page's first draft showed goal ids, an "Answered" pill
  on every answered goal, "one run after the first", the model on every
  card, "Grew into", and joined everything with dots.

- The footer said "c copies an invite", and a ticket's hint "enter reads the
  why — every decision, how it was steered, and the forks". Now "c copy
  invite" and "enter decisions".

- The Visual's legend read "You see · You do · You get · Goes wrong", and its
  heading "What can someone do now?". Now "Element · Action · Result ·
  Failure" and "Change".

## Checklist

- [ ] Can this text lose half its words and say the same?
- [ ] Does it explain something the reader did not ask about?
- [ ] Does it claim something about a person that is only a guess?
- [ ] On the web: any " · "? Any title that is really the question?
- [ ] Does every title name what is measured? Does any subtitle say what the chart or legend already says?
- [ ] Any "you", "your", "we", "our" or "let's" in what a person reads?
