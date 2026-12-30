import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { Reconhecedor } from "./reconhecedor";

type Enviar = (texto: string, signal: AbortSignal, audio: (pcm?: string) => void) => Promise<boolean | undefined>;

export function useVozChat(visivel: boolean, resumo: RefObject<HTMLAudioElement | null>, enviar: Enviar, erro: (msg: string) => void) {
  const [fase, definir] = useState("");
  const contexto = useRef<AudioContext | null>(null);
  const ativo = !!fase;
  const perguntar = useEffectEvent(enviar);
  if (!visivel && ativo) definir("");

  useEffect(() => {
    if (!ativo || !visivel) return;
    const Motor = Reconhecedor();
    if (!Motor) return;
    const controle = new AbortController();
    const { signal } = controle;
    if (!contexto.current) return;
    const player = contexto.current;
    const anterior = resumo.current;
    anterior?.pause();
    let rec: Reconhecedor | undefined;
    let timer: ReturnType<typeof setTimeout>;

    function parar(mensagem = "") {
      if (signal.aborted) return;
      controle.abort();
      definir("");
      if (mensagem) erro(mensagem);
    }

    async function responder(texto: string) {
      definir("Pensando…");
      let proximo = 0;
      let fim: Promise<void> | undefined;
      const ok = await perguntar(texto, signal, (pcm) => {
        if (signal.aborted) return;
        if (!pcm) return definir("Gerando áudio…");
        if (player.state !== "running") throw new Error("Permita a reprodução de áudio no navegador.");
        const bytes = Uint8Array.from(atob(pcm), (c) => c.charCodeAt(0));
        const amostras = new Int16Array(bytes.buffer);
        const buffer = player.createBuffer(1, amostras.length, 24000);
        const canal = buffer.getChannelData(0);
        for (let i = 0; i < amostras.length; i++) canal[i] = amostras[i] / 32768;
        const fonte = player.createBufferSource();
        fonte.buffer = buffer;
        fonte.connect(player.destination);
        // Agenda os blocos no relógio de áudio, sem sobreposição.
        if (!fim) definir("Falando…");
        fim = new Promise<void>((resolve) => { fonte.onended = () => resolve(); });
        proximo = Math.max(proximo, player.currentTime + 0.025);
        fonte.start(proximo);
        proximo += buffer.duration;
      });
      if (signal.aborted) return;
      if (!ok) return parar();
      if (!fim) return parar("O Mouseilton não recebeu áudio.");
      await fim;
      if (!signal.aborted) timer = setTimeout(ouvir, 160);
    }

    function ouvir() {
      if (signal.aborted || !Motor) return;
      definir("Ouvindo…");
      const r = new Motor();
      rec = r;
      r.lang = "pt-BR";
      r.continuous = false;
      r.interimResults = false;
      let texto = "";
      r.onresult = (e) => {
        texto = Array.from(e.results, (item) => item[0].transcript).join(" ").trim();
      };
      r.onerror = ({ error }) => {
        if (error === "no-speech") return;
        parar(error === "not-allowed" || error === "service-not-allowed"
          ? "Permita o acesso ao microfone para conversar por voz."
          : "Falha no reconhecimento de voz. Verifique o microfone e a conexão.");
      };
      r.onend = () => {
        rec = undefined;
        if (signal.aborted) return;
        if (texto.length > 2000) return parar("Pergunta muito longa. Tente uma frase mais curta.");
        if (texto) void responder(texto);
        else timer = setTimeout(ouvir, 500);
      };
      try { r.start(); } catch { parar("Não foi possível iniciar o microfone."); }
    }

    const ocultar = () => { if (document.hidden) parar(); };
    const interromper = () => parar();
    document.addEventListener("visibilitychange", ocultar);
    anterior?.addEventListener("play", interromper);
    timer = setTimeout(ouvir, 0);
    return () => {
      controle.abort();
      clearTimeout(timer);
      rec?.abort();
      void player.close();
      contexto.current = null;
      anterior?.removeEventListener("play", interromper);
      document.removeEventListener("visibilitychange", ocultar);
    };
  }, [ativo, visivel, resumo, erro]);

  function alternar() {
    erro("");
    if (!Reconhecedor()) return erro("Este navegador não oferece reconhecimento de voz. Tente no Chrome.");
    if (!ativo) {
      contexto.current = new AudioContext();
      void contexto.current.resume().catch(() => definir(""));
    }
    definir(ativo ? "" : "Iniciando…");
  }
  return { ativo, fase, alternar };
}
