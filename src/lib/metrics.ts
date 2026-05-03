import "server-only";

import { DEFAULT_DEVICES } from "@/lib/constants";
import { getSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase";
import { DeviceMetricHistory, DeviceRecord, MetricHistoryPoint } from "@/lib/types";

type MetricRow = {
  id: string;
  device_id?: string;
  platform: string;
  followers: number | null;
  subscribers: number | null;
  likes: number | null;
  captured_at: string;
  created_at?: string;
  devices?:
    | {
        device_key: string;
        label: string;
      }
    | {
        device_key: string;
        label: string;
      }[]
    | null;
};

function emptyHistory() {
  return DEFAULT_DEVICES.map((device) => ({
    deviceKey: device.deviceKey,
    label: device.label,
    samples: [],
  })) satisfies DeviceMetricHistory[];
}

function orderHistory(items: DeviceMetricHistory[]) {
  const order = DEFAULT_DEVICES.map((device) => device.deviceKey);

  return items.sort(
    (left, right) => order.indexOf(left.deviceKey) - order.indexOf(right.deviceKey),
  );
}

function normalizeMetricRow(row: MetricRow): MetricHistoryPoint | null {
  const deviceInfo = Array.isArray(row.devices) ? row.devices[0] : row.devices;
  const deviceKey = deviceInfo?.device_key;
  const label = deviceInfo?.label;

  if (
    deviceKey !== "diligencego" &&
    deviceKey !== "licitmasa" &&
    deviceKey !== "lucraja"
  ) {
    return null;
  }

  return {
    id: row.id,
    deviceId: row.device_id,
    deviceKey,
    label: label ?? deviceKey,
    platform:
      row.platform === "instagram" ||
      row.platform === "youtube" ||
      row.platform === "tiktok" ||
      row.platform === "linkedin"
        ? row.platform
        : "generic",
    followers: row.followers ?? undefined,
    subscribers: row.subscribers ?? undefined,
    likes: row.likes ?? undefined,
    capturedAt: row.captured_at,
    createdAt: row.created_at,
  };
}

export async function getMetricHistory(limitPerDevice = 10) {
  if (!isSupabaseConfigured()) {
    return {
      history: emptyHistory(),
      supabaseConfigured: false,
      usingFallback: true,
    };
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("device_metrics")
    .select(
      "id, device_id, platform, followers, subscribers, likes, captured_at, created_at, devices!inner(device_key, label)",
    )
    .order("captured_at", { ascending: false })
    .limit(limitPerDevice * 3);

  if (error) {
    return {
      history: emptyHistory(),
      supabaseConfigured: true,
      usingFallback: true,
      error: error.message,
    };
  }

  const baseMap = new Map<DeviceMetricHistory["deviceKey"], DeviceMetricHistory>(
    DEFAULT_DEVICES.map((device) => [
      device.deviceKey,
      {
        deviceKey: device.deviceKey,
        label: device.label,
        samples: [],
      } satisfies DeviceMetricHistory,
    ]),
  );

  for (const row of (data ?? []) as MetricRow[]) {
    const sample = normalizeMetricRow(row);

    if (!sample) {
      continue;
    }

    const current = baseMap.get(sample.deviceKey);
    if (!current) {
      continue;
    }

    if (current.samples.length < limitPerDevice) {
      current.samples.push(sample);
    }
  }

  const history = orderHistory(Array.from(baseMap.values())).map((item) => ({
    ...item,
    samples: item.samples.sort(
      (left, right) =>
        new Date(left.capturedAt).getTime() - new Date(right.capturedAt).getTime(),
    ),
  }));

  return {
    history,
    supabaseConfigured: true,
    usingFallback: false,
  };
}

export function mergeLatestMetricsIntoHistory(
  history: DeviceMetricHistory[],
  devices: DeviceRecord[],
) {
  const baseMap = new Map(history.map((item) => [item.deviceKey, item]));

  for (const device of devices) {
    if (!baseMap.has(device.deviceKey)) {
      baseMap.set(device.deviceKey, {
        deviceKey: device.deviceKey,
        label: device.label,
        samples: [],
      });
    }
  }

  return orderHistory(Array.from(baseMap.values()));
}
