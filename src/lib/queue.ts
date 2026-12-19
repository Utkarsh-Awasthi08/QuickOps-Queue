import crypto from "crypto";
import db from "./db";
import runAssignment from "./assign";
import type { Agent, Request, Skill, UnassignedReason } from "./types";
import type { CreateRequestInput } from "./validation";

interface AgentRow {
    id: string;
    name: string;
    skills: string;
    capacity_points: number;
}

interface RequestRow {
    id: string;
    title: string;
    priority: 1 | 2 | 3;
    created_at: string;
    skill: Skill;
    effort_points: number;
    assigned_agent_id: string | null;
    unassigned_reason: UnassignedReason | null;
}

export interface AgentWithRemaining extends Agent {
    remainingCapacity: number;
}

export function getAgents(): Agent[] {
    const rows = db
        .prepare("SELECT id, name, skills, capacity_points FROM agents ORDER BY id ASC")
        .all() as AgentRow[];

    return rows.map((row) => ({
        id: row.id,
        name: row.name,
        skills: JSON.parse(row.skills) as Skill[],
        capacityPoints: row.capacity_points,
    }));
}

export function getRequests(): Request[] {
    const rows = db
        .prepare(
            `SELECT id, title, priority, created_at, skill, effort_points,
              assigned_agent_id, unassigned_reason
       FROM requests
       ORDER BY priority ASC, created_at ASC, id ASC`
        )
        .all() as RequestRow[];

    return rows.map((row) => ({
        id: row.id,
        title: row.title,
        priority: row.priority,
        createdAt: row.created_at,
        skill: row.skill,
        effortPoints: row.effort_points,
        assignedAgentId: row.assigned_agent_id,
        unassignedReason: row.unassigned_reason,
    }));
}

export function getQueueState(): {
    agents: AgentWithRemaining[];
    requests: Request[];
} {
    const agents = getAgents();
    const requests = getRequests();

    const usedCapacity = new Map<string, number>();
    for (const req of requests) {
        if (req.assignedAgentId) {
            usedCapacity.set(
                req.assignedAgentId,
                (usedCapacity.get(req.assignedAgentId) ?? 0) + req.effortPoints
            );
        }
    }

    const agentsWithRemaining: AgentWithRemaining[] = agents.map((agent) => ({
        ...agent,
        remainingCapacity: agent.capacityPoints - (usedCapacity.get(agent.id) ?? 0),
    }));

    return { agents: agentsWithRemaining, requests };
}

export function createRequest(input: CreateRequestInput): Request {
    const id = `R-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    db.prepare(
        `INSERT INTO requests (id, title, priority, created_at, skill, effort_points)
     VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, input.title, input.priority, createdAt, input.skill, input.effortPoints);

    return {
        id,
        title: input.title,
        priority: input.priority,
        createdAt,
        skill: input.skill,
        effortPoints: input.effortPoints,
        assignedAgentId: null,
        unassignedReason: null,
    };
}

export function executeAssignment() {
    const updateStmt = db.prepare(
        `UPDATE requests
     SET assigned_agent_id = ?, unassigned_reason = ?
     WHERE id = ? AND assigned_agent_id IS NULL`
    );

    const transaction = db.transaction(() => {
        const agents = getAgents();
        const requests = getRequests();
        const result = runAssignment(agents, requests);

        for (const req of result.requests) {
            updateStmt.run(req.assignedAgentId, req.unassignedReason, req.id);
        }

        return {
            assignedCount: result.assignedCount,
            unassignedIds: result.unassignedIds,
        };
    });

    return transaction();
}