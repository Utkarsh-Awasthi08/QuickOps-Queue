import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const dbPath = path.join(process.cwd(), "ops-queue.db");
const db = new Database(dbPath);

db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    skills TEXT NOT NULL,           -- JSON array string, e.g. '["api","ui"]'
    capacity_points INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    priority INTEGER NOT NULL CHECK (priority IN (1, 2, 3)),
    created_at TEXT NOT NULL,       -- ISO-8601 UTC timestamp
    skill TEXT NOT NULL CHECK (skill IN ('api', 'ui', 'data', 'security')),
    effort_points INTEGER NOT NULL CHECK (effort_points BETWEEN 1 AND 5),
    assigned_agent_id TEXT REFERENCES agents(id),
    unassigned_reason TEXT CHECK (unassigned_reason IN ('no_matching_skill', 'no_capacity') OR unassigned_reason IS NULL)
  );
`);

interface SeedAgent {
    id: string;
    name: string;
    skills: string[];
    capacityPoints: number;
}

interface SeedRequest {
    id: string;
    title: string;
    priority: number;
    createdAt: string;
    skill: string;
    effortPoints: number;
}

function seedIfEmpty() {
    const { count } = db
        .prepare("SELECT COUNT(*) as count FROM agents")
        .get() as { count: number };

    if (count > 0) return;

    const seedPath = path.join(process.cwd(), "src", "data", "seed.json");
    const seedData = JSON.parse(fs.readFileSync(seedPath, "utf-8")) as {
        agents: SeedAgent[];
        requests: SeedRequest[];
    };

    const insertAgent = db.prepare(`
    INSERT INTO agents (id, name, skills, capacity_points)
    VALUES (@id, @name, @skills, @capacityPoints)
  `);

    const insertRequest = db.prepare(`
    INSERT INTO requests (id, title, priority, created_at, skill, effort_points)
    VALUES (@id, @title, @priority, @createdAt, @skill, @effortPoints)
  `);

    const seedTransaction = db.transaction(() => {
        for (const agent of seedData.agents) {
            insertAgent.run({
                id: agent.id,
                name: agent.name,
                skills: JSON.stringify(agent.skills),
                capacityPoints: agent.capacityPoints,
            });
        }
        for (const req of seedData.requests) {
            insertRequest.run(req);
        }
    });

    seedTransaction();
}

seedIfEmpty();

export default db;