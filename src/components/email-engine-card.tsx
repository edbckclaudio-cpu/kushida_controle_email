"use client";

import { useMemo, useState } from "react";

import { AccountEditorRecord, EmailCleanupResult, EmailScanResult } from "@/lib/types";

type EmailEngineCardProps = {
  initialAccounts: AccountEditorRecord[];
};

type EmailRequestState = {
  loading: boolean;
  message?: string;
  error?: string;
};

export function EmailEngineCard({ initialAccounts }: EmailEngineCardProps) {
  const [keywords, setKeywords] = useState("promo, news");
  const [scanResults, setScanResults] = useState<EmailScanResult[]>([]);
  const [cleanupResults, setCleanupResults] = useState<EmailCleanupResult[]>([]);
  const [expandedScans, setExpandedScans] = useState<Record<string, boolean>>({});
  const [expandedCleanup, setExpandedCleanup] = useState<Record<string, boolean>>({});
  const [requestState, setRequestState] = useState<EmailRequestState>({
    loading: false,
  });

  const activeAccounts = useMemo(
    () => initialAccounts.filter((account) => account.isActive),
    [initialAccounts],
  );

  const fetchedEmails = useMemo(
    () => scanResults.reduce((total, result) => total + result.emails.length, 0),
    [scanResults],
  );

  const deletedEmails = useMemo(
    () => cleanupResults.reduce((total, result) => total + result.deletedCount, 0),
    [cleanupResults],
  );

  function toggleExpandedScan(accountEmail: string) {
    setExpandedScans((current) => ({
      ...current,
      [accountEmail]: !current[accountEmail],
    }));
  }

  function toggleExpandedCleanup(accountEmail: string) {
    setExpandedCleanup((current) => ({
      ...current,
      [accountEmail]: !current[accountEmail],
    }));
  }

  async function scanEmails() {
    setRequestState({
      loading: true,
      message: "Escaneando os ultimos headers de todas as contas...",
    });

    try {
      const response = await fetch("/api/emails/scan?limit=20", {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        results?: EmailScanResult[];
        error?: string;
      };

      if (!response.ok || !payload.results) {
        throw new Error(payload.error ?? "Falha ao escanear as contas.");
      }

      setScanResults(payload.results);
      setExpandedScans({});
      setRequestState({
        loading: false,
        message: "Headers atualizados com sucesso.",
      });
    } catch (error) {
      setRequestState({
        loading: false,
        error:
          error instanceof Error
            ? error.message
            : "Nao foi possivel escanear os e-mails.",
      });
    }
  }

  async function cleanupEmails() {
    setRequestState({
      loading: true,
      message: "Executando a limpeza nuclear em todas as contas ativas...",
    });

    try {
      const response = await fetch("/api/emails/cleanup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ keywords }),
      });
      const payload = (await response.json()) as {
        results?: EmailCleanupResult[];
        error?: string;
      };

      if (!response.ok || !payload.results) {
        throw new Error(payload.error ?? "Falha ao executar a limpeza nuclear.");
      }

      setCleanupResults(payload.results);
      setExpandedCleanup({});
      setRequestState({
        loading: false,
        message: "Limpeza nuclear concluida.",
      });

      await scanEmails();
    } catch (error) {
      setRequestState({
        loading: false,
        error:
          error instanceof Error
            ? error.message
            : "Nao foi possivel executar a limpeza nuclear.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
              Email Engine
            </p>
            <h2 className="mt-3 text-3xl font-semibold text-white">
              Scan e limpeza nuclear IMAP
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">
              Consulta os ultimos 20 e-mails de cada conta ativa usando apenas
              headers e permite apagar em massa mensagens com palavras-chave de
              promocao, news e spam.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={scanEmails}
              disabled={requestState.loading || activeAccounts.length === 0}
              className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
            >
              Escanear contas
            </button>
            <button
              type="button"
              onClick={cleanupEmails}
              disabled={requestState.loading || activeAccounts.length === 0}
              className="rounded-2xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-60"
            >
              Limpeza nuclear
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-4">
          <SummaryCard label="Contas ativas" value={String(activeAccounts.length)} />
          <SummaryCard
            label="Headers lidos"
            value={new Intl.NumberFormat("pt-BR").format(fetchedEmails)}
          />
          <SummaryCard
            label="E-mails apagados"
            value={new Intl.NumberFormat("pt-BR").format(deletedEmails)}
          />
          <div className="rounded-3xl border border-white/10 bg-slate-950/60 p-4">
            <p className="text-sm text-slate-400">Palavras-chave</p>
            <input
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              placeholder="promo, news, oferta"
              className="mt-3 w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
            />
          </div>
        </div>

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
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="rounded-[2rem] border border-white/10 bg-white/5 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xl font-semibold text-white">
              Ultimos 20 e-mails por conta
            </h3>
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">
              {scanResults.length} contas lidas
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {scanResults.length > 0 ? (
              scanResults.map((result) => (
                <CompactEmailSection
                  key={result.accountEmail}
                  title={result.accountLabel}
                  subtitle={result.accountEmail}
                  countLabel={`${result.totalFetched} headers`}
                  error={result.error}
                  expanded={Boolean(expandedScans[result.accountEmail])}
                  onToggle={() => toggleExpandedScan(result.accountEmail)}
                >
                  {result.emails.length > 0 ? (
                    <div className="space-y-2">
                      {result.emails.map((email) => (
                        <div
                          key={`${email.accountEmail}-${email.uid}`}
                          className="rounded-xl border border-white/5 bg-black/20 px-3 py-3"
                        >
                          <p className="text-sm font-medium text-white">
                            {email.subject}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">{email.from}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {email.date
                              ? new Date(email.date).toLocaleString("pt-BR")
                              : "Sem data"}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : !result.error ? (
                    <p className="text-sm text-slate-500">
                      Nenhum header retornado nesta conta.
                    </p>
                  ) : null}
                </CompactEmailSection>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-black/10 p-10 text-center text-sm text-slate-400">
                Rode `Escanear contas` para listar os headers recentes.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-[2rem] border border-white/10 bg-white/5 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xl font-semibold text-white">
              Resultado da limpeza nuclear
            </h3>
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">
              {deletedEmails} apagados
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {cleanupResults.length > 0 ? (
              cleanupResults.map((result) => (
                <CompactEmailSection
                  key={`${result.accountEmail}-cleanup`}
                  title={result.accountLabel}
                  subtitle={result.accountEmail}
                  countLabel={`${result.deletedCount} removidos`}
                  error={result.error}
                  expanded={Boolean(expandedCleanup[result.accountEmail])}
                  onToggle={() => toggleExpandedCleanup(result.accountEmail)}
                >
                  {result.matched.length > 0 ? (
                    <div className="space-y-2">
                      {result.matched.slice(0, 10).map((email) => (
                        <div
                          key={`${email.accountEmail}-${email.uid}-deleted`}
                          className="rounded-xl border border-white/5 bg-black/20 px-3 py-3"
                        >
                          <p className="text-sm font-medium text-white">
                            {email.subject}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">{email.from}</p>
                        </div>
                      ))}
                    </div>
                  ) : !result.error ? (
                    <p className="text-sm text-slate-500">
                      Nenhum e-mail bateu com as palavras-chave informadas.
                    </p>
                  ) : null}
                </CompactEmailSection>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-black/10 p-10 text-center text-sm text-slate-400">
                O resultado da limpeza aparecera aqui apos a execucao.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function SummaryCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-slate-950/60 p-4">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-white">{value}</p>
    </div>
  );
}

function CompactEmailSection({
  title,
  subtitle,
  countLabel,
  error,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  subtitle: string;
  countLabel: string;
  error?: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="truncate font-semibold text-white">{title}</p>
          <p className="truncate text-sm text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">
            {countLabel}
          </span>
          {error ? (
            <span className="rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1 text-xs text-rose-200">
              erro
            </span>
          ) : null}
          <button
            type="button"
            onClick={onToggle}
            className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
          >
            {expanded ? "Ocultar detalhes" : "Ver detalhes"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
          {error}
        </p>
      ) : null}

      {expanded ? <div className="mt-3">{children}</div> : null}
    </article>
  );
}
