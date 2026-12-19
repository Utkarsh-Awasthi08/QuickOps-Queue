"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Request as QueueRequest, Skill } from "@/lib/types";

interface AgentWithRemaining {
    id: string;
    name: string;
    skills: Skill[];
    capacityPoints: number;
    remainingCapacity: number;
}

interface AssignSummary {
    assignedCount: number;
    unassignedIds: string[];
}

const PRIORITY_LABELS: Record<1 | 2 | 3, { label: string; className: string }> = {
    1: { label: "P1 · High", className: "bg-red-100 text-red-800 border-red-200" },
    2: { label: "P2 · Medium", className: "bg-amber-100 text-amber-800 border-amber-200" },
    3: { label: "P3 · Low", className: "bg-slate-100 text-slate-700 border-slate-200" },
};

const REASON_LABELS: Record<string, string> = {
    no_matching_skill: "No matching skill",
    no_capacity: "No capacity",
};

interface QueueResponse {
    agents: AgentWithRemaining[];
    requests: QueueRequest[];
}

async function loadQueueData(): Promise<QueueResponse> {
    const res = await fetch("/api/queue", { cache: "no-store" });
    if (!res.ok) {
        throw new Error(`Failed to load queue (HTTP ${res.status})`);
    }
    return (await res.json()) as QueueResponse;
}

export default function OpsQueueDashboard() {
    const [agents, setAgents] = useState<AgentWithRemaining[]>([]);
    const [requests, setRequests] = useState<QueueRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [priorityFilter, setPriorityFilter] = useState<"all" | "1" | "2" | "3">("all");
    const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all");

    const [title, setTitle] = useState("");
    const [priority, setPriority] = useState<1 | 2 | 3>(2);
    const [skill, setSkill] = useState<Skill>("api");
    const [effortPoints, setEffortPoints] = useState<number>(2);
    const [submitting, setSubmitting] = useState(false);
    const [formErrors, setFormErrors] = useState<string[]>([]);
    const [formSuccess, setFormSuccess] = useState<string | null>(null);

    const [assigning, setAssigning] = useState(false);
    const [assignFeedback, setAssignFeedback] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);

    const fetchQueue = useCallback(async () => {
        try {
            setLoadError(null);
            const data = await loadQueueData();
            setAgents(data.agents);
            setRequests(data.requests);
            return data;
        } catch (err) {
            setLoadError(err instanceof Error ? err.message : "Failed to load queue.");
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;

        loadQueueData()
            .then((data) => {
                if (!active) return;
                setLoadError(null);
                setAgents(data.agents);
                setRequests(data.requests);
            })
            .catch((err) => {
                if (!active) return;
                setLoadError(err instanceof Error ? err.message : "Failed to load queue.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const agentById = useMemo(
        () => new Map(agents.map((a) => [a.id, a])),
        [agents]
    );

    const filteredRequests = useMemo(() => {
        return requests.filter((req) => {
            if (priorityFilter !== "all" && String(req.priority) !== priorityFilter) {
                return false;
            }
            if (assignmentFilter === "assigned" && req.assignedAgentId === null) {
                return false;
            }
            if (assignmentFilter === "unassigned" && req.assignedAgentId !== null) {
                return false;
            }
            return true;
        });
    }, [requests, priorityFilter, assignmentFilter]);

    async function handleCreateRequest(e: React.FormEvent) {
        e.preventDefault();
        setFormErrors([]);
        setFormSuccess(null);

        const trimmed = title.trim();
        if (trimmed.length < 3 || trimmed.length > 120) {
            setFormErrors(["Title must be between 3 and 120 characters."]);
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
                    effortPoints,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                setFormErrors(
                    Array.isArray(data.details)
                        ? data.details
                        : [data.error || "Could not create request."]
                );
                return;
            }

            setTitle("");
            setPriority(2);
            setSkill("api");
            setEffortPoints(2);
            setFormSuccess(`Created request ${data.id}: "${data.title}".`);
            await fetchQueue();
        } catch {
            setFormErrors(["Network error while creating request."]);
        } finally {
            setSubmitting(false);
        }
    }

    async function handleRunAssignment() {
        setAssigning(true);
        setAssignFeedback(null);

        try {
            const res = await fetch("/api/assign", { method: "POST" });
            const data = (await res.json()) as AssignSummary & { error?: string };

            if (!res.ok) {
                setAssignFeedback({
                    type: "error",
                    message: data.error || "Failed to run assignment.",
                });
                return;
            }

            const refreshed = await fetchQueue();
            const unassignedReqs = (refreshed?.requests ?? []).filter(
                (r) => r.assignedAgentId === null
            );

            const noSkillCount = unassignedReqs.filter(
                (r) => r.unassignedReason === "no_matching_skill"
            ).length;
            const noCapCount = unassignedReqs.filter(
                (r) => r.unassignedReason === "no_capacity"
            ).length;

            const reasonParts: string[] = [];
            if (noSkillCount > 0) reasonParts.push(`${noSkillCount} no matching skill`);
            if (noCapCount > 0) reasonParts.push(`${noCapCount} no capacity`);

            const unassignedDetail =
                data.unassignedIds.length > 0
                    ? reasonParts.length > 0
                        ? `${data.unassignedIds.length} remain unassigned (${reasonParts.join(", ")}).`
                        : `${data.unassignedIds.length} remain unassigned.`
                    : "All requests are assigned.";

            setAssignFeedback({
                type: "success",
                message: `Assigned ${data.assignedCount} request${data.assignedCount === 1 ? "" : "s"}. ${unassignedDetail}`,
            });
        } catch {
            setAssignFeedback({
                type: "error",
                message: "Network error while running assignment.",
            });
        } finally {
            setAssigning(false);
        }
    }

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
                <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                            QuickOps · Ops Queue
                        </h1>
                        <p className="text-sm text-slate-600">
                            Triage operational requests and run deterministic skill &amp; capacity assignment.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleRunAssignment}
                        disabled={assigning || loading}
                        className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {assigning ? "Running assignment..." : "Run assignment"}
                    </button>
                </header>

                {assignFeedback && (
                    <div
                        role="status"
                        className={`mb-6 rounded-lg border px-4 py-3 text-sm ${assignFeedback.type === "success"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                                : "border-red-200 bg-red-50 text-red-900"
                            }`}
                    >
                        {assignFeedback.message}
                    </div>
                )}

                {loadError && (
                    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                        {loadError}
                    </div>
                )}

                <section className="mb-6">
                    <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
                        Agents &amp; Remaining Capacity
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {agents.map((agent) => {
                            const used = agent.capacityPoints - agent.remainingCapacity;
                            const pct = Math.min(100, Math.round((used / agent.capacityPoints) * 100));
                            return (
                                <div
                                    key={agent.id}
                                    className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold text-slate-900">
                                            {agent.name}{" "}
                                            <span className="text-xs font-normal text-slate-500">
                                                ({agent.id})
                                            </span>
                                        </span>
                                        <span className="text-sm font-medium text-slate-700">
                                            {agent.remainingCapacity} / {agent.capacityPoints} pts left
                                        </span>
                                    </div>
                                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                        <div
                                            className="h-full rounded-full bg-slate-800 transition-all"
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {agent.skills.map((s) => (
                                            <span
                                                key={s}
                                                className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                                            >
                                                {s}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <h2 className="mb-3 text-base font-semibold text-slate-900">
                        Add Request
                    </h2>
                    <form onSubmit={handleCreateRequest} className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
                            <div className="sm:col-span-2 lg:col-span-5">
                                <label
                                    htmlFor="req-title"
                                    className="mb-1 block text-xs font-medium text-slate-700"
                                >
                                    Title (3–120 chars)
                                </label>
                                <input
                                    id="req-title"
                                    type="text"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="e.g. Fix checkout webhook timeout"
                                    required
                                    minLength={3}
                                    maxLength={120}
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                                />
                            </div>

                            <div className="lg:col-span-2">
                                <label
                                    htmlFor="req-priority"
                                    className="mb-1 block text-xs font-medium text-slate-700"
                                >
                                    Priority
                                </label>
                                <select
                                    id="req-priority"
                                    value={priority}
                                    onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3)}
                                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                                >
                                    <option value={1}>1 (High)</option>
                                    <option value={2}>2 (Medium)</option>
                                    <option value={3}>3 (Low)</option>
                                </select>
                            </div>

                            <div className="lg:col-span-2">
                                <label
                                    htmlFor="req-skill"
                                    className="mb-1 block text-xs font-medium text-slate-700"
                                >
                                    Skill
                                </label>
                                <select
                                    id="req-skill"
                                    value={skill}
                                    onChange={(e) => setSkill(e.target.value as Skill)}
                                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                                >
                                    <option value="api">api</option>
                                    <option value="ui">ui</option>
                                    <option value="data">data</option>
                                    <option value="security">security</option>
                                </select>
                            </div>

                            <div className="lg:col-span-2">
                                <label
                                    htmlFor="req-effort"
                                    className="mb-1 block text-xs font-medium text-slate-700"
                                >
                                    Effort (1–5)
                                </label>
                                <input
                                    id="req-effort"
                                    type="number"
                                    min={1}
                                    max={5}
                                    value={effortPoints}
                                    onChange={(e) => setEffortPoints(Number(e.target.value))}
                                    required
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                                />
                            </div>

                            <div className="flex items-end lg:col-span-1">
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {submitting ? "..." : "Add"}
                                </button>
                            </div>
                        </div>

                        {formErrors.length > 0 && (
                            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                                {formErrors.join(" ")}
                            </div>
                        )}

                        {formSuccess && (
                            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                                {formSuccess}
                            </div>
                        )}
                    </form>
                </section>

                <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <h2 className="text-base font-semibold text-slate-900">
                            Requests ({filteredRequests.length})
                        </h2>

                        <div className="flex flex-wrap gap-3">
                            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                                Priority:
                                <select
                                    aria-label="Filter by priority"
                                    value={priorityFilter}
                                    onChange={(e) =>
                                        setPriorityFilter(e.target.value as "all" | "1" | "2" | "3")
                                    }
                                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                                >
                                    <option value="all">All</option>
                                    <option value="1">P1 · High</option>
                                    <option value="2">P2 · Medium</option>
                                    <option value="3">P3 · Low</option>
                                </select>
                            </label>

                            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                                Status:
                                <select
                                    aria-label="Filter by assignment status"
                                    value={assignmentFilter}
                                    onChange={(e) =>
                                        setAssignmentFilter(
                                            e.target.value as "all" | "assigned" | "unassigned"
                                        )
                                    }
                                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                                >
                                    <option value="all">All</option>
                                    <option value="assigned">Assigned</option>
                                    <option value="unassigned">Unassigned</option>
                                </select>
                            </label>
                        </div>
                    </div>

                    {loading ? (
                        <div className="p-8 text-center text-sm text-slate-500">
                            Loading queue...
                        </div>
                    ) : filteredRequests.length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-500">
                            No requests match the selected filters.
                        </div>
                    ) : (
                        <>
                            <div className="hidden overflow-x-auto md:block">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                                        <tr>
                                            <th className="px-4 py-3">Request</th>
                                            <th className="px-4 py-3">Priority</th>
                                            <th className="px-4 py-3">Skill</th>
                                            <th className="px-4 py-3">Effort</th>
                                            <th className="px-4 py-3">Assignment / Reason</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                        {filteredRequests.map((req) => {
                                            const prio = PRIORITY_LABELS[req.priority];
                                            const assignedAgent = req.assignedAgentId
                                                ? agentById.get(req.assignedAgentId)
                                                : null;

                                            return (
                                                <tr key={req.id} className="hover:bg-slate-50">
                                                    <td className="px-4 py-3">
                                                        <div className="font-medium text-slate-900">
                                                            {req.title}
                                                        </div>
                                                        <div className="text-xs text-slate-500">
                                                            {req.id} · {new Date(req.createdAt).toLocaleString()}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span
                                                            className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${prio.className}`}
                                                        >
                                                            {prio.label}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                                                            {req.skill}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-slate-700">
                                                        {req.effortPoints} pts
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        {assignedAgent ? (
                                                            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                                                                {assignedAgent.name} ({assignedAgent.id})
                                                            </span>
                                                        ) : req.unassignedReason ? (
                                                            <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
                                                                Unassigned ·{" "}
                                                                {REASON_LABELS[req.unassignedReason] ??
                                                                    req.unassignedReason}
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                                                                Unassigned · Pending
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <div className="divide-y divide-slate-200 md:hidden">
                                {filteredRequests.map((req) => {
                                    const prio = PRIORITY_LABELS[req.priority];
                                    const assignedAgent = req.assignedAgentId
                                        ? agentById.get(req.assignedAgentId)
                                        : null;

                                    return (
                                        <div key={req.id} className="space-y-2 p-4">
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <div className="font-medium text-slate-900">
                                                        {req.title}
                                                    </div>
                                                    <div className="text-xs text-slate-500">{req.id}</div>
                                                </div>
                                                <span
                                                    className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${prio.className}`}
                                                >
                                                    {prio.label}
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                                <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                                    Skill: {req.skill}
                                                </span>
                                                <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                                    Effort: {req.effortPoints} pts
                                                </span>
                                            </div>

                                            <div>
                                                {assignedAgent ? (
                                                    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                                                        Assigned to {assignedAgent.name} ({assignedAgent.id})
                                                    </span>
                                                ) : req.unassignedReason ? (
                                                    <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
                                                        Unassigned ·{" "}
                                                        {REASON_LABELS[req.unassignedReason] ??
                                                            req.unassignedReason}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                                                        Unassigned · Pending
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
}