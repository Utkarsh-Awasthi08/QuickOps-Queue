import { describe, it, expect } from "vitest";
import { validateCreateRequest } from "./validation";

describe("validateCreateRequest", () => {
    it("accepts a valid request payload and trims the title", () => {
        const res = validateCreateRequest({
            title: "  Fix login bug  ",
            priority: 1,
            skill: "api",
            effortPoints: 3,
        });

        expect(res.ok).toBe(true);
        if (res.ok) {
            expect(res.data.title).toBe("Fix login bug");
        }
    });

    it("rejects non-object bodies", () => {
        expect(validateCreateRequest(null).ok).toBe(false);
        expect(validateCreateRequest("invalid").ok).toBe(false);
        expect(validateCreateRequest([]).ok).toBe(false);
    });

    it("rejects titles shorter than 3 or longer than 120 characters", () => {
        const tooShort = validateCreateRequest({
            title: "ab",
            priority: 2,
            skill: "ui",
            effortPoints: 2,
        });
        const tooLong = validateCreateRequest({
            title: "a".repeat(121),
            priority: 2,
            skill: "ui",
            effortPoints: 2,
        });

        expect(tooShort.ok).toBe(false);
        expect(tooLong.ok).toBe(false);
    });

    it("rejects invalid priority, skill, and effortPoints", () => {
        const res = validateCreateRequest({
            title: "Valid title",
            priority: 4,
            skill: "devops",
            effortPoints: 6,
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
            expect(res.errors.length).toBe(3);
        }
    });
});