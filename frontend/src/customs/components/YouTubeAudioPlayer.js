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
 * YouTubeAudioPlayer: reproduz o áudio oficial do YouTube Music via YouTube IFrame API
 * usando o `videoId` fornecido pelo Back-End, sincronizando tempo atual e fim da faixa.
 */
export default function YouTubeAudioPlayer({
  videoId,
  ativo = true,
  somLiberado = false,
  onProgress,
  onEnded,
}) {
  const containerRef = useRef(null);
  const playerRef = useRef(null);
  const readyRef = useRef(false);
  const currentVideoIdRef = useRef(videoId);
  const endedVideoIdRef = useRef(null);
  const callbacksRef = useRef({ onProgress, onEnded });

  callbacksRef.current = { onProgress, onEnded };
  currentVideoIdRef.current = videoId;

  // Cria o player uma única vez quando houver videoId
  useEffect(() => {
    if (!videoId || !containerRef.current) return undefined;

    let cancelado = false;

    loadYouTubeIframeAPI().then((YT) => {
      if (cancelado || !YT || !containerRef.current) return;

      if (playerRef.current && readyRef.current) {
        if (ativo) {
          playerRef.current.loadVideoById(videoId);
        }
        return;
      }

      playerRef.current = new YT.Player(containerRef.current, {
        height: "1",
        width: "1",
        videoId,
        playerVars: {
          autoplay: ativo ? 1 : 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
        },
        events: {
          onReady: (event) => {
            readyRef.current = true;
            if (!somLiberado) {
              event.target.mute();
            } else {
              event.target.unMute();
            }
            if (ativo) {
              event.target.playVideo();
            }
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) {
              const vid = currentVideoIdRef.current;
              const elapsed = typeof event.target.getCurrentTime === "function"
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

  // Controla play/pause conforme a tela ativa e desbloqueio de áudio
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !readyRef.current) return;

    if (somLiberado) {
      player.unMute?.();
      player.setVolume?.(100);
    } else {
      player.mute?.();
    }

    if (ativo && videoId) {
      player.playVideo?.();
    } else {
      player.pauseVideo?.();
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
