import { NextResponse } from "next/server";

import { isAuthenticated } from "@/lib/auth";
import { deviceListSchema, getDevices, saveDevices } from "@/lib/devices";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  const result = await getDevices();
  return NextResponse.json(result);
}

export async function PUT(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = deviceListSchema.parse(body);
    const devices = await saveDevices(parsed.devices);

    return NextResponse.json({ devices });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Falha ao atualizar os dispositivos.",
      },
      { status: 400 },
    );
  }
}
