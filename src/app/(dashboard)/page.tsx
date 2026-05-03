import { AdbControlCard } from "@/components/adb-control-card";
import { EmailEngineCard } from "@/components/email-engine-card";
import { getAccounts } from "@/lib/accounts";
import { getDevices } from "@/lib/devices";
import { getMetricHistory } from "@/lib/metrics";

export default async function DashboardHomePage() {
  const { accounts } = await getAccounts();
  const { devices } = await getDevices();
  const { history, usingFallback } = await getMetricHistory();

  return (
    <div className="space-y-6">
      <EmailEngineCard initialAccounts={accounts} />

      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
        <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
          Home
        </p>
        <h2 className="mt-3 text-3xl font-semibold text-white">
          Centro de comando ADB
        </h2>
        <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-400">
          Esta Home consolida a conexao dos celulares, os disparos dos fluxos de
          postagem e a leitura de metricas via screen scraping. Os IPs usados
          aqui sao os mesmos configurados em `Settings &gt; Dispositivos`.
        </p>
      </section>

      <AdbControlCard
        initialDevices={devices}
        initialMetricHistory={history}
        initialHistoryUsingFallback={usingFallback}
      />
    </div>
  );
}
