import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as db from "./db";

describe("nullable team role persistence", () => {
  it.each([undefined, null, "member", "admin", "owner"] as const)(
    "upsert role %s obeys undefined-preserve/null-clear",
    async (teamRole) => {
      const openId = `team-role-${String(teamRole)}-${Date.now()}-${Math.random()}`;
      await db.upsertUser({ openId, teamRole: "member", name: "Pat" });
      await db.upsertUser({ openId, teamRole });
      const user = await db.getUserByOpenId(openId);
      expect(user).toBeTruthy();
      if (teamRole === undefined) {
        expect(user?.teamRole).toBe("member");
      } else {
        expect(user?.teamRole).toBe(teamRole);
      }
    }
  );

  it("retains lastSignedIn semantics independent of teamRole", async () => {
    const openId = `team-signed-${Date.now()}`;
    const date = new Date("2026-01-01T00:00:00Z");
    await db.upsertUser({ openId, teamRole: "member", lastSignedIn: date });
    const user = await db.getUserByOpenId(openId);
    expect(user?.teamRole).toBe("member");
    expect(user?.lastSignedIn.toISOString()).toBe(date.toISOString());
  });

  it("createUserIfAbsent inserts once and treats unique conflicts as already present", async () => {
    const openId = `team-create-${Date.now()}`;
    expect(await db.createUserIfAbsent({ openId, teamRole: "owner", name: "Alice" })).toEqual({
      inserted: true,
    });
    expect(await db.createUserIfAbsent({ openId, teamRole: "member" })).toEqual({
      inserted: false,
    });
  });

  it.each([null, "admin"] as const)(
    "conditions a refresh on openId and observed role %s",
    async (previous) => {
      const openId = `team-refresh-${String(previous)}-${Date.now()}`;
      await db.createUserIfAbsent({ openId, teamRole: previous });
      const date = new Date("2026-01-01T00:00:00Z");
      expect(await db.updateUserTeamRole(openId, previous, "member", date)).toEqual({
        updated: true,
      });
      expect(await db.updateUserTeamRole(openId, previous, null, date)).toEqual({
        updated: false,
      });
    }
  );

  it("keeps baseline SQL, snapshot and ORM columns aligned with single nullable teamRole", async () => {
    const { users } = await import("../drizzle/schema");
    const snapshot = JSON.parse(
      fs.readFileSync(new URL("../drizzle/meta/0000_snapshot.json", import.meta.url), "utf8")
    );
    const sql = fs.readFileSync(new URL("../drizzle/0000_pg_baseline.sql", import.meta.url), "utf8");
    expect(users.teamRole.getSQLType()).toBe("varchar(64)");
    expect(users.teamRole.notNull).toBe(false);
    expect(snapshot.dialect).toBe("postgresql");
    expect(snapshot.tables["public.users"].columns.teamRole).toMatchObject({
      type: "varchar(64)",
      notNull: false,
    });
    expect(sql).toMatch(/"teamRole" varchar\(64\),/);
  });
});
