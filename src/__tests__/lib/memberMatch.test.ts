import { describe, expect, it } from "vitest";
import {
  canReviewReport,
  teamOfPlayer,
  validateMemberMatch,
  validateReportedSets,
  type Lineup,
} from "@/lib/memberMatch";
import { matchTodoKind } from "@/components/matches/MyMatchTodos";
import type { MyOpenMatch } from "@/components/matches/memberMatches";

const lineup: Lineup = { team1: [1, 2], team2: [3, 4] };
const today = "2026-12-24";
const base = {
  team1: { player1Id: 1, player2Id: 2 },
  team2: { player1Id: 3, player2Id: 4 },
  dateLocal: today,
  venue: "Greenfield",
};

describe("teamOfPlayer / canReviewReport", () => {
  it("finds the team", () => {
    expect(teamOfPlayer(lineup, 2)).toBe(1);
    expect(teamOfPlayer(lineup, 3)).toBe(2);
    expect(teamOfPlayer(lineup, 9)).toBeNull();
  });

  it("only the other team may confirm or dispute", () => {
    expect(canReviewReport(lineup, 1, 3)).toBe(true);
    expect(canReviewReport(lineup, 1, 4)).toBe(true);
    expect(canReviewReport(lineup, 1, 1)).toBe(false); // the reporter
    expect(canReviewReport(lineup, 1, 2)).toBe(false); // the reporter's partner
    expect(canReviewReport(lineup, 1, 9)).toBe(false); // not in the match
  });
});

describe("validateMemberMatch", () => {
  it("accepts a scheduled duel and forces the type without an event", () => {
    const r = validateMemberMatch({ ...base, type: "finals" }, { callerId: 1, today });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.type).toBe("duel");
      expect(r.value.eventId).toBeNull();
      expect(r.value.sets).toBeUndefined();
    }
  });

  it("keeps the type with an event", () => {
    const r = validateMemberMatch({ ...base, eventId: 7, type: "semis" }, { callerId: 1, today });
    expect(r.ok && r.value.type).toBe("semis");
  });

  it("requires the caller to play", () => {
    const r = validateMemberMatch(base, { callerId: 9, today });
    expect(r.ok).toBe(false);
  });

  it("rejects duplicate players", () => {
    const r = validateMemberMatch({ ...base, team2: { player1Id: 1, player2Id: 4 } }, { callerId: 1, today });
    expect(r.ok).toBe(false);
  });

  it("bounds the date", () => {
    expect(validateMemberMatch({ ...base, dateLocal: "2026-10-01" }, { callerId: 1, today }).ok).toBe(false);
    expect(validateMemberMatch({ ...base, dateLocal: "2027-03-30" }, { callerId: 1, today }).ok).toBe(false);
    expect(validateMemberMatch({ ...base, dateLocal: "2027-01-10" }, { callerId: 1, today }).ok).toBe(true);
  });

  it("accepts a played match with a clear winner, not in the future", () => {
    const sets = [
      { team1Games: 6, team2Games: 4 },
      { team1Games: 6, team2Games: 3 },
    ];
    expect(validateMemberMatch({ ...base, sets }, { callerId: 1, today }).ok).toBe(true);
    expect(validateMemberMatch({ ...base, dateLocal: "2026-12-26", sets }, { callerId: 1, today }).ok).toBe(false);
    expect(
      validateMemberMatch({ ...base, sets: [{ team1Games: 6, team2Games: 4 }, { team1Games: 3, team2Games: 6 }] }, { callerId: 1, today }).ok,
    ).toBe(false);
  });
});

describe("validateReportedSets", () => {
  it("needs sets with a winner", () => {
    expect(validateReportedSets({}).ok).toBe(false);
    expect(validateReportedSets({ sets: [{ team1Games: 6, team2Games: 6 }] }).ok).toBe(false);
    expect(validateReportedSets({ sets: [{ team1Games: 2, team2Games: 6 }, { team1Games: 4, team2Games: 6 }] }).ok).toBe(true);
  });
});

describe("matchTodoKind", () => {
  const m = (over: Partial<MyOpenMatch>): MyOpenMatch => ({
    matchId: 1,
    dateLocal: today,
    timeLocal: null,
    venue: null,
    type: "duel",
    eventId: null,
    team1: [1, 2],
    team2: [3, 4],
    myTeam: 1,
    createdByMe: false,
    report: null,
    ...over,
  });
  const report = (reportedTeam: 1 | 2, status: "pending" | "disputed" = "pending") => ({
    sets: [{ team1Games: 6, team2Games: 1 }],
    reportedTeam,
    status,
    note: null,
    byMe: false,
  });

  it("asks the other team to confirm and the reporters to wait", () => {
    expect(matchTodoKind(m({ report: report(2) }), today)).toBe("confirm");
    expect(matchTodoKind(m({ report: report(1) }), today)).toBe("waiting");
    expect(matchTodoKind(m({ report: report(1, "disputed") }), today)).toBe("disputed");
  });

  it("asks for a score once played, nothing before", () => {
    expect(matchTodoKind(m({}), today)).toBe("post");
    expect(matchTodoKind(m({ dateLocal: "2026-12-30" }), today)).toBeNull();
  });
});
