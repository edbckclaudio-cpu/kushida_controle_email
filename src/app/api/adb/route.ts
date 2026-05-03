import { NextResponse } from "next/server";
import { z } from "zod";

import { isAuthenticated } from "@/lib/auth";
import { adbService } from "@/lib/adb";

export const maxDuration = 300;

const adbActionSchema = z.object({
  action: z.enum([
    "connect",
    "instagram",
    "youtube",
    "tiktok",
    "linkedin",
    "master",
    "metrics",
    "continue",
    "cancel",
  ]),
  deviceKey: z.enum(["diligencego", "licitmasa", "lucraja"]).optional(),
  token: z.string().uuid().optional(),
  metricsSource: z.enum(["instagram", "youtube", "tiktok", "linkedin"]).optional(),
});

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const deviceKey = searchParams.get("deviceKey");
  const statuses = await adbService.getConnectionStatuses(
    deviceKey === "diligencego" ||
      deviceKey === "licitmasa" ||
      deviceKey === "lucraja"
      ? deviceKey
      : undefined,
  );

  return NextResponse.json({
    ...statuses,
    pending: adbService.getPendingPrompt(),
  });
}

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const payload = adbActionSchema.parse(body);

    switch (payload.action) {
      case "connect": {
        const result = await adbService.getConnectionStatuses(payload.deviceKey);
        return NextResponse.json(result);
      }
      case "instagram": {
        const result = await adbService.postToInstagram(payload);
        return NextResponse.json(result);
      }
      case "youtube": {
        const result = await adbService.postToYouTube(payload);
        return NextResponse.json(result);
      }
      case "tiktok": {
        const result = await adbService.postToTikTok(payload);
        return NextResponse.json(result);
      }
      case "linkedin": {
        const result = await adbService.postToLinkedIn(payload);
        return NextResponse.json(result);
      }
      case "master": {
        const result = await adbService.postMasterCycle(payload);
        return NextResponse.json(result);
      }
      case "metrics": {
        const result = await adbService.startMetricsCapture({
          deviceKey: payload.deviceKey,
          metricsSource: payload.metricsSource,
        });
        return NextResponse.json(result);
      }
      case "continue": {
        if (!payload.token) {
          return NextResponse.json(
            { error: "Token pendente obrigatorio para continuar." },
            { status: 400 },
          );
        }

        const result = await adbService.continuePendingOperation(payload.token);
        return NextResponse.json(result);
      }
      case "cancel": {
        if (!payload.token) {
          return NextResponse.json(
            { error: "Token pendente obrigatorio para cancelar." },
            { status: 400 },
          );
        }

        const result = await adbService.cancelPendingOperation(payload.token);
        return NextResponse.json(result);
      }
      default: {
        return NextResponse.json(
          { error: "Acao ADB nao suportada." },
          { status: 400 },
        );
      }
    }
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Falha ao executar a acao ADB.",
      },
      { status: 400 },
    );
  }
}
