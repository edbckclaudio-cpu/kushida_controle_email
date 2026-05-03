"use client";

import { useMemo, useState } from "react";

import { DeviceRecord, DeviceUpdateInput } from "@/lib/types";

type DeviceSettingsFormProps = {
  initialDevices: DeviceRecord[];
  supabaseConfigured: boolean;
  usingFallback: boolean;
  initialError?: string;
};

type SaveState = {
  status: "idle" | "saving" | "success" | "error";
  message?: string;
};

export function DeviceSettingsForm({
  initialDevices,
  supabaseConfigured,
  usingFallback,
  initialError,
}: DeviceSettingsFormProps) {
  const [devices, setDevices] = useState(initialDevices);
  const [saveState, setSaveState] = useState<SaveState>({
    status: "idle",
    message: initialError,
  });

  const activeCount = useMemo(
    () => devices.filter((device) => device.isActive).length,
    [devices],
  );

  function updateDevice(
    deviceKey: DeviceRecord["deviceKey"],
    field: keyof DeviceUpdateInput,
    value: string | number | boolean,
  ) {
    setDevices((current) =>
      current.map((device) =>
        device.deviceKey === deviceKey
          ? {
              ...device,
              [field]: value,
            }
          : device,
      ),
    );
  }

  async function handleSave() {
    setSaveState({ status: "saving", message: "Salvando IPs no Supabase..." });

    try {
      const response = await fetch("/api/devices", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          devices: devices.map((device) => ({
            deviceKey: device.deviceKey,
            label: device.label,
            ipAddress: device.ipAddress,
            port: Number(device.port),
            isActive: device.isActive,
            notes: device.notes,
          })),
        }),
      });

      const payload = (await response.json()) as {
        devices?: DeviceRecord[];
        error?: string;
      };

      if (!response.ok || !payload.devices) {
        throw new Error(payload.error ?? "Falha ao salvar os dispositivos.");
      }

      setDevices(payload.devices);
      setSaveState({
        status: "success",
        message: "IPs atualizados com sucesso e sincronizados com o backend.",
      });
    } catch (error) {
      setSaveState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Nao foi possivel salvar os IPs.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Aparelhos ativos</p>
          <p className="mt-2 text-3xl font-semibold text-white">{activeCount}</p>
          <p className="mt-2 text-sm text-slate-400">
            Fluxo preparado para os 3 celulares simultaneamente.
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Persistencia</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {supabaseConfigured ? "Supabase" : "Pendente"}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            {supabaseConfigured
              ? "Configurado para atualizar os IPs de forma centralizada."
              : "Defina as variaveis do Supabase para gravar no banco."}
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Modo atual</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {usingFallback ? "Fallback" : "Online"}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            {usingFallback
              ? "A UI esta carregando valores padrao enquanto o banco nao responde."
              : "Dados vindos da tabela devices em tempo real."}
          </p>
        </div>
      </section>

      {!supabaseConfigured ? (
        <div className="rounded-3xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm text-amber-100">
          Configure `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`
          para salvar os IPs no banco.
        </div>
      ) : null}

      {saveState.message ? (
        <div
          className={`rounded-3xl border p-4 text-sm ${
            saveState.status === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-100"
              : saveState.status === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100"
                : "border-cyan-400/30 bg-cyan-400/10 text-cyan-100"
          }`}
        >
          {saveState.message}
        </div>
      ) : null}

      <section className="rounded-[2rem] border border-white/10 bg-slate-950/70 p-4 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
              Settings
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-white">
              Configuracao de IPs ADB
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              Sempre que o IP do roteador mudar, atualize aqui para manter as
              automacoes de Instagram, YouTube, TikTok e LinkedIn conectadas.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saveState.status === "saving" || !supabaseConfigured}
            className="rounded-2xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saveState.status === "saving"
              ? "Salvando..."
              : "Salvar configuracoes"}
          </button>
        </div>

        <div className="mt-6 grid gap-4">
          {devices.map((device) => {
            const adbEndpoint = `${device.ipAddress}:${device.port}`;

            return (
              <article
                key={device.deviceKey}
                className="rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <h3 className="text-xl font-semibold text-white">
                      {device.label}
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">
                      Endpoint ADB atual: {adbEndpoint}
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-3 rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200">
                    <input
                      type="checkbox"
                      checked={device.isActive}
                      onChange={(event) =>
                        updateDevice(
                          device.deviceKey,
                          "isActive",
                          event.target.checked,
                        )
                      }
                      className="h-4 w-4 accent-cyan-400"
                    />
                    Ativo
                  </label>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-[1.1fr_0.45fr]">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">
                      Endereco IP
                    </label>
                    <input
                      type="text"
                      value={device.ipAddress}
                      onChange={(event) =>
                        updateDevice(
                          device.deviceKey,
                          "ipAddress",
                          event.target.value,
                        )
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">
                      Porta
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={65535}
                      value={device.port}
                      onChange={(event) =>
                        updateDevice(
                          device.deviceKey,
                          "port",
                          Number(event.target.value),
                        )
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <label className="text-sm font-medium text-slate-300">
                    Observacoes
                  </label>
                  <textarea
                    value={device.notes}
                    onChange={(event) =>
                      updateDevice(device.deviceKey, "notes", event.target.value)
                    }
                    rows={3}
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400"
                  />
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
