import { NextResponse } from "next/server";

import { isAuthenticated } from "@/lib/auth";
import { emailService } from "@/lib/email";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") ?? "20");
    const results = await emailService.scanAllAccounts(
      Number.isFinite(limit) && limit > 0 ? Math.min(limit, 50) : 20,
    );

    return NextResponse.json({ results });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Falha ao escanear as contas IMAP.",
      },
      { status: 400 },
    );
  }
}
