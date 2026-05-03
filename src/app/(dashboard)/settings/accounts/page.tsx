import { AccountSettingsForm } from "@/components/account-settings-form";
import { getAccounts } from "@/lib/accounts";

export default async function AccountSettingsPage() {
  const { accounts, supabaseConfigured, usingFallback, error } =
    await getAccounts();

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
        <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
          Configuracao inicial
        </p>
        <h2 className="mt-3 text-3xl font-semibold text-white">
          Painel de contas IMAP
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">
          Cadastre suas caixas de entrada para o engine de e-mails consultar os
          ultimos headers e executar a limpeza nuclear com palavras-chave.
        </p>
      </section>

      <AccountSettingsForm
        initialAccounts={accounts}
        supabaseConfigured={supabaseConfigured}
        usingFallback={usingFallback}
        initialError={error}
      />
    </div>
  );
}
