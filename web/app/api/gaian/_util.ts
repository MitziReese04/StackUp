import { NextResponse } from "next/server";
import { HttpError } from "@/lib/gaian-server";

export async function handle<T>(fn: () => Promise<T>) {
  try {
    return NextResponse.json(await fn());
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[gaian]", e);
    return NextResponse.json({ error: "Gaian is unavailable right now. Please try again." }, { status: 502 });
  }
}
