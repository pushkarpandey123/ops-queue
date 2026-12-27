import { NextResponse } from "next/server";
import { getDb, listAgents, listRequests } from "@/lib/db";
import { computeRemainingCapacities } from "@/lib/assignment";



export async function GET() {
  try {
    const db = getDb();
    const agents = listAgents(db);
    const requests = listRequests(db);
    const remainingByAgent = computeRemainingCapacities(agents, requests);

    const agentsWithCapacity = agents.map((agent) => {
      const remainingCapacity = remainingByAgent.get(agent.id) ?? agent.capacityPoints;
      return {
        ...agent,
        remainingCapacity,
        usedCapacity: agent.capacityPoints - remainingCapacity,
      };
    });

    const sortedRequests = [...requests].sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
      if (timeDiff !== 0) return timeDiff;
      return a.id.localeCompare(b.id);
    });

    const assignedCount = requests.filter((r) => r.assignedAgentId !== null).length;
    const unassignedCount = requests.length - assignedCount;

    return NextResponse.json({
      agents: agentsWithCapacity,
      requests: sortedRequests,
      summary: {
        totalRequests: requests.length,
        assignedCount,
        unassignedCount,
      },
    });
  } catch (error) {
    console.error("GET /api/queue failed:", error);
    return NextResponse.json(
      { error: "Failed to load queue state." },
      { status: 500 }
    );
  }
}
