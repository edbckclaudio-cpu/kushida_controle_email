import "server-only";

import { z } from "zod";

import { DEFAULT_DEVICES } from "@/lib/constants";
import { getSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase";
import { DeviceRecord, DeviceUpdateInput } from "@/lib/types";

const deviceSchema = z.object({
  deviceKey: z.enum(["diligencego", "licitmasa", "lucraja"]),
  label: z.string().trim().min(1),
  ipAddress: z
    .string()
    .trim()
    .regex(
      /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
      "IP invalido",
    ),
  port: z.coerce.number().int().min(1).max(65535),
  isActive: z.boolean(),
  notes: z.string().trim().max(500).optional().default(""),
});

export const deviceListSchema = z.object({
  devices: z.array(deviceSchema).length(3),
});

function sortDevices(records: DeviceRecord[]) {
  const sortOrder = DEFAULT_DEVICES.map((device) => device.deviceKey);

  return records.sort(
    (left, right) =>
      sortOrder.indexOf(left.deviceKey) - sortOrder.indexOf(right.deviceKey),
  );
}

function normalizeDevice(record: {
  id?: string;
  device_key: string;
  label: string;
  ip_address: string;
  port: number;
  is_active: boolean;
  notes: string | null;
  updated_at?: string;
}): DeviceRecord {
  return {
    id: record.id,
    deviceKey: record.device_key as DeviceRecord["deviceKey"],
    label: record.label,
    ipAddress: record.ip_address,
    port: record.port,
    isActive: record.is_active,
    notes: record.notes ?? "",
    updatedAt: record.updated_at,
  };
}

async function ensureSeedDevices() {
  const supabase = getSupabaseAdminClient();

  await supabase.from("devices").upsert(
    DEFAULT_DEVICES.map((device) => ({
      device_key: device.deviceKey,
      label: device.label,
      ip_address: device.ipAddress,
      port: device.port,
      is_active: device.isActive,
      notes: device.notes,
    })),
    { onConflict: "device_key" },
  );
}

export async function getDevices() {
  if (!isSupabaseConfigured()) {
    return {
      devices: DEFAULT_DEVICES,
      supabaseConfigured: false,
      usingFallback: true,
    };
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("devices")
    .select("id, device_key, label, ip_address, port, is_active, notes, updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    return {
      devices: DEFAULT_DEVICES,
      supabaseConfigured: true,
      usingFallback: true,
      error: error.message,
    };
  }

  if (!data || data.length === 0) {
    await ensureSeedDevices();
    return getDevices();
  }

  return {
    devices: sortDevices(data.map(normalizeDevice)),
    supabaseConfigured: true,
    usingFallback: false,
  };
}

export async function saveDevices(input: DeviceUpdateInput[]) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase nao configurado. Preencha as variaveis de ambiente antes de salvar.",
    );
  }

  const parsed = deviceListSchema.parse({ devices: input });
  const supabase = getSupabaseAdminClient();

  const { data, error } = await supabase
    .from("devices")
    .upsert(
      parsed.devices.map((device) => ({
        device_key: device.deviceKey,
        label: device.label,
        ip_address: device.ipAddress,
        port: device.port,
        is_active: device.isActive,
        notes: device.notes,
      })),
      { onConflict: "device_key" },
    )
    .select("id, device_key, label, ip_address, port, is_active, notes, updated_at");

  if (error) {
    throw new Error(error.message);
  }

  return sortDevices((data ?? []).map(normalizeDevice));
}
