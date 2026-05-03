export type DeviceKey = "diligencego" | "licitmasa" | "lucraja";
export type SocialPlatform =
  | "instagram"
  | "youtube"
  | "tiktok"
  | "linkedin"
  | "generic";
export type AdbFlowName =
  | "connect"
  | "instagram"
  | "youtube"
  | "tiktok"
  | "linkedin"
  | "master"
  | "metrics";
export type AdbPendingStep =
  | "select_media"
  | "confirm_publish"
  | "navigate_metrics";
export type CaptionType = "general" | "youtube";
export type EmailProvider = "gmail" | "outlook" | "yahoo" | "custom";

export type DeviceRecord = {
  id?: string;
  deviceKey: DeviceKey;
  label: string;
  ipAddress: string;
  port: number;
  isActive: boolean;
  notes: string;
  updatedAt?: string;
};

export type DeviceUpdateInput = Pick<
  DeviceRecord,
  "deviceKey" | "label" | "ipAddress" | "port" | "isActive" | "notes"
>;

export type AppEnvironment = {
  supabaseConfigured: boolean;
};

export type AccountRecord = {
  id?: string;
  label: string;
  email: string;
  provider: EmailProvider;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUsername: string;
  appPassword: string;
  notes: string;
  isActive: boolean;
  updatedAt?: string;
};

export type AccountEditorRecord = {
  id?: string;
  localId: string;
  label: string;
  email: string;
  provider: EmailProvider;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUsername: string;
  appPassword: string;
  notes: string;
  isActive: boolean;
  updatedAt?: string;
};

export type EmailHeaderRecord = {
  accountId?: string;
  accountLabel: string;
  accountEmail: string;
  uid: number;
  messageId?: string;
  subject: string;
  from: string;
  date?: string;
};

export type EmailScanResult = {
  accountLabel: string;
  accountEmail: string;
  totalFetched: number;
  emails: EmailHeaderRecord[];
  error?: string;
};

export type EmailCleanupResult = {
  accountLabel: string;
  accountEmail: string;
  deletedCount: number;
  matched: EmailHeaderRecord[];
  error?: string;
};

export type CaptionRecord = {
  id?: string;
  deviceKey: DeviceKey;
  platform: SocialPlatform;
  captionType: CaptionType;
  content: string;
  updatedAt?: string;
};

export type CaptionEditorRecord = {
  deviceKey: DeviceKey;
  label: string;
  general: string;
  youtube: string;
  updatedAt?: string;
};

export type DeviceMetrics = {
  followers?: number;
  subscribers?: number;
  likes?: number;
  matchedTexts: string[];
  capturedAt: string;
};

export type MetricHistoryPoint = {
  id: string;
  deviceId?: string;
  deviceKey: DeviceKey;
  label: string;
  platform: SocialPlatform;
  followers?: number;
  subscribers?: number;
  likes?: number;
  capturedAt: string;
  createdAt?: string;
};

export type DeviceMetricHistory = {
  deviceKey: DeviceKey;
  label: string;
  samples: MetricHistoryPoint[];
};

export type DeviceConnectionStatus = {
  deviceKey: DeviceKey;
  label: string;
  serial: string;
  connected: boolean;
  isActive: boolean;
  updatedAt?: string;
  message: string;
};

export type DeviceDashboardStatus = {
  device: DeviceRecord;
  connection: DeviceConnectionStatus;
  metrics?: DeviceMetrics;
};

export type AdbActionResult = {
  ok: boolean;
  action: AdbFlowName;
  message: string;
  startedAt: string;
  finishedAt: string;
  logs: string[];
  statuses: DeviceDashboardStatus[];
  pending?: {
    token: string;
    action: AdbFlowName;
    currentFlow: "instagram" | "youtube" | "tiktok" | "linkedin";
    step: AdbPendingStep;
    title: string;
    description: string;
    confirmLabel: string;
  };
};
