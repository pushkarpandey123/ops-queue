import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import seedData from "@/data/seed.json";

export type Skill = "api" | "ui" | "data" | "security";
export type UnassignedReason = "no_matching_skill" | "no_capacity";

export interface AgentRecord {
  id: string;
  name: string;
  skills: string[];
  capacityPoints: number;
}

export interface RequestRecord {
  id: string;
  title: string;
  priority: 1 | 2 | 3;
  createdAt: string;
  skill: Skill;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

const globalForDb = globalThis as typeof globalThis & {
  __opsQueueDb?: Database.Database;
};

function getDbPath(): string {
  if (process.env.OPS_QUEUE_DB_PATH) {
    return process.env.OPS_QUEUE_DB_PATH;
  }
  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, "ops-queue.db");
}

export function getDb(): Database.Database {
  const dbPath = getDbPath();
  const isMemory = dbPath === ":memory:";

  if (!isMemory && globalForDb.__opsQueueDb) {
    return globalForDb.__opsQueueDb;
  }

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      skills_json TEXT NOT NULL,
      capacity_points INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      priority INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      skill TEXT NOT NULL,
      effort_points INTEGER NOT NULL,
      assigned_agent_id TEXT,
      unassigned_reason TEXT
    );
  `);

  seedIfNeeded(db);

  if (!isMemory) {
    globalForDb.__opsQueueDb = db;
  }
  return db;
}

function seedIfNeeded(db: Database.Database): void {
  const seeded = db
    .prepare("SELECT value FROM meta WHERE key = 'seeded'")
    .get() as { value: string } | undefined;

  if (seeded?.value === "1") return;

  const insertAgent = db.prepare(
    "INSERT OR IGNORE INTO agents (id, name, skills_json, capacity_points) VALUES (?, ?, ?, ?)"
  );
  const insertRequest = db.prepare(
    `INSERT OR IGNORE INTO requests
     (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason)
     VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`
  );

  const tx = db.transaction(() => {
    for (const agent of seedData.agents) {
      insertAgent.run(agent.id, agent.name, JSON.stringify(agent.skills), agent.capacityPoints);
    }
    for (const req of seedData.requests) {
      insertRequest.run(
        req.id,
        req.title,
        req.priority,
        req.createdAt,
        req.skill,
        req.effortPoints
      );
    }
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1')").run();
  });

  tx();
}

export function listAgents(db: Database.Database = getDb()): AgentRecord[] {
  const rows = db
    .prepare("SELECT id, name, skills_json, capacity_points FROM agents ORDER BY id ASC")
    .all() as Array<{ id: string; name: string; skills_json: string; capacity_points: number }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    skills: JSON.parse(r.skills_json) as string[],
    capacityPoints: r.capacity_points,
  }));
}

export function listRequests(db: Database.Database = getDb()): RequestRecord[] {
  const rows = db
    .prepare(
      `SELECT id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason
       FROM requests`
    )
    .all() as Array<{
    id: string;
    title: string;
    priority: 1 | 2 | 3;
    created_at: string;
    skill: Skill;
    effort_points: number;
    assigned_agent_id: string | null;
    unassigned_reason: UnassignedReason | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    priority: r.priority,
    createdAt: r.created_at,
    skill: r.skill,
    effortPoints: r.effort_points,
    assignedAgentId: r.assigned_agent_id,
    unassignedReason: r.unassigned_reason,
  }));
}