import { Agent } from "./types";
import { Request } from "./types";

function runAssignment(agents: Agent[], requests: Request[]) {
    const updatedRequests = requests.map((r) => ({ ...r }));
    const remReq = updatedRequests.filter(
        (r) => r.assignedAgentId === null
    );
    const remainingCapacity = new Map<string, number>();

    let assignedCount = 0;

    for (const agent of agents) {
        remainingCapacity.set(agent.id, agent.capacityPoints);
    }

    for (const req of updatedRequests) {
        if (req.assignedAgentId !== null) {
            const current = remainingCapacity.get(req.assignedAgentId) ?? 0;
            remainingCapacity.set(req.assignedAgentId, current - req.effortPoints);
        }
    }
    const sortedUnassigned = remReq.sort((a, b) => {
        if (a.priority !== b.priority) {
            return a.priority - b.priority;
        }

        const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        if (timeDiff !== 0) {
            return timeDiff;
        }

        return a.id.localeCompare(b.id);
    });

    for (const req of sortedUnassigned) {
        const skilledAgents = agents.filter((agent) =>
            agent.skills.includes(req.skill)
        );

        if (skilledAgents.length === 0) {
            req.unassignedReason = "no_matching_skill";
            continue;
        }


        const eligibleAgents = skilledAgents.filter(
            (agent) => (remainingCapacity.get(agent.id) ?? 0) >= req.effortPoints
        );

        if (eligibleAgents.length === 0) {
            req.unassignedReason = "no_capacity";
            continue;
        }
        eligibleAgents.sort((a, b) => {
            const remainingAfterA = (remainingCapacity.get(a.id) ?? 0) - req.effortPoints;
            const remainingAfterB = (remainingCapacity.get(b.id) ?? 0) - req.effortPoints;


            if (remainingAfterA !== remainingAfterB) {
                return remainingAfterB - remainingAfterA;
            }

            return a.id.localeCompare(b.id);
        });

        const chosenAgent = eligibleAgents[0];


        req.assignedAgentId = chosenAgent.id;
        req.unassignedReason = null;
        remainingCapacity.set(
            chosenAgent.id,
            (remainingCapacity.get(chosenAgent.id) ?? 0) - req.effortPoints
        );
        assignedCount += 1;

    }
    const unassignedIds = updatedRequests
        .filter((req) => req.assignedAgentId === null)
        .map((req) => req.id);

    return {
        requests: updatedRequests,
        assignedCount,
        unassignedIds,
    };
}
export default runAssignment;