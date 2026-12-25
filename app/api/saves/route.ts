import { NextResponse } from "next/server";

function notImplemented() {
  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}

export async function GET() {
  return notImplemented();
}

export async function POST() {
  return notImplemented();
}

export async function DELETE() {
  return notImplemented();
}
