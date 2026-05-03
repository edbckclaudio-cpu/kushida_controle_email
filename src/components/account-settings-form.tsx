"use client";

import { useMemo, useState } from "react";

import { AccountEditorRecord } from "@/lib/types";

type AccountSettingsFormProps = {
  initialAccounts: AccountEditorRecord[];
  supabaseConfigured: boolean;
  usingFallback: boolean;
  initialError?: string;
};

type SaveState = {
  status: "idle" | "saving" | "success" | "error";
  message?: string;
};

function newAccount(): AccountEditorRecord {
  return {
    localId: crypto.randomUUID(),
    label: "",
    email: "",
    provider: "gmail",
    imapHost: "imap.gmail.com",
    imapPort: 993,
    imapSecure: true,
    imapUsername: "",
    appPassword: "",
    notes: "",
    isActive: true,
  };
}

export function AccountSettingsForm({
  initialAccounts,
  supabaseConfigured,
  usingFallback,
  initialError,
}: AccountSettingsFormProps) {
  const [accounts, setAccounts] = useState<AccountEditorRecord[]>(initialAccounts);
  const [saveState, setSaveState] = useState<SaveState>({
    status: "idle",
    message: initialError,
  });

  const activeCount = useMemo(
    () => accounts.filter((account) => account.isActive).length,
    [accounts],
  );

  function updateAccount(
    localId: string,
    field: keyof AccountEditorRecord,
    value: string | number | boolean,
  ) {
    setAccounts((current) =>
      current.map((account) =>
        account.localId === localId
          ? {
              ...account,
              [field]: value,
            }
          : account,
      ),
    );
  }

  function addAccount() {
    setAccounts((current) => [...current, newAccount()]);
  }

  async function handleSave() {
    setSaveState({
      status: "saving",
      message: "Salvando contas IMAP...",
    });

    try {
      const response = await fetch("/api/accounts", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ accounts }),
      });

      const payload = (await response.json()) as {
        accounts?: AccountEditorRecord[];
        error?: string;
      };

      if (!response.ok || !payload.accounts) {
        throw new Error(payload.error ?? "Falha ao salvar as contas.");
      }

      setAccounts(payload.accounts);
      setSaveState({
        status: "success",
        message: "Contas IMAP atualizadas com sucesso.",
      });
    } catch (error) {
      setSaveState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Nao foi possivel salvar as contas.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Total de contas</p>
          <p className="mt-2 text-3xl font-semibold text-white">{accounts.length}</p>
          <p className="mt-2 text-sm text-slate-400">
            Sem limite de cadastros.
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Contas ativas</p>
          <p className="mt-2 text-3xl font-semibold text-white">{activeCount}</p>
          <p className="mt-2 text-sm text-slate-400">
            Serao usadas no scan e na limpeza nuclear.
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-slate-400">Origem</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {usingFallback ? "Fallback" : "Supabase"}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            {usingFallback
              ? "Nenhuma conta carregada do banco neste momento."
              : "Dados sincronizados com a tabela accounts."}
          </p>
        </div>
      </section>

      {!supabaseConfigured ? (
        <div className="rounded-3xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm text-amber-100">
          Configure `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`
          para gravar as contas no banco.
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
              Contas IMAP
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              Cadastre quantas contas quiser com e-mail, host, porta e senha de
              app. O usuario IMAP pode ser o proprio e-mail ou um login
              especifico.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={addAccount}
              className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Adicionar conta
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saveState.status === "saving" || !supabaseConfigured}
              className="rounded-2xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saveState.status === "saving" ? "Salvando..." : "Salvar contas"}
            </button>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          {accounts.length > 0 ? (
            accounts.map((account) => (
              <article
                key={account.localId}
                className="rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-5"
              >
                <div className="grid gap-4 lg:grid-cols-2">
                  <Field label="Label">
                    <input
                      value={account.label}
                      onChange={(event) =>
                        updateAccount(account.localId, "label", event.target.value)
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </Field>
                  <Field label="E-mail">
                    <input
                      type="email"
                      value={account.email}
                      onChange={(event) => {
                        updateAccount(account.localId, "email", event.target.value);
                        updateAccount(
                          account.localId,
                          "imapUsername",
                          event.target.value,
                        );
                      }}
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </Field>
                  <Field label="Host IMAP">
                    <input
                      value={account.imapHost}
                      onChange={(event) =>
                        updateAccount(account.localId, "imapHost", event.target.value)
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </Field>
                  <Field label="Porta">
                    <input
                      type="number"
                      value={account.imapPort}
                      onChange={(event) =>
                        updateAccount(
                          account.localId,
                          "imapPort",
                          Number(event.target.value),
                        )
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </Field>
                  <Field label="Usuario IMAP">
                    <input
                      value={account.imapUsername}
                      onChange={(event) =>
                        updateAccount(
                          account.localId,
                          "imapUsername",
                          event.target.value,
                        )
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </Field>
                  <Field label="Provider">
                    <select
                      value={account.provider}
                      onChange={(event) =>
                        updateAccount(account.localId, "provider", event.target.value)
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    >
                      <option value="gmail">Gmail</option>
                      <option value="outlook">Outlook</option>
                      <option value="yahoo">Yahoo</option>
                      <option value="custom">Custom</option>
                    </select>
                  </Field>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto_auto]">
                  <Field label="Senha de App">
                    <input
                      type="password"
                      value={account.appPassword}
                      onChange={(event) =>
                        updateAccount(
                          account.localId,
                          "appPassword",
                          event.target.value,
                        )
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </Field>
                  <label className="flex items-end gap-3 rounded-2xl border border-white/10 px-4 py-3 text-sm text-slate-200">
                    <input
                      type="checkbox"
                      checked={account.imapSecure}
                      onChange={(event) =>
                        updateAccount(
                          account.localId,
                          "imapSecure",
                          event.target.checked,
                        )
                      }
                      className="h-4 w-4 accent-cyan-400"
                    />
                    SSL/TLS
                  </label>
                  <label className="flex items-end gap-3 rounded-2xl border border-white/10 px-4 py-3 text-sm text-slate-200">
                    <input
                      type="checkbox"
                      checked={account.isActive}
                      onChange={(event) =>
                        updateAccount(
                          account.localId,
                          "isActive",
                          event.target.checked,
                        )
                      }
                      className="h-4 w-4 accent-cyan-400"
                    />
                    Ativa
                  </label>
                </div>

                <div className="mt-4">
                  <Field label="Observacoes">
                    <textarea
                      rows={3}
                      value={account.notes}
                      onChange={(event) =>
                        updateAccount(account.localId, "notes", event.target.value)
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </Field>
                </div>
              </article>
            ))
          ) : (
            <div className="rounded-3xl border border-dashed border-white/10 bg-black/10 p-10 text-center text-sm text-slate-400">
              Nenhuma conta cadastrada ainda. Clique em `Adicionar conta`.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-slate-300">{label}</label>
      {children}
    </div>
  );
}
