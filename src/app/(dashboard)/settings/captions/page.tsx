import { CaptionSettingsForm } from "@/components/caption-settings-form";
import { getCaptionEditors } from "@/lib/captions";

export default async function CaptionSettingsPage() {
  const { captions, supabaseConfigured, usingFallback, error } =
    await getCaptionEditors();

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-white/10 bg-white/5 p-5 sm:p-6">
        <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
          Configuracao inicial
        </p>
        <h2 className="mt-3 text-3xl font-semibold text-white">
          Painel de captions
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">
          Ajuste aqui as legendas padrao usadas pelos fluxos ADB. Assim, voce
          consegue testar mensagens diferentes sem editar codigo nem reiniciar a
          automacao.
        </p>
      </section>

      <CaptionSettingsForm
        initialCaptions={captions}
        supabaseConfigured={supabaseConfigured}
        usingFallback={usingFallback}
        initialError={error}
      />
    </div>
  );
}
