import { NextResponse } from "next/server";
import { getDb, listAgents, listRequests } from "@/lib/db";
import { computeRemainingCapacities, runAssignmentInDb } from "@/lib/assignment";



export async function POST() {
  try {
    const db = getDb();
    const result = runAssignmentInDb(db);
    const agents = listAgents(db);
    const requests = listRequests(db);
    const remainingByAgent = computeRemainingCapacities(agents, requests);

    return NextResponse.json({
      summary: {
        assignedCount: result.assignedCount,
        newlyAssignedCount: result.newlyAssignedIds.length,
        newlyAssignedIds: result.newlyAssignedIds,
        unassignedIds: result.unassignedIds,
        unassignedCount: result.unassignedIds.length,
      },
      agents: agents.map((a) => ({
        ...a,
        remainingCapacity: remainingByAgent.get(a.id) ?? a.capacityPoints,
      })),
      requests,
    });
  } catch (error) {
    console.error("POST /api/assign failed:", error);
    return NextResponse.json(
      { error: "Failed to run assignment." },
      { status: 500 }
    );
  }
}