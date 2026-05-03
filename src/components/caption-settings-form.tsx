"use client";

import { useMemo, useState } from "react";

import { CaptionEditorRecord } from "@/lib/types";

type CaptionSettingsFormProps = {
  initialCaptions: CaptionEditorRecord[];
  supabaseConfigured: boolean;
  usingFallback: boolean;
  initialError?: string;
};

type SaveState = {
  status: "idle" | "saving" | "success" | "error";
  message?: string;
};

export function CaptionSettingsForm({
  initialCaptions,
  supabaseConfigured,
  usingFallback,
  initialError,
}: CaptionSettingsFormProps) {
  const [captions, setCaptions] = useState(initialCaptions);
  const [saveState, setSaveState] = useState<SaveState>({
    status: "idle",
    message: initialError,
  });

  const totalCharacters = useMemo(
    () =>
      captions.reduce(
        (sum, item) => sum + item.general.length + item.youtube.length,
        0,
      ),
    [captions],
  );

  function updateCaption(
    deviceKey: CaptionEditorRecord["deviceKey"],
    field: "general" | "youtube",
    value: string,
  ) {
    setCaptions((current) =>
      current.map((caption) =>
        caption.deviceKey === deviceKey
          ? {
              ...caption,
              [field]: value,
            }
          : caption,
      ),
    );
  }

  async function handleSave() {
    setSaveState({
      status: "saving",
      message: "Salvando captions no Supabase...",
    });

    try {
      const response = await fetch("/api/captions", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ captions }),
      });

      const payload = (await response.json()) as {
        captions?: CaptionEditorRecord[];
        error?: string;
      };

      if (!response.ok || !payload.captions) {
        throw new Error(payload.error ?? "Falha ao salvar as captions.");
      }

      setCaptions(payload.captions);
      setSaveState({
        status: "success",
        message: "Legendas atualizadas com sucesso.",
      });
    } catch (error) {
      setSaveState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Nao foi possivel salvar as captions.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Perfis</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {captions.length}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            DiligenceGo, LicitMASA e LucraJa.
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Caracteres</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {new Intl.NumberFormat("pt-BR").format(totalCharacters)}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            Soma das legendas gerais e do YouTube.
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Fonte atual</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {usingFallback ? "Fallback" : "Supabase"}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            {usingFallback
              ? "A tela carregou captions padrao locais."
              : "As captions exibidas vieram da tabela captions."}
          </p>
        </div>
      </section>

      {!supabaseConfigured ? (
        <div className="rounded-3xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm text-amber-100">
          Configure `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`
          para salvar as captions no banco.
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
              Captions dos fluxos ADB
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              A legenda geral atende Instagram, TikTok e LinkedIn. A legenda
              YouTube e usada no YouTube Studio.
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
              : "Salvar captions"}
          </button>
        </div>

        <div className="mt-6 grid gap-4">
          {captions.map((caption) => (
            <article
              key={caption.deviceKey}
              className="rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-5"
            >
              <h3 className="text-xl font-semibold text-white">{caption.label}</h3>

              <div className="mt-5 space-y-2">
                <label className="text-sm font-medium text-slate-300">
                  Geral (Instagram / TikTok / LinkedIn)
                </label>
                <textarea
                  rows={5}
                  value={caption.general}
                  onChange={(event) =>
                    updateCaption(
                      caption.deviceKey,
                      "general",
                      event.target.value,
                    )
                  }
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400"
                />
              </div>

              <div className="mt-4 space-y-2">
                <label className="text-sm font-medium text-slate-300">
                  YouTube Studio
                </label>
                <textarea
                  rows={3}
                  value={caption.youtube}
                  onChange={(event) =>
                    updateCaption(
                      caption.deviceKey,
                      "youtube",
                      event.target.value,
                    )
                  }
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400"
                />
                <p className="text-xs text-slate-500">
                  Tamanho atual: {caption.youtube.length} caracteres.
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
