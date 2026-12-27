import { z } from "zod";
import type Database from "better-sqlite3";
import {
  getDb,
  listAgents,
  listRequests,
  type AgentRecord,
  type RequestRecord,
  type Skill,
  type UnassignedReason,
} from "./db";

export const VALID_SKILLS: readonly Skill[] = ["api", "ui", "data", "security"];

export const createRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(120, "Title must be at most 120 characters."),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  skill: z.enum(["api", "ui", "data", "security"]),
  effortPoints: z.number().int().min(1).max(5),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;

export interface AssignmentRunResult {
  assignedCount: number;
  unassignedIds: string[];
  newlyAssignedIds: string[];
}

export function computeRemainingCapacities(
  agents: AgentRecord[],
  requests: RequestRecord[]
): Map<string, number> {
  const remaining = new Map<string, number>();
  for (const agent of agents) {
    remaining.set(agent.id, agent.capacityPoints);
  }

  for (const req of requests) {
    if (req.assignedAgentId && remaining.has(req.assignedAgentId)) {
      const current = remaining.get(req.assignedAgentId)!;
      remaining.set(req.assignedAgentId, current - req.effortPoints);
    }
  }

  return remaining;
}

export function compareRequestsForAssignment(a: RequestRecord, b: RequestRecord): number {
  if (a.priority !== b.priority) {
    return a.priority - b.priority;
  }
  const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.id.localeCompare(b.id);
}

export function runAssignmentOnState(
  agents: AgentRecord[],
  requests: RequestRecord[]
): { updatedRequests: RequestRecord[]; result: AssignmentRunResult } {
  const remainingByAgent = computeRemainingCapacities(agents, requests);
  const nextRequests = requests.map((r) => ({ ...r }));

  // Already assigned requests are never modified (idempotency).
  const pending = nextRequests
    .filter((r) => r.assignedAgentId === null)
    .sort(compareRequestsForAssignment);

  const newlyAssignedIds: string[] = [];

  for (const req of pending) {
    const skillAgents = agents.filter((a) => a.skills.includes(req.skill));
    if (skillAgents.length === 0) {
      req.unassignedReason = "no_matching_skill" satisfies UnassignedReason;
      continue;
    }

    const eligible = skillAgents
      .map((agent) => {
        const currentRemaining = remainingByAgent.get(agent.id) ?? 0;
        const afterRemaining = currentRemaining - req.effortPoints;
        return { agent, currentRemaining, afterRemaining };
      })
      .filter((entry) => entry.currentRemaining >= req.effortPoints);

    if (eligible.length === 0) {
      req.unassignedReason = "no_capacity" satisfies UnassignedReason;
      continue;
    }

    eligible.sort((a, b) => {
      if (b.afterRemaining !== a.afterRemaining) {
        return b.afterRemaining - a.afterRemaining;
      }
      return a.agent.id.localeCompare(b.agent.id);
    });

    const chosen = eligible[0].agent;
    req.assignedAgentId = chosen.id;
    req.unassignedReason = null;
    remainingByAgent.set(chosen.id, eligible[0].afterRemaining);
    newlyAssignedIds.push(req.id);
  }

  const assignedCount = nextRequests.filter((r) => r.assignedAgentId !== null).length;
  const unassignedIds = nextRequests
    .filter((r) => r.assignedAgentId === null)
    .map((r) => r.id)
    .sort((a, b) => a.localeCompare(b));

  return {
    updatedRequests: nextRequests,
    result: {
      assignedCount,
      unassignedIds,
      newlyAssignedIds,
    },
  };
}

export function runAssignmentInDb(db: Database.Database = getDb()): AssignmentRunResult {
  const agents = listAgents(db);
  const requests = listRequests(db);
  const { updatedRequests, result } = runAssignmentOnState(agents, requests);

  const updateStmt = db.prepare(
    `UPDATE requests
     SET assigned_agent_id = ?, unassigned_reason = ?
     WHERE id = ?`
  );

  const tx = db.transaction(() => {
    for (const req of updatedRequests) {
      updateStmt.run(req.assignedAgentId, req.unassignedReason, req.id);
    }
  });

  tx();
  return result;
}