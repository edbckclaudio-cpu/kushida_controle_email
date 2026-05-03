import "server-only";

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

import { getCaptionContent } from "@/lib/captions";
import { getDevices } from "@/lib/devices";
import { getSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase";
import {
  AdbActionResult,
  AdbPendingStep,
  DeviceConnectionStatus,
  DeviceDashboardStatus,
  DeviceKey,
  DeviceMetrics,
  DeviceRecord,
} from "@/lib/types";

const execFileAsync = promisify(execFile);

const ADB_BIN = process.env.ADB_BIN_PATH ?? "adb";
const ADB_FALLBACK_CANDIDATES = [
  ADB_BIN,
  "c:\\adb\\adb.exe",
  "c:\\adb\\platform-tools\\adb.exe",
  "adb",
];
const DEFAULT_APP_WAIT_MS = 8000;
const DEFAULT_UPLOAD_WAIT_MS = 120000;
const LINKEDIN_UPLOAD_WAIT_MS = 60000;
const INPUT_WORD_DELAY_MS = 220;
const INPUT_HASHTAG_DELAY_MS = 400;
const INPUT_SPACE_DELAY_MS = 100;
const BETWEEN_TAPS_DELAY_MS = 2000;

type TapPoint = {
  x: number;
  y: number;
};

type FlowOptions = {
  deviceKey?: DeviceKey;
  metricsSource?: ExecutableFlow;
};

type FlowContext = {
  logs: string[];
  devices: DeviceRecord[];
};

type ExecutableFlow = "instagram" | "youtube" | "tiktok" | "linkedin";

type GenericFlowConfig = {
  action: ExecutableFlow;
  appLabel: string;
  packageName: string;
  tapsPre: TapPoint[];
  tapPost: TapPoint;
  waitTimeMs: number;
  isYouTube: boolean;
};

type PendingOperation = {
  token: string;
  requestedAction:
    | "instagram"
    | "youtube"
    | "tiktok"
    | "linkedin"
    | "master"
    | "metrics";
  currentFlow: ExecutableFlow;
  step: AdbPendingStep;
  startedAt: string;
  logs: string[];
  baseDevices: DeviceRecord[];
  remainingFlows: ExecutableFlow[];
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toSerial(device: DeviceRecord) {
  return `${device.ipAddress}:${device.port}`;
}

function sanitizeInputWord(word: string) {
  return word
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/#/g, "\\#")
    .replace(/&/g, "\\&")
    .replace(/'/g, "\\'")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function parseNumericToken(value: string) {
  const normalized = value.toLowerCase().replace(/\s+/g, " ").trim();
  const compact = normalized.replace(/\s+/g, "");
  const suffixMatch = compact.match(/(\d+(?:[.,]\d+)?)(k|m|mi|mil)\b/);

  if (suffixMatch) {
    const amount = Number.parseFloat(suffixMatch[1].replace(",", "."));
    const suffix = suffixMatch[2];

    if (Number.isNaN(amount)) {
      return undefined;
    }

    if (suffix === "k" || suffix === "mil") {
      return Math.round(amount * 1000);
    }

    if (suffix === "m" || suffix === "mi") {
      return Math.round(amount * 1000000);
    }

    return Math.round(amount);
  }

  const plainDigits = compact.match(/(\d{1,3}(?:[.,]\d{3})+|\d+)/);
  if (!plainDigits) {
    return undefined;
  }

  const normalizedDigits = plainDigits[1].replace(/[.,](?=\d{3}\b)/g, "");
  const match = normalizedDigits.match(/(\d+)/);
  if (!match) {
    return undefined;
  }

  const amount = Number.parseFloat(match[1]);

  if (Number.isNaN(amount)) {
    return undefined;
  }

  return Math.round(amount);
}

function pickMetric(lines: string[], labels: string[]) {
  for (const line of lines) {
    const lower = line.toLowerCase();

    if (labels.some((label) => lower.includes(label))) {
      const parsed = parseNumericToken(line);
      if (parsed !== undefined) {
        return parsed;
      }
    }
  }

  return undefined;
}

export class AdbService {
  private pendingOperation: PendingOperation | null = null;

  private resolveAdbBinary() {
    for (const candidate of ADB_FALLBACK_CANDIDATES) {
      if (!candidate) {
        continue;
      }

      if (candidate === "adb") {
        return candidate;
      }

      if (existsSync(candidate)) {
        return candidate;
      }
    }

    return ADB_BIN;
  }

  private async execAdb(args: string[]) {
    const adbBinary = this.resolveAdbBinary();

    try {
      const result = await execFileAsync(adbBinary, args, {
        windowsHide: true,
        timeout: 60000,
        maxBuffer: 1024 * 1024 * 4,
      });

      return {
        stdout: result.stdout.trim(),
        stderr: result.stderr.trim(),
      };
    } catch (error) {
      if (error instanceof Error) {
        if ("message" in error && error.message.includes("ENOENT")) {
          throw new Error(
            `Falha ao executar adb ${args.join(" ")}: binario nao encontrado. Configure ADB_BIN_PATH com o caminho completo, por exemplo c:\\adb\\adb.exe.`,
          );
        }

        throw new Error(
          `Falha ao executar adb ${args.join(" ")} com ${adbBinary}: ${error.message}`,
        );
      }

      throw new Error(`Falha ao executar adb ${args.join(" ")}`);
    }
  }

  private log(logs: string[], message: string) {
    logs.push(`[${new Date().toLocaleTimeString("pt-BR")}] ${message}`);
  }

  private async resolveDevices(deviceKey?: DeviceKey) {
    const { devices } = await getDevices();
    const filtered = deviceKey
      ? devices.filter((device) => device.deviceKey === deviceKey)
      : devices.filter((device) => device.isActive);

    if (filtered.length === 0) {
      throw new Error("Nenhum dispositivo ativo encontrado para a operacao.");
    }

    return filtered;
  }

  async connectDevice(device: DeviceRecord) {
    const serial = toSerial(device);
    const result = await this.execAdb(["connect", serial]);
    const rawMessage = [result.stdout, result.stderr].filter(Boolean).join(" | ");
    const connected = /connected to|already connected to/i.test(rawMessage);

    return {
      deviceKey: device.deviceKey,
      label: device.label,
      serial,
      connected,
      isActive: device.isActive,
      updatedAt: new Date().toISOString(),
      message:
        rawMessage || (connected ? "Conectado com sucesso." : "Sem resposta do adb."),
    } satisfies DeviceConnectionStatus;
  }

  async getConnectionStatuses(deviceKey?: DeviceKey) {
    const devices = await this.resolveDevices(deviceKey);
    const results = await Promise.all(
      devices.map(async (device) => this.connectDevice(device)),
    );

    return { devices, connections: results };
  }

  private async tap(device: DeviceRecord, point: TapPoint) {
    await this.execAdb([
      "-s",
      toSerial(device),
      "shell",
      "input",
      "tap",
      String(point.x),
      String(point.y),
    ]);
  }

  private async keyEvent(device: DeviceRecord, keyCode: number) {
    await this.execAdb([
      "-s",
      toSerial(device),
      "shell",
      "input",
      "keyevent",
      String(keyCode),
    ]);
  }

  private async forceStop(device: DeviceRecord, packageName: string) {
    await this.execAdb([
      "-s",
      toSerial(device),
      "shell",
      "am",
      "force-stop",
      packageName,
    ]);
  }

  private async launchPackage(device: DeviceRecord, packageName: string) {
    await this.execAdb([
      "-s",
      toSerial(device),
      "shell",
      "monkey",
      "-p",
      packageName,
      "-c",
      "android.intent.category.LAUNCHER",
      "1",
    ]);
  }

  private async countdown(logs: string[], seconds: number) {
    for (let remaining = seconds; remaining > 0; remaining -= 15) {
      this.log(
        logs,
        `Aguardando upload/processamento... ${Math.max(remaining, 0)}s restantes`,
      );
      await sleep(Math.min(remaining, 15) * 1000);
    }
  }

  private async getCaption(deviceKey: DeviceKey, isYouTube: boolean) {
    return getCaptionContent(deviceKey, isYouTube ? "youtube" : "general");
  }

  private async typeCaption(
    device: DeviceRecord,
    logs: string[],
    xFocus: number,
    yFocus: number,
    isYouTube: boolean,
  ) {
    this.log(
      logs,
      `Digitando legenda ${isYouTube ? "YouTube" : "padrao"} em ${device.label}`,
    );

    await this.tap(device, { x: xFocus, y: yFocus });
    await sleep(2000);
    await this.tap(device, { x: xFocus, y: yFocus });
    await sleep(1000);

    const caption = await this.getCaption(device.deviceKey, isYouTube);
    const words = caption.split(" ");

    for (const word of words) {
      if (!word) {
        continue;
      }

      await this.execAdb([
        "-s",
        toSerial(device),
        "shell",
        "input",
        "text",
        sanitizeInputWord(word),
      ]);

      await sleep(word.includes("#") ? INPUT_HASHTAG_DELAY_MS : INPUT_WORD_DELAY_MS);
      await this.keyEvent(device, 62);
      await sleep(INPUT_SPACE_DELAY_MS);
    }

    await this.keyEvent(device, 111);
    await sleep(1000);
  }

  private async connectAll(context: FlowContext) {
    const connections = await Promise.all(
      context.devices.map(async (device) => this.connectDevice(device)),
    );

    connections.forEach((connection) => {
      this.log(
        context.logs,
        `${connection.label}: ${connection.connected ? "conectado" : "falha"} - ${connection.message}`,
      );
    });

    return connections;
  }

  private getFlowDevices(flow: ExecutableFlow, devices: DeviceRecord[]) {
    if (flow === "linkedin") {
      return devices.filter(
        (device) =>
          device.deviceKey === "diligencego" || device.deviceKey === "licitmasa",
      );
    }

    return devices;
  }

  private getFlowTitle(flow: ExecutableFlow) {
    const labels: Record<ExecutableFlow, string> = {
      instagram: "Instagram Lite",
      youtube: "YouTube Studio",
      tiktok: "TikTok Lite",
      linkedin: "LinkedIn",
    };

    return labels[flow];
  }

  private getGenericFlowConfig(flow: Exclude<ExecutableFlow, "instagram" | "linkedin">) {
    const configs: Record<
      Exclude<ExecutableFlow, "instagram" | "linkedin">,
      GenericFlowConfig
    > = {
      youtube: {
        action: "youtube",
        appLabel: "YouTube Studio",
        packageName: "com.google.android.apps.youtube.creator",
        tapsPre: [{ x: 471, y: 128 }],
        tapPost: { x: 345, y: 951 },
        waitTimeMs: DEFAULT_UPLOAD_WAIT_MS,
        isYouTube: true,
      },
      tiktok: {
        action: "tiktok",
        appLabel: "TikTok Lite",
        packageName: "com.zhiliaoapp.musically.go",
        tapsPre: [
          { x: 360, y: 1551 },
          { x: 503, y: 164 },
          { x: 516, y: 1529 },
        ],
        tapPost: { x: 600, y: 127 },
        waitTimeMs: DEFAULT_UPLOAD_WAIT_MS,
        isYouTube: false,
      },
    };

    return configs[flow];
  }

  private getMetricsAppConfig(flow: ExecutableFlow) {
    const configs: Record<
      ExecutableFlow,
      { appLabel: string; packageName: string; appWaitMs: number }
    > = {
      instagram: {
        appLabel: "Instagram Lite",
        packageName: "com.instagram.lite",
        appWaitMs: DEFAULT_APP_WAIT_MS,
      },
      youtube: {
        appLabel: "YouTube Studio",
        packageName: "com.google.android.apps.youtube.creator",
        appWaitMs: DEFAULT_APP_WAIT_MS,
      },
      tiktok: {
        appLabel: "TikTok Lite",
        packageName: "com.zhiliaoapp.musically.go",
        appWaitMs: DEFAULT_APP_WAIT_MS,
      },
      linkedin: {
        appLabel: "LinkedIn",
        packageName: "com.linkedin.android",
        appWaitMs: 7000,
      },
    };

    return configs[flow];
  }

  private buildPendingPrompt(operation: PendingOperation) {
    if (operation.requestedAction === "metrics") {
      return {
        token: operation.token,
        action: operation.requestedAction,
        currentFlow: operation.currentFlow,
        step: operation.step,
        title: `${this.getFlowTitle(operation.currentFlow)} pronto para leitura`,
        description:
          "Leve o app ate a tela onde aparecem seguidores, inscritos ou curtidas e clique em Continuar para capturar o XML dessa tela.",
        confirmLabel: "Capturar metricas agora",
      } as const;
    }

    if (operation.currentFlow === "linkedin" && operation.step === "confirm_publish") {
      return {
        token: operation.token,
        action: operation.requestedAction,
        currentFlow: operation.currentFlow,
        step: operation.step,
        title: "LinkedIn pronto para publicar",
        description:
          "Deixe a tela final preparada no LinkedIn e clique em Continuar quando o botao Publicar estiver disponivel.",
        confirmLabel: "Continuar publicacao",
      } as const;
    }

    return {
      token: operation.token,
      action: operation.requestedAction,
      currentFlow: operation.currentFlow,
      step: operation.step,
      title: `${this.getFlowTitle(operation.currentFlow)} aguardando sua confirmacao`,
      description: `Escolha o video manualmente no ${this.getFlowTitle(
        operation.currentFlow,
      )} e clique em Continuar quando terminar.`,
      confirmLabel: "Continuar apos selecionar video",
    } as const;
  }

  private async buildPendingResult(operation: PendingOperation, message: string) {
    const statuses = await this.buildStatuses(operation.baseDevices);

    return {
      ok: true,
      action: operation.requestedAction,
      message,
      startedAt: operation.startedAt,
      finishedAt: new Date().toISOString(),
      logs: operation.logs,
      statuses,
      pending: this.buildPendingPrompt(operation),
    } satisfies AdbActionResult;
  }

  getPendingPrompt() {
    return this.pendingOperation ? this.buildPendingPrompt(this.pendingOperation) : undefined;
  }

  private async ensureNoPendingOperation() {
    if (this.pendingOperation) {
      throw new Error(
        "Ja existe um fluxo aguardando confirmacao manual. Conclua ou cancele antes de iniciar outro.",
      );
    }
  }

  private ensurePendingOperation(token: string) {
    if (!this.pendingOperation || this.pendingOperation.token !== token) {
      throw new Error("Nenhum fluxo pendente encontrado para continuar.");
    }

    return this.pendingOperation;
  }

  async cancelPendingOperation(token: string) {
    const pending = this.ensurePendingOperation(token);
    this.log(
      pending.logs,
      `Fluxo ${pending.requestedAction} cancelado pelo usuario durante ${this.getFlowTitle(
        pending.currentFlow,
      )}.`,
    );
    this.pendingOperation = null;

    const statuses = await this.buildStatuses(pending.baseDevices);
    return {
      ok: true,
      action: pending.requestedAction,
      message: "Fluxo cancelado.",
      startedAt: pending.startedAt,
      finishedAt: new Date().toISOString(),
      logs: pending.logs,
      statuses,
    } satisfies AdbActionResult;
  }

  private async buildStatuses(
    devices: DeviceRecord[],
    metricsByKey?: Partial<Record<DeviceKey, DeviceMetrics>>,
  ) {
    const connections = await Promise.all(
      devices.map(async (device) => this.connectDevice(device)),
    );

    return devices.map((device, index) => ({
      device,
      connection: connections[index],
      metrics: metricsByKey?.[device.deviceKey],
    })) satisfies DeviceDashboardStatus[];
  }

  private async persistMetricSample(
    device: DeviceRecord,
    metrics: DeviceMetrics,
    platform: "instagram" | "youtube" | "tiktok" | "linkedin" | "generic" = "generic",
  ) {
    if (!isSupabaseConfigured() || !device.id) {
      return;
    }

    const supabase = getSupabaseAdminClient();

    await supabase.from("device_metrics").insert({
      device_id: device.id,
      platform,
      followers: metrics.followers,
      subscribers: metrics.subscribers,
      likes: metrics.likes,
      captured_at: metrics.capturedAt,
      raw_xml: JSON.stringify(metrics.matchedTexts),
    });
  }

  private async prepareMetricsCapture(operation: PendingOperation) {
    const devices = this.getFlowDevices(operation.currentFlow, operation.baseDevices);
    const context = { logs: operation.logs, devices };
    const config = this.getMetricsAppConfig(operation.currentFlow);

    this.log(
      operation.logs,
      `Abrindo ${config.appLabel} para leitura guiada de metricas.`,
    );
    await this.connectAll(context);

    for (const device of devices) {
      await this.launchPackage(device, config.packageName);
    }

    await sleep(config.appWaitMs);
    this.log(
      operation.logs,
      `App ${config.appLabel} aberto. Navegue manualmente ate a tela de metricas e confirme quando estiver pronto.`,
    );

    this.pendingOperation = operation;

    return this.buildPendingResult(
      operation,
      `${config.appLabel} aberto. Posicione a tela desejada e clique em Continuar para ler as metricas.`,
    );
  }

  private async finishMetricsCapture(operation: PendingOperation) {
    const devices = this.getFlowDevices(operation.currentFlow, operation.baseDevices);
    const metricsByKey: Partial<Record<DeviceKey, DeviceMetrics>> = {};

    for (const device of devices) {
      this.log(
        operation.logs,
        `Capturando XML e extraindo metricas de ${device.label} no ${this.getFlowTitle(
          operation.currentFlow,
        )}.`,
      );
      const metrics = await this.scrapeMetrics(device);
      metricsByKey[device.deviceKey] = metrics;
      await this.persistMetricSample(device, metrics, operation.currentFlow);
    }

    this.pendingOperation = null;
    const statuses = await this.buildStatuses(operation.baseDevices, metricsByKey);

    return {
      ok: true,
      action: "metrics",
      message: "Metricas de tela capturadas com sucesso.",
      startedAt: operation.startedAt,
      finishedAt: new Date().toISOString(),
      logs: operation.logs,
      statuses,
    } satisfies AdbActionResult;
  }

  private async prepareInstagram(operation: PendingOperation) {
    const devices = this.getFlowDevices("instagram", operation.baseDevices);
    const context = { logs: operation.logs, devices };
    const pkg = "com.instagram.lite";

    this.log(operation.logs, "Iniciando fluxo Instagram Lite.");
    await this.connectAll(context);

    for (const device of devices) {
      await this.forceStop(device, pkg);
      await this.launchPackage(device, pkg);
    }

    await sleep(DEFAULT_APP_WAIT_MS);

    for (const device of devices) {
      if (device.deviceKey === "licitmasa" || device.deviceKey === "lucraja") {
        this.log(
          operation.logs,
          `Aplicando novo padrao Instagram Lite para ${device.label}`,
        );
        await this.tap(device, { x: 479, y: 126 });
        await sleep(BETWEEN_TAPS_DELAY_MS);
        await this.tap(device, { x: 505, y: 144 });
      } else {
        this.log(
          operation.logs,
          `Aplicando padrao original Instagram Lite para ${device.label}`,
        );
        await this.tap(device, { x: 478, y: 127 });
        await sleep(BETWEEN_TAPS_DELAY_MS);
        await this.tap(device, { x: 490, y: 228 });
      }
    }

    this.pendingOperation = operation;
    return this.buildPendingResult(
      operation,
      "Instagram Lite preparado. Escolha o video e clique em Continuar.",
    );
  }

  private async finishInstagram(operation: PendingOperation) {
    const devices = this.getFlowDevices("instagram", operation.baseDevices);
    const pkg = "com.instagram.lite";

    for (const device of devices) {
      if (device.deviceKey === "licitmasa" || device.deviceKey === "lucraja") {
        await this.tap(device, { x: 595, y: 1527 });
      } else {
        await this.tap(device, { x: 588, y: 1527 });
      }

      await sleep(4000);
      await this.typeCaption(device, operation.logs, 35, 762, false);
      await this.tap(device, { x: 356, y: 957 });
    }

    await this.countdown(operation.logs, DEFAULT_UPLOAD_WAIT_MS / 1000);

    for (const device of devices) {
      await this.forceStop(device, pkg);
    }

    return this.advanceOperation(
      operation,
      "Fluxo de postagem no Instagram executado.",
    );
  }

  private async prepareGenericFlow(
    operation: PendingOperation,
    config: GenericFlowConfig,
  ) {
    const devices = this.getFlowDevices(config.action, operation.baseDevices);
    const context = { logs: operation.logs, devices };

    this.log(operation.logs, `Abrindo ${config.appLabel}.`);
    await this.connectAll(context);

    for (const device of devices) {
      await this.forceStop(device, config.packageName);
      await this.launchPackage(device, config.packageName);
    }

    await sleep(DEFAULT_APP_WAIT_MS);

    for (const device of devices) {
      await this.tap(device, config.tapsPre[0]);
    }

    this.pendingOperation = operation;
    return this.buildPendingResult(
      operation,
      `${config.appLabel} preparado. Escolha o video e clique em Continuar.`,
    );
  }

  private async finishGenericFlow(
    operation: PendingOperation,
    config: GenericFlowConfig,
  ) {
    const devices = this.getFlowDevices(config.action, operation.baseDevices);

    for (const device of devices) {
      this.log(operation.logs, `Processando ${config.appLabel} em ${device.label}`);

      for (let index = 1; index < config.tapsPre.length; index += 1) {
        await this.tap(device, config.tapsPre[index]);
        await sleep(BETWEEN_TAPS_DELAY_MS);
      }

      await this.typeCaption(device, operation.logs, 231, 230, config.isYouTube);
      await this.tap(device, config.tapPost);
    }

    await this.countdown(operation.logs, config.waitTimeMs / 1000);

    for (const device of devices) {
      await this.forceStop(device, config.packageName);
    }

    return this.advanceOperation(
      operation,
      `Fluxo de postagem em ${config.appLabel} executado.`,
    );
  }

  private async prepareLinkedIn(operation: PendingOperation) {
    const devices = this.getFlowDevices("linkedin", operation.baseDevices);
    const context = { logs: operation.logs, devices };
    const pkg = "com.linkedin.android";

    this.log(operation.logs, "Abrindo LinkedIn.");
    await this.connectAll(context);

    for (const device of devices) {
      await this.launchPackage(device, pkg);
    }

    await sleep(7000);

    for (const device of devices) {
      await this.tap(device, { x: 360, y: 1545 });
    }

    this.pendingOperation = operation;
    return this.buildPendingResult(
      operation,
      "LinkedIn preparado. Escolha o video e clique em Continuar.",
    );
  }

  private async continueLinkedIn(operation: PendingOperation) {
    const devices = this.getFlowDevices("linkedin", operation.baseDevices);
    const pkg = "com.linkedin.android";

    if (operation.step === "select_media") {
      for (const device of devices) {
        this.log(operation.logs, `Escrevendo legenda LinkedIn em ${device.label}`);
        await this.tap(device, { x: 200, y: 400 });
        await sleep(2000);
        await this.typeCaption(device, operation.logs, 200, 400, false);
        await this.tap(device, { x: 150, y: 1450 });
      }

      const nextOperation: PendingOperation = {
        ...operation,
        step: "confirm_publish",
      };
      this.pendingOperation = nextOperation;

      return this.buildPendingResult(
        nextOperation,
        "Legenda inserida no LinkedIn. Prepare a tela final e clique em Continuar para publicar.",
      );
    }

    for (const device of devices) {
      await this.tap(device, { x: 615, y: 128 });
    }

    await this.countdown(operation.logs, LINKEDIN_UPLOAD_WAIT_MS / 1000);

    for (const device of devices) {
      await this.forceStop(device, pkg);
    }

    return this.advanceOperation(
      operation,
      "Fluxo de postagem no LinkedIn executado.",
    );
  }

  private async prepareOperation(operation: PendingOperation) {
    if (operation.requestedAction === "metrics") {
      return this.prepareMetricsCapture(operation);
    }

    switch (operation.currentFlow) {
      case "instagram":
        return this.prepareInstagram(operation);
      case "youtube":
        return this.prepareGenericFlow(
          operation,
          this.getGenericFlowConfig("youtube"),
        );
      case "tiktok":
        return this.prepareGenericFlow(
          operation,
          this.getGenericFlowConfig("tiktok"),
        );
      case "linkedin":
        return this.prepareLinkedIn(operation);
      default:
        throw new Error("Fluxo ADB nao suportado.");
    }
  }

  private async advanceOperation(operation: PendingOperation, completedMessage: string) {
    if (operation.remainingFlows.length > 0) {
      const [nextFlow, ...rest] = operation.remainingFlows;
      this.log(
        operation.logs,
        `${this.getFlowTitle(operation.currentFlow)} concluido. Preparando ${this.getFlowTitle(
          nextFlow,
        )}.`,
      );

      const nextOperation: PendingOperation = {
        ...operation,
        currentFlow: nextFlow,
        step: "select_media",
        remainingFlows: rest,
      };

      return this.prepareOperation(nextOperation);
    }

    this.pendingOperation = null;

    const statuses = await this.buildStatuses(operation.baseDevices);
    const finalMessage =
      operation.requestedAction === "master"
        ? "Ciclo completo de postagem executado."
        : completedMessage;

    if (operation.requestedAction === "master") {
      this.log(operation.logs, "TODOS OS CICLOS FINALIZADOS.");
    }

    return {
      ok: true,
      action: operation.requestedAction,
      message: finalMessage,
      startedAt: operation.startedAt,
      finishedAt: new Date().toISOString(),
      logs: operation.logs,
      statuses,
    } satisfies AdbActionResult;
  }

  private async startFlow(
    requestedAction: PendingOperation["requestedAction"],
    firstFlow: ExecutableFlow,
    remainingFlows: ExecutableFlow[],
    options: FlowOptions = {},
  ) {
    await this.ensureNoPendingOperation();
    const baseDevices = await this.resolveDevices(options.deviceKey);

    const operation: PendingOperation = {
      token: randomUUID(),
      requestedAction,
      currentFlow: firstFlow,
      step: "select_media",
      startedAt: new Date().toISOString(),
      logs: [],
      baseDevices,
      remainingFlows,
    };

    return this.prepareOperation(operation);
  }

  async startMetricsCapture(options: FlowOptions = {}) {
    await this.ensureNoPendingOperation();
    const baseDevices = await this.resolveDevices(options.deviceKey);
    const source = options.metricsSource ?? "instagram";

    const operation: PendingOperation = {
      token: randomUUID(),
      requestedAction: "metrics",
      currentFlow: source,
      step: "navigate_metrics",
      startedAt: new Date().toISOString(),
      logs: [],
      baseDevices,
      remainingFlows: [],
    };

    return this.prepareOperation(operation);
  }

  async postToInstagram(options: FlowOptions = {}) {
    return this.startFlow("instagram", "instagram", [], options);
  }

  async postToYouTube(options: FlowOptions = {}) {
    return this.startFlow("youtube", "youtube", [], options);
  }

  async postToTikTok(options: FlowOptions = {}) {
    return this.startFlow("tiktok", "tiktok", [], options);
  }

  async postToLinkedIn(options: FlowOptions = {}) {
    return this.startFlow("linkedin", "linkedin", [], options);
  }

  async postMasterCycle(options: FlowOptions = {}) {
    return this.startFlow(
      "master",
      "instagram",
      ["youtube", "tiktok", "linkedin"],
      options,
    );
  }

  async continuePendingOperation(token: string) {
    const operation = this.ensurePendingOperation(token);

    if (operation.requestedAction === "metrics") {
      return this.finishMetricsCapture(operation);
    }

    switch (operation.currentFlow) {
      case "instagram":
        return this.finishInstagram(operation);
      case "youtube":
        return this.finishGenericFlow(
          operation,
          this.getGenericFlowConfig("youtube"),
        );
      case "tiktok":
        return this.finishGenericFlow(
          operation,
          this.getGenericFlowConfig("tiktok"),
        );
      case "linkedin":
        return this.continueLinkedIn(operation);
      default:
        throw new Error("Fluxo pendente nao suportado.");
    }
  }

  async scrapeMetrics(device: DeviceRecord) {
    const serial = toSerial(device);
    const tempFile = `/sdcard/${device.deviceKey}_window_dump.xml`;
    await this.execAdb(["-s", serial, "shell", "uiautomator", "dump", tempFile]);
    const result = await this.execAdb(["-s", serial, "shell", "cat", tempFile]);
    const xml = result.stdout;

    const textMatches = [
      ...xml.matchAll(/text="([^"]+)"/g),
      ...xml.matchAll(/content-desc="([^"]+)"/g),
    ]
      .map((match) => match[1].trim())
      .filter(Boolean);

    const lines = Array.from(new Set(textMatches));

    return {
      followers: pickMetric(lines, ["seguidores", "followers"]),
      subscribers: pickMetric(lines, ["inscritos", "subscribers"]),
      likes: pickMetric(lines, ["curtidas", "likes"]),
      matchedTexts: lines.slice(0, 40),
      capturedAt: new Date().toISOString(),
    } satisfies DeviceMetrics;
  }

  async scrapeMetricsForDevices(deviceKey?: DeviceKey) {
    return this.startMetricsCapture({
      deviceKey,
      metricsSource: "instagram",
    });
  }
}

export const adbService = new AdbService();
