import { describe, expect, it } from "vitest";
import seedData from "../data/seed.json";
import type { AgentRecord, RequestRecord, Skill } from "./db";
import { runAssignmentOnState } from "./assignment";

function makeAgents(): AgentRecord[] {
  return seedData.agents.map((a) => ({
    id: a.id,
    name: a.name,
    skills: [...a.skills],
    capacityPoints: a.capacityPoints,
  }));
}

function makeRequests(): RequestRecord[] {
  return seedData.requests.map((r) => ({
    id: r.id,
    title: r.title,
    priority: r.priority as 1 | 2 | 3,
    createdAt: r.createdAt,
    skill: r.skill as Skill,
    effortPoints: r.effortPoints,
    assignedAgentId: null,
    unassignedReason: null,
  }));
}

describe("assignment engine", () => {
  it("marks missing skills as no_matching_skill and low capacity as no_capacity", () => {
    const { updatedRequests, result } = runAssignmentOnState(makeAgents(), makeRequests());
    const byId = new Map(updatedRequests.map((r) => [r.id, r]));

    expect(byId.get("R105")?.assignedAgentId).toBeNull();
    expect(byId.get("R105")?.unassignedReason).toBe("no_matching_skill");

    expect(byId.get("R106")?.assignedAgentId).toBeNull();
    expect(byId.get("R106")?.unassignedReason).toBe("no_capacity");

    expect(byId.get("R108")?.assignedAgentId).toBeNull();
    expect(byId.get("R108")?.unassignedReason).toBe("no_capacity");

    expect(result.assignedCount).toBe(6);
  });

  it("breaks capacity ties by lowest agent id", () => {
    const agents: AgentRecord[] = [
      { id: "A2", name: "Dev", skills: ["data"], capacityPoints: 4 },
      { id: "A1", name: "Anika", skills: ["data"], capacityPoints: 4 },
    ];
    const requests: RequestRecord[] = [
      {
        id: "R1",
        title: "Export fix",
        priority: 1,
        createdAt: "2026-11-10T09:00:00Z",
        skill: "data",
        effortPoints: 2,
        assignedAgentId: null,
        unassignedReason: null,
      },
    ];

    const { updatedRequests } = runAssignmentOnState(agents, requests);
    expect(updatedRequests[0].assignedAgentId).toBe("A1");
  });

  it("is idempotent on repeated runs and preserves existing assignments", () => {
    const first = runAssignmentOnState(makeAgents(), makeRequests());
    const second = runAssignmentOnState(makeAgents(), first.updatedRequests);

    expect(second.updatedRequests).toEqual(first.updatedRequests);
    expect(second.result.newlyAssignedIds).toEqual([]);
    expect(second.result.assignedCount).toBe(first.result.assignedCount);
  });
});