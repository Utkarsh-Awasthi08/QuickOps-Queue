import { NextResponse } from "next/server";
import { getQueueState } from "@/lib/queue";

export async function GET() {
    try {
        const data = getQueueState();
        return NextResponse.json(data, { status: 200 });
    } catch (error) {
        console.error("GET /api/queue error:", error);
        return NextResponse.json(
            { error: "Failed to load queue data." },
            { status: 500 }
        );
    }
}