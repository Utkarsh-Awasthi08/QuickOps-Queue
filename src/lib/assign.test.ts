import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import runAssignment from "./assign";
import type { Agent, Request } from "./types";

describe("runAssignment", () => {
    it("marks a request with no_matching_skill when no agent has the required skill", () => {
        const agents: Agent[] = [
            { id: "A1", name: "Anika", skills: ["api", "ui"], capacityPoints: 4 },
        ];
        const requests: Request[] = [
            {
                id: "R1",
                title: "Security audit",
                priority: 1,
                createdAt: "2026-11-10T09:00:00Z",
                skill: "security",
                effortPoints: 1,
                assignedAgentId: null,
                unassignedReason: null,
            },
        ];

        const result = runAssignment(agents, requests);

        expect(result.assignedCount).toBe(0);
        expect(result.unassignedIds).toEqual(["R1"]);
        expect(result.requests[0].assignedAgentId).toBeNull();
        expect(result.requests[0].unassignedReason).toBe("no_matching_skill");
    });

    it("marks a request with no_capacity when skill exists but no agent has enough remaining capacity", () => {
        const agents: Agent[] = [
            { id: "A1", name: "Anika", skills: ["api"], capacityPoints: 2 },
        ];
        const requests: Request[] = [
            {
                id: "R1",
                title: "Large API refactor",
                priority: 1,
                createdAt: "2026-11-10T09:00:00Z",
                skill: "api",
                effortPoints: 3,
                assignedAgentId: null,
                unassignedReason: null,
            },
        ];

        const result = runAssignment(agents, requests);

        expect(result.assignedCount).toBe(0);
        expect(result.unassignedIds).toEqual(["R1"]);
        expect(result.requests[0].assignedAgentId).toBeNull();
        expect(result.requests[0].unassignedReason).toBe("no_capacity");
    });

    it("breaks ties by lowest agent ID when remaining capacity after assignment is equal", () => {
        const agents: Agent[] = [
            { id: "A2", name: "Dev", skills: ["api"], capacityPoints: 4 },
            { id: "A1", name: "Anika", skills: ["api"], capacityPoints: 4 },
        ];
        const requests: Request[] = [
            {
                id: "R1",
                title: "Fix endpoint",
                priority: 1,
                createdAt: "2026-11-10T09:00:00Z",
                skill: "api",
                effortPoints: 2,
                assignedAgentId: null,
                unassignedReason: null,
            },
        ];

        const result = runAssignment(agents, requests);

        expect(result.assignedCount).toBe(1);
        expect(result.requests[0].assignedAgentId).toBe("A1");
        expect(result.requests[0].unassignedReason).toBeNull();
    });

    it("orders unassigned requests by priority, then createdAt, then id", () => {

        const agents: Agent[] = [
            { id: "A1", name: "Anika", skills: ["api"], capacityPoints: 3 },
        ];
        const requests: Request[] = [

            {
                id: "R1",
                title: "Earlier P2",
                priority: 2,
                createdAt: "2026-11-10T08:00:00Z",
                skill: "api",
                effortPoints: 3,
                assignedAgentId: null,
                unassignedReason: null,
            },

            {
                id: "R2",
                title: "Later P1",
                priority: 1,
                createdAt: "2026-11-10T10:00:00Z",
                skill: "api",
                effortPoints: 3,
                assignedAgentId: null,
                unassignedReason: null,
            },

            {
                id: "R4",
                title: "Earlier P1 higher ID",
                priority: 1,
                createdAt: "2026-11-10T09:00:00Z",
                skill: "api",
                effortPoints: 3,
                assignedAgentId: null,
                unassignedReason: null,
            },

            {
                id: "R3",
                title: "Earlier P1 lower ID",
                priority: 1,
                createdAt: "2026-11-10T09:00:00Z",
                skill: "api",
                effortPoints: 3,
                assignedAgentId: null,
                unassignedReason: null,
            },
        ];

        const result = runAssignment(agents, requests);

        expect(result.assignedCount).toBe(1);
        const r3 = result.requests.find((r) => r.id === "R3");
        expect(r3?.assignedAgentId).toBe("A1");
        expect(result.unassignedIds.sort()).toEqual(["R1", "R2", "R4"]);
    });

    it("assigns seed.json correctly and is idempotent on a second run", () => {
        const seedPath = path.join(process.cwd(), "src", "data", "seed.json");
        const raw = JSON.parse(fs.readFileSync(seedPath, "utf-8"));

        const agents: Agent[] = raw.agents;
        const requests: Request[] = raw.requests.map(
            (r: Omit<Request, "assignedAgentId" | "unassignedReason">) => ({
                ...r,
                assignedAgentId: null,
                unassignedReason: null,
            })
        );


        const firstRun = runAssignment(agents, requests);

        expect(firstRun.assignedCount).toBe(6);
        expect(firstRun.unassignedIds.sort()).toEqual(["R105", "R106", "R108"]);

        const byId = Object.fromEntries(firstRun.requests.map((r) => [r.id, r]));
        expect(byId["R101"].assignedAgentId).toBe("A2");
        expect(byId["R102"].assignedAgentId).toBe("A1");
        expect(byId["R103"].assignedAgentId).toBe("A3");
        expect(byId["R104"].assignedAgentId).toBe("A2");
        expect(byId["R105"].unassignedReason).toBe("no_matching_skill");
        expect(byId["R106"].unassignedReason).toBe("no_capacity");
        expect(byId["R107"].assignedAgentId).toBe("A1");
        expect(byId["R108"].unassignedReason).toBe("no_capacity");
        expect(byId["R109"].assignedAgentId).toBe("A2");

        const secondRun = runAssignment(agents, firstRun.requests);

        expect(secondRun.assignedCount).toBe(0);
        expect(secondRun.unassignedIds.sort()).toEqual(["R105", "R106", "R108"]);
        expect(secondRun.requests).toEqual(firstRun.requests);
    });
});