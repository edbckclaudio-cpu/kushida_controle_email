import { NextResponse } from "next/server";
import { z } from "zod";

import { isAuthenticated } from "@/lib/auth";
import { emailService } from "@/lib/email";

export const maxDuration = 300;

const cleanupSchema = z.object({
  keywords: z
    .string()
    .trim()
    .min(1, "Informe uma ou mais palavras-chave.")
    .transform((value) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
});

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = cleanupSchema.parse(body);
    const results = await emailService.nuclearCleanup(parsed.keywords);

    return NextResponse.json({ results });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Falha ao executar a limpeza nuclear.",
      },
      { status: 400 },
    );
  }
}
