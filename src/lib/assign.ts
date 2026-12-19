import { Agent } from "./types";
import { Request } from "./types";

function assignReqs(agents: Agent[], requests: Request[]) {
    const reqsOut = requests.map((r) => ({ ...r }));
    const remReq = reqsOut.filter(
        (r) => r.assignedAgentId === null
    );
    const capLeft = new Map<string, number>();

    let doneCount = 0;

    for (const agent of agents) {
        capLeft.set(agent.id, agent.capacityPoints);
    }

    for (const req of reqsOut) {
        if (req.assignedAgentId !== null) {
            const cur = capLeft.get(req.assignedAgentId) ?? 0;
            capLeft.set(req.assignedAgentId, cur - req.effortPoints);
        }
    }
    const sortedReqs = remReq.sort((a, b) => {
        if (a.priority !== b.priority) {
            return a.priority - b.priority;
        }

        const dt = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        if (dt !== 0) {
            return dt;
        }

        return a.id.localeCompare(b.id);
    });

    for (const req of sortedReqs) {
        const skillSet = agents.filter((agent) =>
            agent.skills.includes(req.skill)
        );

        if (skillSet.length === 0) {
            req.unassignedReason = "no_matching_skill";
            continue;
        }


        const fitSet = skillSet.filter(
            (agent) => (capLeft.get(agent.id) ?? 0) >= req.effortPoints
        );

        if (fitSet.length === 0) {
            req.unassignedReason = "no_capacity";
            continue;
        }
        fitSet.sort((a, b) => {
            const capA = (capLeft.get(a.id) ?? 0) - req.effortPoints;
            const capB = (capLeft.get(b.id) ?? 0) - req.effortPoints;


            if (capA !== capB) {
                return capB - capA;
            }

            return a.id.localeCompare(b.id);
        });

        const pick = fitSet[0];


        req.assignedAgentId = pick.id;
        req.unassignedReason = null;
        capLeft.set(
            pick.id,
            (capLeft.get(pick.id) ?? 0) - req.effortPoints
        );
        doneCount += 1;

    }
    const pendingIds = reqsOut
        .filter((req) => req.assignedAgentId === null)
        .map((req) => req.id);

    return {
        requests: reqsOut,
        assignedCount: doneCount,
        unassignedIds: pendingIds,
    };
}
export default assignReqs;
