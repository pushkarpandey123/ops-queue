import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, listRequests } from "@/lib/db";
import { createRequestSchema } from "@/lib/assignment";



export async function GET() {
  try {
    const db = getDb();
    return NextResponse.json({ requests: listRequests(db) });
  } catch (error) {
    console.error("GET /api/requests failed:", error);
    return NextResponse.json(
      { error: "Failed to load requests." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body." },
      { status: 400 }
    );
  }

  const parsed = createRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid request payload.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const id = `R-${suffix}`;
    const createdAt = new Date().toISOString();
    const { title, priority, skill, effortPoints } = parsed.data;

    db.prepare(
      `INSERT INTO requests
       (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`
    ).run(id, title, priority, createdAt, skill, effortPoints);

    return NextResponse.json(
      {
        request: {
          id,
          title,
          priority,
          createdAt,
          skill,
          effortPoints,
          assignedAgentId: null,
          unassignedReason: null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/requests failed:", error);
    return NextResponse.json(
      { error: "Failed to create request." },
      { status: 500 }
    );
  }
}