import { DeviceSettingsForm } from "@/components/device-settings-form";
import { getDevices } from "@/lib/devices";

export default async function DeviceSettingsPage() {
  const { devices, supabaseConfigured, usingFallback, error } =
    await getDevices();

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
        <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
          Configuracao inicial
        </p>
        <h2 className="mt-3 text-3xl font-semibold text-white">
          Painel de dispositivos
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">
          Esta pagina centraliza os IPs dinamicos dos celulares DiligenceGo,
          LicitMASA e LucraJa. Ao atualizar os enderecos aqui, o backend fica
          pronto para reutilizar os novos endpoints ADB nos fluxos de postagem e
          captura de metricas.
        </p>
      </section>

      <DeviceSettingsForm
        initialDevices={devices}
        supabaseConfigured={supabaseConfigured}
        usingFallback={usingFallback}
        initialError={error}
      />
    </div>
  );
}
