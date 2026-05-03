import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { APP_NAME } from "@/lib/constants";
import { isAuthenticated } from "@/lib/auth";

export default async function LoginPage() {
  if (await isAuthenticated()) {
    redirect("/");
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.22),_transparent_35%),linear-gradient(180deg,_#020617_0%,_#0f172a_100%)] px-4 py-10 text-white sm:px-6">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-[2rem] border border-white/10 bg-slate-950/60 p-6 backdrop-blur sm:p-8">
          <p className="text-xs uppercase tracking-[0.35em] text-cyan-300/80">
            Operacao local
          </p>
          <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
            {APP_NAME}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
            Dashboard para automacao de e-mails multi-conta, controle dos 3
            celulares via ADB e consolidacao de metricas em um unico painel.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Modulo 1</p>
              <p className="mt-2 text-lg font-semibold">IMAP multi-conta</p>
              <p className="mt-2 text-sm text-slate-400">
                13 caixas de entrada com foco em headers e limpeza em massa.
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Modulo 2</p>
              <p className="mt-2 text-lg font-semibold">ADB orchestrator</p>
              <p className="mt-2 text-sm text-slate-400">
                Disparo simultaneo de posts nos 3 dispositivos.
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Modulo 3</p>
              <p className="mt-2 text-lg font-semibold">Supabase</p>
              <p className="mt-2 text-sm text-slate-400">
                Persistencia de contas, IPs, captions e historico de metricas.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-[2rem] border border-white/10 bg-slate-950/80 p-6 backdrop-blur sm:p-8">
          <p className="text-sm font-medium text-cyan-200">Acesso administrativo</p>
          <h2 className="mt-3 text-2xl font-semibold">Entrar no painel</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Login simples validado com `ADMIN_USER` e `ADMIN_PASS`. Depois de
            entrar, a Home mostra o Email Engine, o centro de comando ADB e os
            atalhos de configuracao.
          </p>

          <div className="mt-8">
            <LoginForm />
          </div>
        </section>
      </div>
    </main>
  );
}
