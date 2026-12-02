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
 * - Pré-carrega (`cueVideoById`) a música vencedora durante a Tela 3 (ativo = false).
 * - Garante que ao voltar para a Tela 1 (ativo = true) a nova faixa sempre substitua
 *   a anterior e comece do segundo 0.
 */
export default function YouTubeAudioPlayer({
  videoId,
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
  const ativoRef = useRef(ativo);
  const somLiberadoRef = useRef(somLiberado);
  const endedVideoIdRef = useRef(null);
  const callbacksRef = useRef({ onProgress, onEnded });

  callbacksRef.current = { onProgress, onEnded };
  currentVideoIdRef.current = videoId;
  ativoRef.current = ativo;
  somLiberadoRef.current = somLiberado;

  const aplicarAudio = (player) => {
    if (!player) return;
    if (somLiberadoRef.current) {
      player.unMute?.();
      player.setVolume?.(100);
    } else {
      player.mute?.();
    }
  };

  // Inicializa o player na primeira vez ou troca/pré-carrega quando o videoId mudar
  useEffect(() => {
    if (!videoId || !containerRef.current) return undefined;

    endedVideoIdRef.current = null;
    let cancelado = false;

    loadYouTubeIframeAPI().then((YT) => {
      if (cancelado || !YT || !containerRef.current) return;

      // Player já pronto: carrega imediatamente (Tela 1) ou pré-carrega em silêncio (Tela 3)
      if (playerRef.current && readyRef.current) {
        if (loadedVideoIdRef.current !== videoId) {
          loadedVideoIdRef.current = videoId;
          aplicarAudio(playerRef.current);
          if (ativoRef.current) {
            playerRef.current.loadVideoById({ videoId, startSeconds: 0 });
          } else {
            // Pré-carrega o buffer durante os 5 segundos da Tela 3 sem tocar ainda
            playerRef.current.cueVideoById({ videoId, startSeconds: 0 });
          }
        }
        return;
      }

      // Evita recriar instância enquanto a primeira ainda está ficando pronta
      if (playerRef.current) return;

      loadedVideoIdRef.current = videoId;
      playerRef.current = new YT.Player(containerRef.current, {
        height: "1",
        width: "1",
        videoId,
        playerVars: {
          autoplay: ativoRef.current ? 1 : 0,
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
            aplicarAudio(target);

            if (latestId && loadedVideoIdRef.current !== latestId) {
              loadedVideoIdRef.current = latestId;
              if (ativoRef.current) {
                target.loadVideoById({ videoId: latestId, startSeconds: 0 });
              } else {
                target.cueVideoById({ videoId: latestId, startSeconds: 0 });
              }
            } else if (ativoRef.current && latestId) {
              target.playVideo();
            } else {
              target.pauseVideo();
            }
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) {
              const vid = currentVideoIdRef.current;
              const elapsed =
                typeof event.target.getCurrentTime === "function"
                  ? event.target.getCurrentTime()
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

  // Controla troca de faixa pendente, play/pause ao mudar de tela e volume
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !readyRef.current) return;

    aplicarAudio(player);

    if (ativo && videoId) {
      if (loadedVideoIdRef.current !== videoId) {
        loadedVideoIdRef.current = videoId;
        player.loadVideoById?.({ videoId, startSeconds: 0 });
      } else {
        player.playVideo?.();
      }
    } else if (!ativo) {
      if (videoId && loadedVideoIdRef.current !== videoId) {
        loadedVideoIdRef.current = videoId;
        player.cueVideoById?.({ videoId, startSeconds: 0 });
      } else {
        player.pauseVideo?.();
      }
    }
  }, [ativo, somLiberado, videoId]);

  // Atualiza barra de progresso com o tempo real do YouTube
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

  // Limpa ao desmontar o app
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
