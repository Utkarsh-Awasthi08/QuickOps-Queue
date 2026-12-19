import type { Skill } from "./types";

const VALID_SKILLS: Skill[] = ["api", "ui", "data", "security"];
const VALID_PRIORITIES = [1, 2, 3] as const;

export interface CreateRequestInput {
    title: string;
    priority: 1 | 2 | 3;
    skill: Skill;
    effortPoints: number;
}

export type ValidationResult =
    | { ok: true; data: CreateRequestInput }
    | { ok: false; errors: string[] };

export function validateCreateRequest(body: unknown): ValidationResult {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { ok: false, errors: ["Request body must be a JSON object."] };
    }

    const record = body as Record<string, unknown>;
    const errors: string[] = [];

    const title = typeof record.title === "string" ? record.title.trim() : "";
    if (title.length < 3 || title.length > 120) {
        errors.push("Title must be between 3 and 120 characters.");
    }

    const priority = record.priority;
    if (
        typeof priority !== "number" ||
        !Number.isInteger(priority) ||
        !VALID_PRIORITIES.includes(priority as 1 | 2 | 3)
    ) {
        errors.push("Priority must be 1, 2, or 3.");
    }

    const skill = record.skill;
    if (typeof skill !== "string" || !VALID_SKILLS.includes(skill as Skill)) {
        errors.push("Skill must be one of: api, ui, data, security.");
    }

    const effortPoints = record.effortPoints;
    if (
        typeof effortPoints !== "number" ||
        !Number.isInteger(effortPoints) ||
        effortPoints < 1 ||
        effortPoints > 5
    ) {
        errors.push("Effort points must be an integer between 1 and 5.");
    }

    if (errors.length > 0) {
        return { ok: false, errors };
    }

    return {
        ok: true,
        data: {
            title,
            priority: priority as 1 | 2 | 3,
            skill: skill as Skill,
            effortPoints: effortPoints as number,
        },
    };
}