import { describe, it, expect } from "vitest";
import { goalProgress, newMilestones, requiredMonthly, projectedCompletion, MILESTONES } from "@/lib/savings";
import { churnScore, churnLevel, retentionSuggestions } from "@/lib/churn";

describe("Savings goals", () => {
  it("milestones are 50/75/90/100", () => expect([...MILESTONES]).toEqual([50, 75, 90, 100]));
  it("crossing several milestones at once reports each exactly once", () => {
    expect(newMilestones(92, 0)).toEqual([50, 75, 90]);
    expect(newMilestones(92, 90)).toEqual([]);
    expect(newMilestones(100, 90)).toEqual([100]);
  });
  it("progress is clamped 0..100", () => {
    expect(goalProgress(150, 100)).toBe(100);
    expect(goalProgress(-5, 100)).toBe(0);
  });
  it("required monthly amount", () => {
    const now = new Date(2026, 0, 15);
    expect(requiredMonthly(0, 1200, new Date(2027, 0, 15), now)).toBe(100);
  });
  it("no projection when not saving", () => expect(projectedCompletion(0, 1000, 0)).toBeNull());
});

describe("Churn risk (fair retention)", () => {
  const base = { daysInactive: 0, lessonsCompletedLast30: 5, savingsProgressDelta: 5, openComplaints: 0, cancellationRequested: false, failedPayments: 0 };
  it("active customer is low risk", () => expect(churnLevel(churnScore(base))).toBe("low"));
  it("inactive customer with no progress is high risk", () => {
    expect(churnLevel(churnScore({ ...base, daysInactive: 30, lessonsCompletedLast30: 0, savingsProgressDelta: 0, openComplaints: 1 }))).toBe("high");
  });
  it("suggestions respect a cancellation request (no pressure)", () => {
    const s = retentionSuggestions({ ...base, cancellationRequested: true });
    expect(s.join(" ")).toContain("לכבד את בקשת הביטול");
  });
  it("score is bounded", () => expect(churnScore({ daysInactive: 999, lessonsCompletedLast30: 0, savingsProgressDelta: -50, openComplaints: 10, cancellationRequested: true, failedPayments: 10 })).toBeLessThanOrEqual(100));
});
