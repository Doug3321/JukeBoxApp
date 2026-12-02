import { useEffect, useRef } from "react";

let ytApiPromise = null;

function loadYouTubeIframeAPI() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === "function") prevCallback();
      resolve(window.YT);
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

/**
 * YouTubeAudioPlayer: reproduz o áudio oficial do YouTube Music via YouTube IFrame API.
 * - Único ponto de controle de carga/reprodução (evita corrida entre effects).
 * - Pré-carrega (`cueVideoById`) durante a Tela 3 e inicia imediatamente na Tela 1.
 * - Reaplica `unMute()` + `setVolume(100)` ao iniciar reprodução e em qualquer clique do usuário,
 *   evitando que o player fique mudo ao entrar no modo ADM ou trocar de faixa.
 */
export default function YouTubeAudioPlayer({
  videoId,
  startSeconds = 0,
  ativo = true,
  somLiberado = true,
  onProgress,
  onEnded,
}) {
  const containerRef = useRef(null);
  const playerRef = useRef(null);
  const readyRef = useRef(false);
  const loadedVideoIdRef = useRef(null);
  const currentVideoIdRef = useRef(videoId);
  const startSecondsRef = useRef(Math.max(0, Math.floor(startSeconds || 0)));
  const ativoRef = useRef(ativo);
  const somLiberadoRef = useRef(somLiberado);
  const endedVideoIdRef = useRef(null);
  const callbacksRef = useRef({ onProgress, onEnded });

  callbacksRef.current = { onProgress, onEnded };
  currentVideoIdRef.current = videoId;
  startSecondsRef.current = Math.max(0, Math.floor(startSeconds || 0));
  ativoRef.current = ativo;
  somLiberadoRef.current = somLiberado;

  const aplicarAudio = (player) => {
    if (!player) return;
    try {
      if (somLiberadoRef.current) {
        player.unMute?.();
        player.setVolume?.(100);
      } else {
        player.mute?.();
      }
    } catch {
      // noop
    }
  };

  // Sincroniza estado do player quando já está pronto
  const sincronizarPlayer = (player) => {
    if (!player || !readyRef.current) return;

    const vid = currentVideoIdRef.current;
    const inicio = startSecondsRef.current || 0;
    aplicarAudio(player);

    if (ativoRef.current && vid) {
      if (loadedVideoIdRef.current !== vid) {
        loadedVideoIdRef.current = vid;
        endedVideoIdRef.current = null;
        player.loadVideoById?.({ videoId: vid, startSeconds: inicio });
      } else {
        player.playVideo?.();
      }
      // Garante áudio desmutado após o comando de play/load
      aplicarAudio(player);
    } else if (!ativoRef.current) {
      if (vid && loadedVideoIdRef.current !== vid) {
        loadedVideoIdRef.current = vid;
        endedVideoIdRef.current = null;
        player.cueVideoById?.({ videoId: vid, startSeconds: 0 });
      } else {
        player.pauseVideo?.();
      }
    }
  };

  // 1) Cria o YT.Player uma única vez assim que existir um videoId
  useEffect(() => {
    if (!videoId || !containerRef.current || playerRef.current) return undefined;

    let cancelado = false;

    loadYouTubeIframeAPI().then((YT) => {
      if (cancelado || !YT || !containerRef.current || playerRef.current) return;

      const vidInicial = currentVideoIdRef.current || videoId;
      const inicioInicial = startSecondsRef.current || 0;
      loadedVideoIdRef.current = vidInicial;

      playerRef.current = new YT.Player(containerRef.current, {
        height: "1",
        width: "1",
        videoId: vidInicial,
        playerVars: {
          autoplay: ativoRef.current ? 1 : 0,
          start: inicioInicial,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
        },
        events: {
          onReady: (event) => {
            readyRef.current = true;
            const target = event.target;
            const latestId = currentVideoIdRef.current;
            const inicioAtual = startSecondsRef.current || 0;
            aplicarAudio(target);

            if (latestId && loadedVideoIdRef.current !== latestId) {
              loadedVideoIdRef.current = latestId;
              if (ativoRef.current) {
                target.loadVideoById({ videoId: latestId, startSeconds: inicioAtual });
              } else {
                target.cueVideoById({ videoId: latestId, startSeconds: 0 });
              }
            } else if (ativoRef.current && latestId) {
              if (inicioAtual > 1 && typeof target.seekTo === "function") {
                target.seekTo(inicioAtual, true);
              }
              target.playVideo();
            } else {
              target.pauseVideo();
            }
            aplicarAudio(target);
          },
          onStateChange: (event) => {
            const target = event.target;
            if (
              event.data === YT.PlayerState.PLAYING ||
              event.data === YT.PlayerState.BUFFERING
            ) {
              // Reaplica volume/unMute assim que o vídeo entra em reprodução
              aplicarAudio(target);
            }

            if (event.data === YT.PlayerState.ENDED) {
              const vid = currentVideoIdRef.current;
              const elapsed =
                typeof target.getCurrentTime === "function"
                  ? target.getCurrentTime()
                  : 0;
              if (vid && endedVideoIdRef.current !== vid && elapsed > 1) {
                endedVideoIdRef.current = vid;
                callbacksRef.current.onEnded?.();
              }
            }
          },
        },
      });
    });

    return () => {
      cancelado = true;
    };
  }, [videoId]);

  // 2) Único ponto de controle para troca de faixa, play/pause e som/mudo
  useEffect(() => {
    if (!playerRef.current || !readyRef.current) return;
    sincronizarPlayer(playerRef.current);
  }, [ativo, somLiberado, videoId]);

  // 3) Desbloqueia áudio automaticamente em qualquer gesto do usuário (política de autoplay do navegador)
  useEffect(() => {
    const desbloquearPorGesto = () => {
      const player = playerRef.current;
      if (!player || !readyRef.current || !ativoRef.current || !somLiberadoRef.current) {
        return;
      }
      aplicarAudio(player);
      const state = typeof player.getPlayerState === "function" ? player.getPlayerState() : -1;
      // Se o navegador bloqueou autoplay antes do primeiro clique (UNSTARTED=-1, CUED=5, PAUSED=2)
      if (state === -1 || state === 5 || state === 2) {
        player.playVideo?.();
      }
    };

    window.addEventListener("pointerdown", desbloquearPorGesto, { passive: true });
    window.addEventListener("keydown", desbloquearPorGesto, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", desbloquearPorGesto);
      window.removeEventListener("keydown", desbloquearPorGesto);
    };
  }, []);

  // 4) Atualiza barra de progresso com o tempo real do YouTube
  useEffect(() => {
    if (!ativo || !videoId) return undefined;

    const interval = setInterval(() => {
      const player = playerRef.current;
      if (!player || !readyRef.current || typeof player.getCurrentTime !== "function") return;
      const atual = Math.floor(player.getCurrentTime() || 0);
      const duracao = Math.floor(player.getDuration() || 0);
      if (duracao > 0) {
        callbacksRef.current.onProgress?.(atual, duracao);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [ativo, videoId]);

  // 5) Limpa ao desmontar o app
  useEffect(
    () => () => {
      if (playerRef.current && typeof playerRef.current.destroy === "function") {
        playerRef.current.destroy();
        playerRef.current = null;
        readyRef.current = false;
        loadedVideoIdRef.current = null;
      }
    },
    []
  );

  return (
    <div
      style={{
        position: "fixed",
        width: 1,
        height: 1,
        opacity: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
      aria-hidden="true"
    >
      <div ref={containerRef} />
    </div>
  );
}
