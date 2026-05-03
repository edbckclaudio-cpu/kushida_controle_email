import { NextResponse } from "next/server";

import { isAuthenticated } from "@/lib/auth";
import { getMetricHistory } from "@/lib/metrics";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? "10");
  const result = await getMetricHistory(
    Number.isFinite(limit) && limit > 0 ? Math.min(limit, 30) : 10,
  );

  return NextResponse.json(result);
}
