import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';

interface SplashScreenProps {
  onFinish: () => void;
  duracaoSegundos?: number;
}

const VIDEO_MUSTANG_SPLASH = '/assets/aistudio/mustang_straight_smoke_5s_Preview_Zawa_c57e3d93.mp4';

export default function SplashScreen({ onFinish, duracaoSegundos = 5.0 }: SplashScreenProps) {
  const [segundosRestantes, setSegundosRestantes] = useState(duracaoSegundos);
  const [logoErro, setLogoErro] = useState(false);

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const finishedRef = useRef(false);
  const startTimeRef = useRef<number>(Date.now());
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const concluirSplash = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinishRef.current();
  };

  useEffect(() => {
    const totalMs = duracaoSegundos * 1000;

    if (videoRef.current) {
      videoRef.current.play().catch(() => {});
    }

    const atualizarContagem = () => {
      const decorridoMs = Date.now() - startTimeRef.current;
      const restanteSeg = Math.max(0, Number(((totalMs - decorridoMs) / 1000).toFixed(1)));
      setSegundosRestantes(restanteSeg);
      if (decorridoMs >= totalMs) {
        concluirSplash();
      }
    };

    const timerContagem = setInterval(atualizarContagem, 100);
    const tempoRestanteInicial = Math.max(0, totalMs - (Date.now() - startTimeRef.current));
    const timerFinal = setTimeout(concluirSplash, tempoRestanteInicial);

    return () => {
      clearInterval(timerContagem);
      clearTimeout(timerFinal);
    };
  }, [duracaoSegundos]);

  const statusMensagem =
    segundosRestantes > duracaoSegundos * 0.65
      ? 'Aquecendo os motores...'
      : segundosRestantes > duracaoSegundos * 0.28
      ? 'Carregando unidades e agenda...'
      : 'Pronto para acelerar!';

  return (
    <div
      id="splash-screen"
      onClick={concluirSplash}
      className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-between p-6 select-none font-sans text-white h-[100dvh] overflow-hidden cursor-pointer"
      title="Toque em qualquer lugar para entrar imediatamente"
    >
      {/* Botão de atalho discreto no topo */}
      <div className="w-full max-w-sm flex justify-end pt-1 relative z-10">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            concluirSplash();
          }}
          className="min-h-[40px] text-xs font-semibold text-zinc-300 hover:text-white px-4 py-2 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          title="Pular Splash Screen"
        >
          <span>Entrar Agora</span>
          <ArrowRight size={14} />
        </button>
      </div>

      {/* Conteúdo Central: Logotipo Oficial + Barra de 5s com Mustang GT500 */}
      <div className="text-center max-w-sm w-full space-y-6 my-auto relative z-10">
        {!logoErro ? (
          <img
            src="/logo.png"
            alt="HubWash - Gestão inteligente para Lava-Jato."
            onError={() => setLogoErro(true)}
            className="w-64 sm:w-72 md:w-80 mx-auto object-contain select-none drop-shadow-[0_12px_32px_rgba(0,0,0,0.9)]"
          />
        ) : (
          <div id="splash-fallback" className="py-4">
            <h1 className="text-4xl font-extrabold text-white tracking-wider">HUBWASH</h1>
            <p className="text-sm font-semibold text-amber-400 mt-1">
              Gestão de lava-jatos, pátio e fidelidade.
            </p>
          </div>
        )}

        {/* Barra de Carregamento de 5 Segundos com o Mustang + Fumaça */}
        <div className="space-y-2.5 pt-24 relative">
          {/* Vídeo do Mustang GT500 acelerando sobre a barra (Fundo Preto Mesclado) */}
          <div className="absolute top-0 left-0 right-0 h-24 pointer-events-none overflow-hidden">
            <div
              className="w-full h-full flex justify-end items-end animate-mustang-track"
              style={{ animationDuration: `${duracaoSegundos}s` }}
            >
              <div className="w-[10.5rem] h-24 shrink-0">
                <video
                  ref={videoRef}
                  src={VIDEO_MUSTANG_SPLASH}
                  autoPlay
                  muted
                  playsInline
                  preload="auto"
                  className="w-full h-full object-contain object-bottom mix-blend-screen"
                />
              </div>
            </div>
          </div>

          {/* Trilha da Barra */}
          <div className="w-full bg-zinc-900 h-2.5 rounded-full overflow-hidden border border-zinc-800 p-0.5 shadow-inner">
            <div
              className="bg-gradient-to-r from-red-600 via-amber-400 to-cyan-400 h-full w-full rounded-full animate-splash-bar shadow-[0_0_12px_rgba(245,158,11,0.45)]"
              style={{ animationDuration: `${duracaoSegundos}s` }}
            />
          </div>

          {/* Textos de Status */}
          <div className="flex justify-between items-center text-xs text-zinc-400 font-medium tracking-wide px-0.5">
            <span id="splash-status-text">{statusMensagem}</span>
            <span className="text-amber-400 font-bold font-mono tabular-nums">
              {segundosRestantes.toFixed(1)}s
            </span>
          </div>
        </div>
      </div>

      {/* Rodapé discreto */}
      <p className="text-[11px] text-zinc-500 tracking-wide pb-2 relative z-10">
        Toque na tela para pular
      </p>
    </div>
  );
}
