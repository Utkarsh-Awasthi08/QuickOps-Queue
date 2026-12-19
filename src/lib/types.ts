export type Skill = 'api' | 'ui' | 'data' | 'security';
export type UnassignedReason = 'no_matching_skill' | 'no_capacity'
export interface AssignmentSummary {
    assignedCount: number,
    unassignedIds: string[]
}
export interface Agent {
    id: string;
    name: string;
    skills: Skill[];
    capacityPoints: number;
}

export interface Request {
    id: string;
    title: string;
    priority: 1 | 2 | 3;
    createdAt: string;
    skill: Skill;
    effortPoints: number;
    assignedAgentId: string | null;
    unassignedReason: UnassignedReason | null
}
