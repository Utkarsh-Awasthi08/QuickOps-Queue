import { NextResponse } from "next/server";
import { validateCreateRequest } from "@/lib/validation";
import { createRequest } from "@/lib/queue";

export async function POST(request: Request) {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json(
            { error: "Malformed JSON body." },
            { status: 400 }
        );
    }

    const validation = validateCreateRequest(body);
    if (!validation.ok) {
        return NextResponse.json(
            { error: "Validation failed.", details: validation.errors },
            { status: 400 }
        );
    }

    try {
        const created = createRequest(validation.data);
        return NextResponse.json(created, { status: 201 });
    } catch (error) {
        console.error("POST /api/requests error:", error);
        return NextResponse.json(
            { error: "Failed to create request." },
            { status: 500 }
        );
    }
}