import "server-only";

import { z } from "zod";

import { DEFAULT_DEVICES } from "@/lib/constants";
import { getSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase";
import { CaptionEditorRecord, CaptionRecord, DeviceKey } from "@/lib/types";

const DEFAULT_CAPTIONS = {
  diligencego: {
    general:
      "Gratis vc consegue fazer as consultas no app, e com premium tem muito mais por 49,99! #cvm #fusoeseaquisicoes #Advocacia40 #DadosAbertos https://diligence-go-v2.vercel.app/",
    youtube:
      "Consultas CVM no app! Gratis ou Premium. #cvm #investimentos #dados",
  },
  licitmasa: {
    general:
      "Gratis seu guia para cadastro no #SICAF https://www.licitmasa.com.br/guia ! #licitacoes #PNCP #ObrasPublicas #contratopublico",
    youtube:
      "Veja propostas no app! Obras e PNCP. #licitacoes #gov #obras",
  },
  lucraja: {
    general:
      "2 consultas gratis, e as proximas 1 real por consulta. https://lucra-ja.vercel.app/guia.html #vendasonline #viverdevendas #mercadolivre #olx #enjoei #marketplace",
    youtube:
      "Baixe o app e calcule seu lucro no Marketplace! #vendas #lucro #mktp",
  },
} satisfies Record<DeviceKey, { general: string; youtube: string }>;

const captionItemSchema = z.object({
  deviceKey: z.enum(["diligencego", "licitmasa", "lucraja"]),
  label: z.string().trim().min(1),
  general: z.string().trim().min(1).max(5000),
  youtube: z.string().trim().min(1).max(5000),
});

export const captionListSchema = z.object({
  captions: z.array(captionItemSchema).length(3),
});

function toDefaultEditorRecords(): CaptionEditorRecord[] {
  return DEFAULT_DEVICES.map((device) => ({
    deviceKey: device.deviceKey,
    label: device.label,
    general: DEFAULT_CAPTIONS[device.deviceKey].general,
    youtube: DEFAULT_CAPTIONS[device.deviceKey].youtube,
  }));
}

function sortEditors(records: CaptionEditorRecord[]) {
  const order = DEFAULT_DEVICES.map((device) => device.deviceKey);

  return records.sort(
    (left, right) => order.indexOf(left.deviceKey) - order.indexOf(right.deviceKey),
  );
}

async function ensureSeedCaptions() {
  if (!isSupabaseConfigured()) {
    return;
  }

  const supabase = getSupabaseAdminClient();
  const payload = Object.entries(DEFAULT_CAPTIONS).flatMap(([deviceKey, value]) => [
    {
      device_key: deviceKey,
      platform: "generic",
      caption_type: "general",
      content: value.general,
    },
    {
      device_key: deviceKey,
      platform: "youtube",
      caption_type: "youtube",
      content: value.youtube,
    },
  ]);

  await supabase.from("captions").upsert(payload, {
    onConflict: "device_key,platform,caption_type",
  });
}

function mapToEditor(records: CaptionRecord[]) {
  const base = new Map<DeviceKey, CaptionEditorRecord>(
    toDefaultEditorRecords().map((item) => [item.deviceKey, item]),
  );

  for (const record of records) {
    const current = base.get(record.deviceKey);

    if (!current) {
      continue;
    }

    if (record.captionType === "youtube") {
      current.youtube = record.content;
    } else if (record.captionType === "general") {
      current.general = record.content;
    }

    current.updatedAt = record.updatedAt ?? current.updatedAt;
  }

  return sortEditors(Array.from(base.values()));
}

function normalizeCaption(row: {
  id?: string;
  device_key: string;
  platform: string;
  caption_type: string;
  content: string;
  updated_at?: string;
}): CaptionRecord {
  return {
    id: row.id,
    deviceKey: row.device_key as DeviceKey,
    platform: row.platform as CaptionRecord["platform"],
    captionType: row.caption_type as CaptionRecord["captionType"],
    content: row.content,
    updatedAt: row.updated_at,
  };
}

export async function getCaptionEditors() {
  if (!isSupabaseConfigured()) {
    return {
      captions: toDefaultEditorRecords(),
      supabaseConfigured: false,
      usingFallback: true,
    };
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("captions")
    .select("id, device_key, platform, caption_type, content, updated_at")
    .in("platform", ["generic", "youtube"]);

  if (error) {
    return {
      captions: toDefaultEditorRecords(),
      supabaseConfigured: true,
      usingFallback: true,
      error: error.message,
    };
  }

  if (!data || data.length === 0) {
    await ensureSeedCaptions();
    return getCaptionEditors();
  }

  return {
    captions: mapToEditor(data.map(normalizeCaption)),
    supabaseConfigured: true,
    usingFallback: false,
  };
}

export async function saveCaptionEditors(input: CaptionEditorRecord[]) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase nao configurado. Preencha as variaveis de ambiente antes de salvar.",
    );
  }

  const parsed = captionListSchema.parse({ captions: input });
  const supabase = getSupabaseAdminClient();

  const payload = parsed.captions.flatMap((caption) => [
    {
      device_key: caption.deviceKey,
      platform: "generic",
      caption_type: "general",
      content: caption.general,
    },
    {
      device_key: caption.deviceKey,
      platform: "youtube",
      caption_type: "youtube",
      content: caption.youtube,
    },
  ]);

  const { data, error } = await supabase
    .from("captions")
    .upsert(payload, {
      onConflict: "device_key,platform,caption_type",
    })
    .select("id, device_key, platform, caption_type, content, updated_at");

  if (error) {
    throw new Error(error.message);
  }

  return mapToEditor((data ?? []).map(normalizeCaption));
}

export async function getCaptionContent(
  deviceKey: DeviceKey,
  captionType: "general" | "youtube",
) {
  if (!isSupabaseConfigured()) {
    return DEFAULT_CAPTIONS[deviceKey][captionType];
  }

  const supabase = getSupabaseAdminClient();
  const platform = captionType === "youtube" ? "youtube" : "generic";
  const { data, error } = await supabase
    .from("captions")
    .select("content")
    .eq("device_key", deviceKey)
    .eq("platform", platform)
    .eq("caption_type", captionType)
    .maybeSingle();

  if (error || !data?.content) {
    return DEFAULT_CAPTIONS[deviceKey][captionType];
  }

  return data.content;
}
