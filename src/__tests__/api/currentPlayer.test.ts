import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { selectPlayerForUser } from "@/app/api/_lib/currentPlayer";

type Row = { player_id: number; auth_user_id: string | null; email: string | null };

/** A tiny fake of `from("players").select().eq(col, val).maybeSingle()`. */
function fakeDb(rows: Row[], failIdColumn = false) {
  const calls: string[] = [];
  const db = {
    from: () => ({
      select: () => ({
        eq: (col: keyof Row, val: string) => ({
          maybeSingle: async () => {
            calls.push(col);
            if (failIdColumn && col === "auth_user_id") {
              return { data: null, error: { message: "column does not exist" } };
            }
            return { data: rows.find((r) => r[col] === val) ?? null, error: null };
          },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
  return { db, calls };
}

describe("selectPlayerForUser", () => {
  it("matches by auth user id first", async () => {
    const { db, calls } = fakeDb([
      { player_id: 1, auth_user_id: "u1", email: "old@x.test" },
      { player_id: 2, auth_user_id: null, email: "new@x.test" },
    ]);
    const { data } = await selectPlayerForUser(db, { id: "u1", email: "new@x.test" }, "player_id");
    expect(data?.player_id).toBe(1);
    expect(calls).toEqual(["auth_user_id"]);
  });

  it("falls back to the email for rows not linked yet", async () => {
    const { db, calls } = fakeDb([{ player_id: 2, auth_user_id: null, email: "a@x.test" }]);
    const { data } = await selectPlayerForUser(db, { id: "u9", email: " a@x.test " }, "player_id");
    expect(data?.player_id).toBe(2);
    expect(calls).toEqual(["auth_user_id", "email"]);
  });

  it("falls back to the email when the id query fails", async () => {
    const { db } = fakeDb([{ player_id: 3, auth_user_id: null, email: "b@x.test" }], true);
    const { data, error } = await selectPlayerForUser(db, { id: "u1", email: "b@x.test" }, "player_id");
    expect(data?.player_id).toBe(3);
    expect(error).toBeNull();
  });

  it("returns nothing without a user or a match", async () => {
    const { db } = fakeDb([]);
    expect((await selectPlayerForUser(db, null, "player_id")).data).toBeNull();
    expect((await selectPlayerForUser(db, { id: "u1", email: null }, "player_id")).data).toBeNull();
  });
});
