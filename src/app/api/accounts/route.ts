import { NextResponse } from "next/server";

import { accountListSchema, getAccounts, saveAccounts } from "@/lib/accounts";
import { isAuthenticated } from "@/lib/auth";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  const result = await getAccounts();
  return NextResponse.json(result);
}

export async function PUT(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = accountListSchema.parse(body);
    const accounts = await saveAccounts(parsed.accounts);

    return NextResponse.json({ accounts });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Falha ao salvar as contas IMAP.",
      },
      { status: 400 },
    );
  }
}
