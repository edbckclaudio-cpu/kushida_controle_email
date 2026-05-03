import { NextResponse } from "next/server";

import { isAuthenticated } from "@/lib/auth";
import {
  captionListSchema,
  getCaptionEditors,
  saveCaptionEditors,
} from "@/lib/captions";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  const result = await getCaptionEditors();
  return NextResponse.json(result);
}

export async function PUT(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = captionListSchema.parse(body);
    const captions = await saveCaptionEditors(parsed.captions);

    return NextResponse.json({ captions });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Falha ao salvar as captions.",
      },
      { status: 400 },
    );
  }
}
