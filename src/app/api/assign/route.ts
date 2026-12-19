import { NextResponse } from "next/server";
import { executeAssignment } from "@/lib/queue";

export async function POST() {
    try {
        const summary = executeAssignment();
        return NextResponse.json(summary, { status: 200 });
    } catch (error) {
        console.error("POST /api/assign error:", error);
        return NextResponse.json(
            { error: "Failed to run assignment." },
            { status: 500 }
        );
    }
}