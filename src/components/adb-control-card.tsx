"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  AdbActionResult,
  DeviceMetricHistory,
  DeviceConnectionStatus,
  DeviceDashboardStatus,
  DeviceMetrics,
  DeviceRecord,
  MetricHistoryPoint,
} from "@/lib/types";

type AdbControlCardProps = {
  initialDevices: DeviceRecord[];
  initialMetricHistory: DeviceMetricHistory[];
  initialHistoryUsingFallback: boolean;
};

type ConnectionPayload = {
  devices: DeviceRecord[];
  connections: DeviceConnectionStatus[];
  pending?: AdbActionResult["pending"];
};

type MetricHistoryPayload = {
  history: DeviceMetricHistory[];
  supabaseConfigured: boolean;
  usingFallback: boolean;
  error?: string;
};

type RequestState = {
  loading: boolean;
  message?: string;
  error?: string;
};

function buildInitialStatuses(devices: DeviceRecord[]): DeviceDashboardStatus[] {
  return devices.map((device) => ({
    device,
    connection: {
      deviceKey: device.deviceKey,
      label: device.label,
      serial: `${device.ipAddress}:${device.port}`,
      connected: false,
      isActive: device.isActive,
      updatedAt: device.updatedAt,
      message: "Aguardando verificacao de conexao.",
    },
  }));
}

function mergeConnectionPayload(payload: ConnectionPayload): DeviceDashboardStatus[] {
  return payload.devices.map((device) => ({
    device,
    connection:
      payload.connections.find((item) => item.deviceKey === device.deviceKey) ?? {
        deviceKey: device.deviceKey,
        label: device.label,
        serial: `${device.ipAddress}:${device.port}`,
        connected: false,
        isActive: device.isActive,
        updatedAt: device.updatedAt,
        message: "Sem retorno do adb.",
      },
  }));
}

function metricValue(value?: number) {
  if (value === undefined) {
    return "--";
  }

  return new Intl.NumberFormat("pt-BR").format(value);
}

export function AdbControlCard({
  initialDevices,
  initialMetricHistory,
  initialHistoryUsingFallback,
}: AdbControlCardProps) {
  const [statuses, setStatuses] = useState<DeviceDashboardStatus[]>(
    buildInitialStatuses(initialDevices),
  );
  const [metricHistory, setMetricHistory] =
    useState<DeviceMetricHistory[]>(initialMetricHistory);
  const [historyUsingFallback, setHistoryUsingFallback] = useState(
    initialHistoryUsingFallback,
  );
  const [pendingPrompt, setPendingPrompt] = useState<AdbActionResult["pending"]>();
  const [showPendingModal, setShowPendingModal] = useState(false);
  const [metricsSource, setMetricsSource] = useState<
    "instagram" | "youtube" | "tiktok" | "linkedin"
  >("instagram");
  const [logs, setLogs] = useState<string[]>([]);
  const [requestState, setRequestState] = useState<RequestState>({
    loading: true,
    message: "Consultando conexoes ADB...",
  });
  const lastAlertTokenRef = useRef<string | undefined>(undefined);

  const connectedCount = useMemo(
    () => statuses.filter((status) => status.connection.connected).length,
    [statuses],
  );
  const historySamplesCount = useMemo(
    () =>
      metricHistory.reduce((total, deviceHistory) => total + deviceHistory.samples.length, 0),
    [metricHistory],
  );
  const pendingStepLabel = useMemo(() => {
    if (!pendingPrompt) {
      return undefined;
    }

    if (pendingPrompt.step === "navigate_metrics") {
      return "Navegar para metricas";
    }

    return pendingPrompt.step === "confirm_publish"
      ? "Confirmar publicacao"
      : "Selecionar video";
  }, [pendingPrompt]);

  function playPendingAlert() {
    if (typeof window === "undefined") {
      return;
    }

    const AudioContextConstructor =
      window.AudioContext ||
      (
        window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;

    if (!AudioContextConstructor) {
      return;
    }

    const audioContext = new AudioContextConstructor();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    const now = audioContext.currentTime;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    oscillator.frequency.setValueAtTime(1174, now + 0.18);
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.start(now);
    oscillator.stop(now + 0.45);

    oscillator.onended = () => {
      void audioContext.close();
    };
  }

  function applyPendingPrompt(nextPending: AdbActionResult["pending"]) {
    setPendingPrompt(nextPending);

    if (nextPending) {
      setShowPendingModal(true);
    }
  }

  function metricsSourceLabel(
    value: "instagram" | "youtube" | "tiktok" | "linkedin",
  ) {
    return (
      {
        instagram: "Instagram Lite",
        youtube: "YouTube Studio",
        tiktok: "TikTok Lite",
        linkedin: "LinkedIn",
      } as const
    )[value];
  }

  async function fetchConnections() {
    const response = await fetch("/api/adb", { cache: "no-store" });
    const payload = (await response.json()) as ConnectionPayload & {
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? "Falha ao consultar conexoes.");
    }

    return payload;
  }

  async function fetchMetricHistory() {
    const response = await fetch("/api/metrics?limit=10", {
      cache: "no-store",
    });
    const payload = (await response.json()) as MetricHistoryPayload;

    if (!response.ok) {
      throw new Error(payload.error ?? "Falha ao consultar historico de metricas.");
    }

    return payload;
  }

  async function refreshConnections() {
    setRequestState({ loading: true, message: "Consultando conexoes ADB..." });

    try {
      const payload = await fetchConnections();
      setStatuses(mergeConnectionPayload(payload));
      applyPendingPrompt(payload.pending);
      setRequestState({
        loading: false,
        message: "Status de conexao atualizado.",
      });
    } catch (error) {
      setRequestState({
        loading: false,
        error:
          error instanceof Error
            ? error.message
            : "Nao foi possivel consultar o ADB.",
      });
    }
  }

  async function runAction(
    action:
      | "connect"
      | "instagram"
      | "youtube"
      | "tiktok"
      | "linkedin"
      | "master"
      | "metrics"
      | "continue"
      | "cancel",
    deviceKey?: DeviceRecord["deviceKey"],
    token?: string,
  ) {
    const actionLabel: Record<typeof action, string> = {
      connect: "Conectando dispositivos",
      instagram: "Executando Instagram",
      youtube: "Executando YouTube",
      tiktok: "Executando TikTok",
      linkedin: "Executando LinkedIn",
      master: "Executando ciclo completo",
      metrics: "Preparando leitura de metricas",
      continue: "Continuando fluxo pendente",
      cancel: "Cancelando fluxo pendente",
    };

    setRequestState({
      loading: true,
      message: `${actionLabel[action]}...`,
    });

    try {
      const response = await fetch("/api/adb", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action,
          deviceKey,
          token,
          metricsSource,
        }),
      });

      const payload = (await response.json()) as
        | (AdbActionResult & { error?: string })
        | (ConnectionPayload & { error?: string });

      if (!response.ok) {
        throw new Error(payload.error ?? "Falha ao executar acao ADB.");
      }

      if ("statuses" in payload) {
        setStatuses(payload.statuses);
        setLogs(payload.logs);
        applyPendingPrompt(payload.pending);

        if (payload.action === "metrics") {
          try {
            const historyPayload = await fetchMetricHistory();
            setMetricHistory(historyPayload.history);
            setHistoryUsingFallback(historyPayload.usingFallback);
          } catch {
            // Mantem a ultima visualizacao de historico caso a leitura falhe.
          }
        }

        setRequestState({
          loading: false,
          message: payload.message,
        });
        return;
      }

      setStatuses(mergeConnectionPayload(payload));
      setLogs([]);
      applyPendingPrompt(payload.pending);
      setRequestState({
        loading: false,
        message: "Conexao ADB atualizada.",
      });
    } catch (error) {
      setRequestState({
        loading: false,
        error:
          error instanceof Error
            ? error.message
            : "Nao foi possivel executar a acao.",
      });
    }
  }

  useEffect(() => {
    async function loadInitialConnections() {
      try {
        const payload = await fetchConnections();
        setStatuses(mergeConnectionPayload(payload));
        applyPendingPrompt(payload.pending);
        setRequestState({
          loading: false,
          message: "Status de conexao atualizado.",
        });
      } catch (error) {
        setRequestState({
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Nao foi possivel consultar o ADB.",
        });
      }
    }

    void loadInitialConnections();
  }, []);

  useEffect(() => {
    if (!pendingPrompt?.token) {
      return;
    }

    if (lastAlertTokenRef.current === pendingPrompt.token) {
      return;
    }

    lastAlertTokenRef.current = pendingPrompt.token;
    playPendingAlert();
  }, [pendingPrompt]);

  function appButtonClass(
    flow: "instagram" | "youtube" | "tiktok" | "linkedin" | "master",
  ) {
    const isCurrentFlow = pendingPrompt?.currentFlow === flow;
    const isMasterPending = flow === "master" && pendingPrompt?.action === "master";

    if (isCurrentFlow || isMasterPending) {
      return "rounded-2xl border border-cyan-300/40 bg-cyan-400/20 px-4 py-3 text-sm font-semibold text-cyan-50 transition hover:bg-cyan-400/25 disabled:opacity-60";
    }

    return "rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-60";
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
          <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
            Adb Orchestrator
          </p>
          <h2 className="mt-3 text-3xl font-semibold text-white">
            Controle central dos 3 celulares
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">
            Dispara conexao, fluxo de postagem por app e captura de metricas com
            `uiautomator dump` usando os IPs salvos no Supabase.
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="rounded-3xl border border-white/10 bg-slate-950/60 p-4">
              <p className="text-sm text-slate-400">Conectados</p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {connectedCount}/{statuses.length}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-950/60 p-4">
              <p className="text-sm text-slate-400">Confirmacao manual</p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {pendingPrompt ? "Pendente" : "Pronta"}
              </p>
              <p className="mt-2 text-sm text-slate-400">
                {pendingPrompt
                  ? `${pendingPrompt.currentFlow} • ${pendingStepLabel}`
                  : "Sem etapa aguardando voce."}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-950/60 p-4">
              <p className="text-sm text-slate-400">Modo</p>
              <p className="mt-2 text-3xl font-semibold text-white">ADB local</p>
            </div>
          </div>

          <div className="mt-4 rounded-3xl border border-white/10 bg-slate-950/40 p-4">
            <p className="text-sm text-slate-400">Historico carregado</p>
            <p className="mt-2 text-2xl font-semibold text-white">
              {historySamplesCount} leituras
            </p>
            <p className="mt-2 text-sm text-slate-400">
              {historyUsingFallback
                ? "Sem dados do Supabase no momento; exibindo base local vazia."
                : "Timeline vinda da tabela device_metrics."}
            </p>
            <p className="mt-3 text-xs text-slate-500">
              Fonte atual da leitura guiada: {metricsSourceLabel(metricsSource)}.
            </p>
          </div>
        </div>

        <div className="rounded-[2rem] border border-white/10 bg-slate-950/75 p-5 sm:p-6">
          <p className="text-sm font-medium text-cyan-200">Execucao</p>
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-sm text-slate-300">
              O fluxo agora para e espera sua confirmacao manual, como no popup
              do script Python. Nao existe mais cronometro para selecao de video.
            </p>
          </div>

          <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-sm font-medium text-slate-200">
              App base para leitura de metricas
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(
                ["instagram", "youtube", "tiktok", "linkedin"] as const
              ).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMetricsSource(option)}
                  disabled={requestState.loading || Boolean(pendingPrompt)}
                  className={`rounded-2xl border px-4 py-3 text-sm font-semibold transition disabled:opacity-60 ${
                    metricsSource === option
                      ? "border-cyan-300/40 bg-cyan-400/20 text-cyan-50"
                      : "border-white/10 bg-white/5 text-white hover:bg-white/10"
                  }`}
                >
                  {metricsSourceLabel(option)}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-slate-400">
              Ao clicar em `Ler metricas`, o app selecionado sera aberto nos
              celulares. Depois voce navega manualmente ate a tela de perfil ou
              analytics e confirma a captura.
            </p>
          </div>

          {pendingPrompt ? (
            <div className="mt-4 rounded-2xl border border-cyan-400/30 bg-cyan-400/10 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">
                    Aguardando voce
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-white">
                    {pendingPrompt.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-cyan-50/90">
                    {pendingPrompt.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPendingModal(true)}
                  className="rounded-full border border-cyan-300/30 px-3 py-1 text-xs text-cyan-100 transition hover:bg-cyan-400/10"
                >
                  Abrir modal
                </button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => runAction("continue", undefined, pendingPrompt.token)}
                  disabled={requestState.loading}
                  className="rounded-2xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-60"
                >
                  {pendingPrompt.confirmLabel}
                </button>
                <button
                  type="button"
                  onClick={() => runAction("cancel", undefined, pendingPrompt.token)}
                  disabled={requestState.loading}
                  className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-60"
                >
                  Cancelar fluxo
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={refreshConnections}
              disabled={requestState.loading}
              className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
            >
              Atualizar status
            </button>
            <button
              type="button"
              onClick={() => runAction("connect")}
              disabled={requestState.loading || Boolean(pendingPrompt)}
              className="rounded-2xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-60"
            >
              Conectar tudo
            </button>
            <button
              type="button"
              onClick={() => runAction("metrics")}
              disabled={requestState.loading || Boolean(pendingPrompt)}
              className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
            >
                Preparar leitura
            </button>
            <button
              type="button"
              onClick={() => runAction("instagram")}
              disabled={requestState.loading || Boolean(pendingPrompt)}
              className={appButtonClass("instagram")}
            >
              Instagram Lite
            </button>
            <button
              type="button"
              onClick={() => runAction("youtube")}
              disabled={requestState.loading || Boolean(pendingPrompt)}
              className={appButtonClass("youtube")}
            >
              YouTube Studio
            </button>
            <button
              type="button"
              onClick={() => runAction("tiktok")}
              disabled={requestState.loading || Boolean(pendingPrompt)}
              className={appButtonClass("tiktok")}
            >
              TikTok Lite
            </button>
            <button
              type="button"
              onClick={() => runAction("linkedin")}
              disabled={requestState.loading || Boolean(pendingPrompt)}
              className={appButtonClass("linkedin")}
            >
              LinkedIn
            </button>
          </div>

          <button
            type="button"
            onClick={() => runAction("master")}
            disabled={requestState.loading || Boolean(pendingPrompt)}
            className={`${appButtonClass("master")} mt-3 w-full bg-cyan-400 text-slate-950 hover:bg-cyan-300`}
          >
            Disparar ciclo completo
          </button>

          {(requestState.message || requestState.error) && (
            <div
              className={`mt-4 rounded-2xl border p-4 text-sm ${
                requestState.error
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-100"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-100"
              }`}
            >
              {requestState.error ?? requestState.message}
            </div>
          )}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-4">
          {statuses.map((status) => (
            <article
              key={status.device.deviceKey}
              className="rounded-[2rem] border border-white/10 bg-white/5 p-5"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex items-center gap-3">
                    <h3 className="text-2xl font-semibold text-white">
                      {status.device.label}
                    </h3>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        status.connection.connected
                          ? "bg-emerald-500/15 text-emerald-200"
                          : "bg-rose-500/15 text-rose-200"
                      }`}
                    >
                      {status.connection.connected ? "Conectado" : "Offline"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-400">
                    Serial ADB: {status.connection.serial}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    {status.connection.message}
                  </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => runAction("connect", status.device.deviceKey)}
                    disabled={requestState.loading}
                    className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-60"
                  >
                    Reconectar
                  </button>
                  <button
                    type="button"
                    onClick={() => runAction("metrics", status.device.deviceKey)}
                    disabled={requestState.loading}
                    className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-60"
                  >
                    Ler metricas
                  </button>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <MetricBox label="Seguidores" metrics={status.metrics} type="followers" />
                <MetricBox label="Inscritos" metrics={status.metrics} type="subscribers" />
                <MetricBox label="Curtidas" metrics={status.metrics} type="likes" />
              </div>
            </article>
          ))}
        </div>

        <aside className="rounded-[2rem] border border-white/10 bg-slate-950/75 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xl font-semibold text-white">Log operacional</h3>
            <button
              type="button"
              onClick={() => setLogs([])}
              className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 transition hover:bg-white/5"
            >
              Limpar
            </button>
          </div>

          <div className="mt-4 max-h-[34rem] space-y-2 overflow-auto rounded-2xl border border-white/10 bg-black/20 p-4">
            {logs.length > 0 ? (
              logs.map((line, index) => (
                <p
                  key={`${line}-${index}`}
                  className="text-xs leading-6 text-slate-300"
                >
                  {line}
                </p>
              ))
            ) : (
              <p className="text-sm text-slate-500">
                Os logs das execucoes ADB aparecerao aqui.
              </p>
            )}
          </div>
        </aside>
      </section>

      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
              Historico
            </p>
            <h3 className="mt-2 text-2xl font-semibold text-white">
              Evolucao das metricas por aparelho
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Usa os registros persistidos em `device_metrics` para mostrar a
              sequencia mais recente de seguidores, inscritos e curtidas.
            </p>
          </div>

          <button
            type="button"
            onClick={async () => {
              setRequestState({
                loading: true,
                message: "Atualizando historico de metricas...",
              });

              try {
                const payload = await fetchMetricHistory();
                setMetricHistory(payload.history);
                setHistoryUsingFallback(payload.usingFallback);
                setRequestState({
                  loading: false,
                  message: "Historico de metricas atualizado.",
                });
              } catch (error) {
                setRequestState({
                  loading: false,
                  error:
                    error instanceof Error
                      ? error.message
                      : "Nao foi possivel atualizar o historico.",
                });
              }
            }}
            disabled={requestState.loading}
            className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-60"
          >
            Atualizar historico
          </button>
        </div>

        <div className="mt-6 grid gap-4 xl:grid-cols-3">
          {metricHistory.map((deviceHistory) => (
            <MetricHistoryCard
              key={deviceHistory.deviceKey}
              history={deviceHistory}
            />
          ))}
        </div>
      </section>

      {pendingPrompt && showPendingModal ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-[2rem] border border-cyan-400/30 bg-slate-950 p-6 shadow-2xl shadow-cyan-950/40">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
                  Confirmacao manual
                </p>
                <h3 className="mt-3 text-2xl font-semibold text-white">
                  {pendingPrompt.title}
                </h3>
                <p className="mt-3 text-sm leading-7 text-slate-300">
                  {pendingPrompt.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPendingModal(false)}
                className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 transition hover:bg-white/5"
              >
                Minimizar
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <PendingMetaCard label="Fluxo" value={pendingPrompt.currentFlow} />
              <PendingMetaCard
                label="Etapa"
                value={pendingStepLabel ?? pendingPrompt.step}
              />
              <PendingMetaCard label="Acao raiz" value={pendingPrompt.action} />
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-sm text-slate-300">
                Depois de concluir a etapa no celular, clique no botao abaixo.
                Se precisar interromper o fluxo, use `Cancelar fluxo`.
              </p>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => runAction("continue", undefined, pendingPrompt.token)}
                disabled={requestState.loading}
                className="rounded-2xl bg-cyan-400 px-4 py-4 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-60"
              >
                {pendingPrompt.confirmLabel}
              </button>
              <button
                type="button"
                onClick={() => runAction("cancel", undefined, pendingPrompt.token)}
                disabled={requestState.loading}
                className="rounded-2xl border border-white/10 bg-slate-900 px-4 py-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                Cancelar fluxo
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingPrompt ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cyan-400/20 bg-slate-950/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-300/80">
                Etapa pendente
              </p>
              <p className="truncate text-sm font-semibold text-white">
                {pendingPrompt.currentFlow} • {pendingStepLabel}
              </p>
              <p className="truncate text-xs text-slate-400">
                {pendingPrompt.description}
              </p>
            </div>
            <div className="grid shrink-0 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setShowPendingModal(true)}
                className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Ver etapa
              </button>
              <button
                type="button"
                onClick={() => runAction("continue", undefined, pendingPrompt.token)}
                disabled={requestState.loading}
                className="rounded-2xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-60"
              >
                Continuar
              </button>
              <button
                type="button"
                onClick={() => runAction("cancel", undefined, pendingPrompt.token)}
                disabled={requestState.loading}
                className="rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MetricBox({
  label,
  metrics,
  type,
}: {
  label: string;
  metrics?: DeviceMetrics;
  type: "followers" | "subscribers" | "likes";
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-slate-950/65 p-4">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">
        {metricValue(metrics?.[type])}
      </p>
      <p className="mt-2 text-xs text-slate-500">
        {metrics?.capturedAt
          ? `Atualizado em ${new Date(metrics.capturedAt).toLocaleString("pt-BR")}`
          : "Sem leitura recente"}
      </p>
    </div>
  );
}

function PendingMetaCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className="mt-2 text-base font-semibold capitalize text-white">{value}</p>
    </div>
  );
}

function MetricHistoryCard({
  history,
}: {
  history: DeviceMetricHistory;
}) {
  const latest = history.samples.at(-1);

  return (
    <article className="rounded-[2rem] border border-white/10 bg-slate-950/70 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-lg font-semibold text-white">{history.label}</h4>
          <p className="mt-1 text-sm text-slate-400">
            {history.samples.length > 0
              ? `${history.samples.length} leituras recentes`
              : "Sem amostras gravadas ainda"}
          </p>
        </div>
        <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">
          {latest
            ? new Date(latest.capturedAt).toLocaleDateString("pt-BR")
            : "Sem dados"}
        </span>
      </div>

      <div className="mt-5 grid gap-4">
        <HistoryMetricSection
          title="Seguidores"
          color="#22d3ee"
          samples={history.samples}
          selector={(sample) => sample.followers}
        />
        <HistoryMetricSection
          title="Inscritos"
          color="#a78bfa"
          samples={history.samples}
          selector={(sample) => sample.subscribers}
        />
        <HistoryMetricSection
          title="Curtidas"
          color="#34d399"
          samples={history.samples}
          selector={(sample) => sample.likes}
        />
      </div>

      <div className="mt-5 rounded-2xl border border-white/10 bg-black/20 p-3">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
          Ultimas leituras
        </p>
        <div className="mt-3 space-y-2">
          {history.samples.length > 0 ? (
            [...history.samples].reverse().slice(0, 4).map((sample) => (
              <div
                key={sample.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2 text-xs text-slate-300"
              >
                <span>{new Date(sample.capturedAt).toLocaleString("pt-BR")}</span>
                <span>Seg: {metricValue(sample.followers)}</span>
                <span>Ins: {metricValue(sample.subscribers)}</span>
                <span>Cur: {metricValue(sample.likes)}</span>
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-500">
              Rode &quot;Ler metricas&quot; para comecar a preencher o historico.
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function HistoryMetricSection({
  title,
  color,
  samples,
  selector,
}: {
  title: string;
  color: string;
  samples: MetricHistoryPoint[];
  selector: (sample: MetricHistoryPoint) => number | undefined;
}) {
  const values = samples.map(selector).filter((value) => value !== undefined);
  const latest = samples.length > 0 ? selector(samples[samples.length - 1]) : undefined;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-300">{title}</p>
        <p className="text-sm font-semibold text-white">{metricValue(latest)}</p>
      </div>
      <div className="mt-3">
        <Sparkline values={values} color={color} />
      </div>
    </div>
  );
}

function Sparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  if (values.length === 0) {
    return (
      <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500">
        Sem historico
      </div>
    );
  }

  const width = 280;
  const height = 80;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = values.map((value, index) => {
    const x = (index / Math.max(values.length - 1, 1)) * width;
    const y = height - ((value - min) / range) * (height - 12) - 6;
    return `${x},${y}`;
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-20 w-full overflow-visible"
      preserveAspectRatio="none"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(" ")}
      />
    </svg>
  );
}
