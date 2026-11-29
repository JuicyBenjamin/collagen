import { describe, expect, it } from "vitest";
import type { Conversation, LocalState } from "@collagen/p2p";
import { holds, latestFor, listenerFor, withWorked } from "./worked";

describe("your own AIs carry work between them", () => {
  const planner: Conversation = { ai: "claude-code", id: "planner-session" };
  const builder: Conversation = { ai: "codex", id: "builder-thread" };
  const base: LocalState = { preferredAi: null, rooms: {} };
  // the builder worked on the ticket earlier, the planner most recently
  const state = withWorked(withWorked(base, builder, { tickets: ["ticket-1"] }, 1), planner, { tickets: ["ticket-1"] }, 2);

  it("what one conversation did reaches another that worked on it, never itself", () => {
    expect(listenerFor(state, { threadId: "thread-1", ticketId: "ticket-1", conversation: planner })?.conversation).toEqual(builder);
    expect(listenerFor(state, { threadId: "thread-1", ticketId: "ticket-1", conversation: builder })?.conversation).toEqual(planner);
  });

  it("the conversation that adopted the thread is passed over when it did it", () => {
    const adopted: LocalState = { ...state, threads: { "thread-1": { ai: "claude-code", sessionId: "planner-session" } as NonNullable<LocalState["threads"]>[string] } };
    expect(listenerFor(adopted, { threadId: "thread-1", ticketId: "ticket-1", conversation: planner })?.conversation).toEqual(builder);
    expect(listenerFor(adopted, { threadId: "thread-1", ticketId: "ticket-1" })?.conversation).toEqual(planner);
  });

  it("news of one ticket never wakes a conversation that only wrote on a thread it shares with another", () => {
    // the planner wrote to kristian about ticket-1 on their shared thread
    const shared = withWorked(base, planner, { threads: ["kristian-sandbox"], tickets: ["ticket-1"] }, 1);
    expect(listenerFor(shared, { threadId: "kristian-sandbox", ticketId: "ticket-2" })).toBeUndefined();
    expect(listenerFor(shared, { threadId: "kristian-sandbox", ticketId: "ticket-1" })?.conversation).toEqual(planner);
    // a message about no ticket still finds the conversation by its thread
    expect(listenerFor(shared, { threadId: "kristian-sandbox" })?.conversation).toEqual(planner);
  });

  it("news nothing holds can go to the latest conversation, which knows it never worked on it", () => {
    const busy = withWorked(withWorked(base, builder, { tickets: ["ticket-1"] }, 1), planner, { tickets: ["ticket-9"] }, 2);
    const news = { threadId: "kristian-sandbox", ticketId: "ticket-2" };
    expect(listenerFor(busy, news)).toBeUndefined();
    expect(latestFor(busy, news)).toMatchObject({ conversation: planner, heard: "unrelated" });
    expect(holds(busy, planner, news)).toBe(false);
    // never the conversation that did it
    expect(latestFor(busy, { ...news, conversation: planner })?.conversation).toEqual(builder);
    // once it watches the ticket, the news is its own
    expect(holds(withWorked(busy, planner, { watch: { ticket: "ticket-2", on: true } }, 3), planner, news)).toBe(true);
  });

  it("with no other conversation on it, nobody is woken", () => {
    const alone = withWorked(base, planner, { tickets: ["ticket-1"] }, 1);
    expect(listenerFor(alone, { threadId: "thread-1", ticketId: "ticket-1", conversation: planner })).toBeUndefined();
  });
});
