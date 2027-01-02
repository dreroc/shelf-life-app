import { afterEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";

const hasDatabase = true;

function contextFor(user: TrpcContext["user"]): TrpcContext {
  return {
    user,
    req: { headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
    deviceIdPresent: Boolean(user),
    databaseConfigured: true,
  };
}

describe("per-device data separation", () => {
  it("rejects shelf reads when no device user is present", async () => {
    const caller = appRouter.createCaller(contextFor(null));
    await expect(caller.collections.list()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});

describe.skipIf(!hasDatabase)("per-device Postgres isolation", () => {
  const createdUserIds: number[] = [];

  afterEach(async () => {
    createdUserIds.length = 0;
  });

  it("gives two devices separate starter shelves and hides one device's recipes from the other", async () => {
    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-12).padStart(12, "0");
    const openA = `device:aaaaaaaa-aaaa-4aaa-8aaa-${suffix}`;
    const openB = `device:bbbbbbbb-bbbb-4bbb-8bbb-${suffix}`;
    await db.createUserIfAbsent({ openId: openA, name: "Device A", loginMethod: "device" });
    await db.createUserIfAbsent({ openId: openB, name: "Device B", loginMethod: "device" });
    const userA = await db.getUserByOpenId(openA);
    const userB = await db.getUserByOpenId(openB);
    expect(userA && userB).toBeTruthy();
    createdUserIds.push(userA!.id, userB!.id);

    const callerA = appRouter.createCaller(contextFor(userA!));
    const callerB = appRouter.createCaller(contextFor(userB!));

    const shelvesA = await callerA.collections.list();
    const shelvesB = await callerB.collections.list();
    expect(shelvesA.length).toBeGreaterThan(0);
    expect(shelvesB.length).toBeGreaterThan(0);
    expect(shelvesA.map((s) => s.id).sort()).not.toEqual(shelvesB.map((s) => s.id).sort());

    const created = await callerA.recipes.create({
      title: "Device A Only Stew",
      prepMinutes: 5,
      cookMinutes: 10,
      servings: 2,
      difficulty: "Easy",
      ingredients: [{ id: "i1", amount: "1", unit: "cup", item: "beans", note: "" }],
      steps: [{ id: "s1", stepNumber: 1, title: "Simmer", instruction: "Cook the beans.", timerMinutes: 10 }],
      tags: [],
      collectionIds: [],
    });

    const listA = await callerA.recipes.list();
    const listB = await callerB.recipes.list();
    expect(listA.some((recipe) => recipe.id === created.id)).toBe(true);
    expect(listB.some((recipe) => recipe.id === created.id)).toBe(false);
    await expect(callerB.recipes.getById({ id: created.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
