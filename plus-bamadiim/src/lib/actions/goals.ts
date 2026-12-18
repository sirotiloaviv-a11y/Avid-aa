"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction } from "../actions";
import { audit } from "../audit";
import { israelParts, israelMidnight } from "../time";
import { runForecast, type ForecastInputs } from "../forecast";

export async function saveGoalAction(input: { metric: string; period: string; target: number; employeeId?: string }) {
  return runAction(async () => {
    const user = await requireUser("company.goals.manage");
    const d = z.object({ metric: z.enum(["REVENUE", "PROFIT", "SUBSCRIBERS", "LEADS", "DEALS", "CONVERSION"]), period: z.enum(["DAILY", "MONTHLY", "YEARLY"]), target: z.number().positive().max(1e9), employeeId: z.string().optional() }).parse(input);
    const p = israelParts();
    const startsAt = d.period === "YEARLY" ? israelMidnight(p.year, 0, 1) : d.period === "MONTHLY" ? israelMidnight(p.year, p.month, 1) : israelMidnight(p.year, p.month, p.day);
    const g = await db.goal.create({ data: { metric: d.metric, period: d.period, target: d.target, employeeId: d.employeeId || null, startsAt } });
    await audit({ actorId: user.id, action: "goal.created", entity: "Goal", entityId: g.id, meta: d });
    revalidatePath("/dashboard/goals"); revalidatePath("/dashboard");
  }, "היעד נשמר");
}

export async function deleteGoalAction(id: string) {
  return runAction(async () => {
    const user = await requireUser("company.goals.manage");
    await db.goal.delete({ where: { id } });
    await audit({ actorId: user.id, action: "goal.deleted", entity: "Goal", entityId: id });
    revalidatePath("/dashboard/goals");
  }, "היעד נמחק");
}

export async function saveForecastAction(name: string, inputs: ForecastInputs, months: number) {
  return runAction(async () => {
    const user = await requireUser("company.simulator");
    const n = z.string().trim().min(2).max(80).parse(name);
    const m = z.number().int().min(1).max(60).parse(months);
    const results = { BASE: runForecast(inputs, m, "BASE").at(-1), CONSERVATIVE: runForecast(inputs, m, "CONSERVATIVE").at(-1), OPTIMISTIC: runForecast(inputs, m, "OPTIMISTIC").at(-1) };
    await db.businessForecast.create({ data: { name: n, scenario: "CUSTOM", inputs: { ...inputs, months: m } as never, results: results as never, createdBy: user.id } });
    revalidatePath("/dashboard/simulator");
  }, "התרחיש נשמר (תחזית — לא הבטחה)");
}
