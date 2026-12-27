"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Skill = "api" | "ui" | "data" | "security";
type UnassignedReason = "no_matching_skill" | "no_capacity";

interface AgentView {
  id: string;
  name: string;
  skills: string[];
  capacityPoints: number;
  remainingCapacity: number;
  usedCapacity: number;
}

interface RequestItem {
  id: string;
  title: string;
  priority: 1 | 2 | 3;
  createdAt: string;
  skill: Skill;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

interface QueueSummary {
  totalRequests: number;
  assignedCount: number;
  unassignedCount: number;
}

interface AssignSummary {
  assignedCount: number;
  newlyAssignedCount: number;
  newlyAssignedIds: string[];
  unassignedIds: string[];
  unassignedCount: number;
}

const PRIORITY_LABELS: Record<1 | 2 | 3, string> = {
  1: "P1 - Urgent",
  2: "P2 - Normal",
  3: "P3 - Low",
};

const REASON_LABELS: Record<UnassignedReason, string> = {
  no_matching_skill: "No matching skill",
  no_capacity: "No capacity",
};

export default function HomePage() {
  const [agents, setAgents] = useState<AgentView[]>([]);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [summary, setSummary] = useState<QueueSummary>({
    totalRequests: 0,
    assignedCount: 0,
    unassignedCount: 0,
  });

  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [assignmentFilter, setAssignmentFilter] = useState<string>("all");

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<1 | 2 | 3>(2);
  const [skill, setSkill] = useState<Skill>("api");
  const [effortPoints, setEffortPoints] = useState<number>(2);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lastAssignSummary, setLastAssignSummary] = useState<AssignSummary | null>(null);

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of agents) {
      map.set(a.id, `${a.name} (${a.id})`);
    }
    return map;
  }, [agents]);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/queue", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load queue.");
      }
      setAgents(data.agents ?? []);
      setRequests(data.requests ?? []);
      setSummary(
        data.summary ?? {
          totalRequests: 0,
          assignedCount: 0,
          unassignedCount: 0,
        }
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
  let active = true;

  fetch("/api/queue", { cache: "no-store" })
    .then(async (res) => {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load queue.");
      }
      return data;
    })
    .then((data) => {
      if (!active) return;
      setAgents(data.agents ?? []);
      setRequests(data.requests ?? []);
      setSummary(
        data.summary ?? {
          totalRequests: 0,
          assignedCount: 0,
          unassignedCount: 0,
        }
      );
    })
    .catch((err) => {
      if (!active) return;
      setErrorMsg(err instanceof Error ? err.message : "Failed to load queue.");
    })
    .finally(() => {
      if (active) setLoading(false);
    });

  return () => {
    active = false;
  };
}, []);

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const trimmed = title.trim();
    if (trimmed.length < 3 || trimmed.length > 120) {
      setErrorMsg("Title must be between 3 and 120 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          priority,
          skill,
          effortPoints: Number(effortPoints),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not create request.");
      }
      setTitle("");
      setStatusMsg(`Added request ${data.request.id}.`);
      await loadQueue();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create request.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRunAssignment() {
    setErrorMsg(null);
    setStatusMsg(null);
    setAssigning(true);
    try {
      const res = await fetch("/api/assign", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Assignment run failed.");
      }
      const runSummary = data.summary as AssignSummary;
      setLastAssignSummary(runSummary);
      setStatusMsg(
        `Assignment complete: ${runSummary.assignedCount} total assigned (${runSummary.newlyAssignedCount} new), ${runSummary.unassignedCount} unassigned.`
      );
      await loadQueue();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Assignment run failed.");
    } finally {
      setAssigning(false);
    }
  }

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (priorityFilter !== "all" && String(req.priority) !== priorityFilter) {
        return false;
      }
      if (assignmentFilter === "assigned" && !req.assignedAgentId) {
        return false;
      }
      if (assignmentFilter === "unassigned" && req.assignedAgentId !== null) {
        return false;
      }
      return true;
    });
  }, [requests, priorityFilter, assignmentFilter]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              QuickOps Triage
            </p>
            <h1 className="text-2xl font-bold tracking-tight">Ops Queue</h1>
            <p className="text-sm text-slate-600">
              Deterministic request assignment across agents with skill and capacity checks.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunAssignment}
            disabled={assigning || loading}
            className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {assigning ? "Running assignment..." : "Run assignment"}
          </button>
        </header>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {errorMsg}
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <p className="font-medium">{statusMsg}</p>
            {lastAssignSummary && lastAssignSummary.unassignedIds.length > 0 && (
              <p className="mt-1 text-xs text-emerald-800">
                Unassigned IDs: {lastAssignSummary.unassignedIds.join(", ")}
              </p>
            )}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Total Requests</p>
            <p className="mt-1 text-2xl font-bold">{summary.totalRequests}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Assigned</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{summary.assignedCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Unassigned</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{summary.unassignedCount}</p>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold">Agents &amp; Capacity</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {agent.name} ({agent.id})
                  </span>
                  <span className="text-xs font-medium text-slate-700">
                    {agent.remainingCapacity}/{agent.capacityPoints} left
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Skills: {agent.skills.join(", ")}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold">Add Request</h2>
          <form
            onSubmit={handleCreateRequest}
            className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="lg:col-span-2">
              <label htmlFor="title" className="block text-xs font-medium text-slate-700">
                Title (3-120 chars)
              </label>
              <input
                id="title"
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Fix webhook retry queue"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="priority" className="block text-xs font-medium text-slate-700">
                Priority
              </label>
              <select
                id="priority"
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                <option value={1}>1 (High)</option>
                <option value={2}>2 (Medium)</option>
                <option value={3}>3 (Low)</option>
              </select>
            </div>

            <div>
              <label htmlFor="skill" className="block text-xs font-medium text-slate-700">
                Skill
              </label>
              <select
                id="skill"
                value={skill}
                onChange={(e) => setSkill(e.target.value as Skill)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                <option value="api">api</option>
                <option value="ui">ui</option>
                <option value="data">data</option>
                <option value="security">security</option>
              </select>
            </div>

            <div>
              <label htmlFor="effort" className="block text-xs font-medium text-slate-700">
                Effort (1-5)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="effort"
                  type="number"
                  min={1}
                  max={5}
                  value={effortPoints}
                  onChange={(e) => setEffortPoints(Number(e.target.value))}
                  className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? "Adding..." : "Add"}
                </button>
              </div>
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold">
              Queue ({filteredRequests.length} shown)
            </h2>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="all">All priorities</option>
                <option value="1">Priority 1</option>
                <option value="2">Priority 2</option>
                <option value="3">Priority 3</option>
              </select>

              <select
                aria-label="Filter by assignment status"
                value={assignmentFilter}
                onChange={(e) => setAssignmentFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="assigned">Assigned</option>
                <option value="unassigned">Unassigned</option>
              </select>
            </div>
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading queue...</p>
          ) : filteredRequests.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No requests match the current filters.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead>
                  <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">ID</th>
                    <th className="py-2.5 pr-4">Request</th>
                    <th className="py-2.5 pr-4">Priority</th>
                    <th className="py-2.5 pr-4">Skill</th>
                    <th className="py-2.5 pr-4">Effort</th>
                    <th className="py-2.5 pr-4">Assignment / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRequests.map((req) => (
                    <tr key={req.id} className="align-top">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-700">
                        {req.id}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">{req.title}</div>
                        <div className="text-xs text-slate-500">{req.createdAt}</div>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800">
                          {PRIORITY_LABELS[req.priority]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-mono text-xs">
                        {req.skill}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">{req.effortPoints}</td>
                      <td className="py-3 pr-4">
                        {req.assignedAgentId ? (
                          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                            {agentNameById.get(req.assignedAgentId) ?? req.assignedAgentId}
                          </span>
                        ) : req.unassignedReason ? (
                          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            {REASON_LABELS[req.unassignedReason]} ({req.unassignedReason})
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}