import { ReactNode } from "react";

import { logoutAction } from "@/app/(dashboard)/actions";
import { APP_NAME } from "@/lib/constants";

import { SidebarNav } from "./sidebar-nav";

type DashboardShellProps = {
  children: ReactNode;
};

export function DashboardShell({ children }: DashboardShellProps) {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.16),_transparent_35%),linear-gradient(180deg,_#020617_0%,_#0f172a_100%)] text-white">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-4 py-4 sm:px-6 lg:flex-row lg:px-8">
        <aside className="w-full rounded-3xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:w-80">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
                Dashboard
              </p>
              <h1 className="mt-2 text-2xl font-semibold">{APP_NAME}</h1>
              <p className="mt-2 text-sm text-slate-400">
                Centro operacional para IMAP multi-conta e automacoes ADB.
              </p>
            </div>

            <form action={logoutAction}>
              <button
                type="submit"
                className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-white/30 hover:bg-white/5"
              >
                Sair
              </button>
            </form>
          </div>

          <div className="mt-6 rounded-2xl border border-cyan-400/20 bg-cyan-400/10 p-4">
            <p className="text-xs uppercase tracking-[0.25em] text-cyan-200/80">
              Status
            </p>
            <p className="mt-2 text-sm text-cyan-50">
              Primeira etapa pronta para gerenciar IPs dinamicos dos 3
              celulares.
            </p>
          </div>

          <div className="mt-6">
            <SidebarNav />
          </div>
        </aside>

        <main className="flex-1 rounded-3xl border border-white/10 bg-slate-950/50 p-4 backdrop-blur sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
