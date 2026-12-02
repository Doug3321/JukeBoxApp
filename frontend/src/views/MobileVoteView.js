import { useCallback, useEffect, useRef, useState } from "react";
import QrCodeBox from "../customs/components/QrCodeBox";
import { getMobileVoteUrl } from "../customs/utils/deviceDetection";
import { jukeboxService } from "../services/jukeboxService";

const KAHOOT_TRACK_COLORS = ["#0ea5e9", "#22c55e", "#f59e0b", "#a855f7"];

/**
 * Aviso exibido quando um computador/desktop tenta abrir /votar diretamente.
 * Reconhece que não é um celular e exibe o QR Code para acesso móvel.
 */
export function DesktopMobileOnlyNotice({ onVoltarTv, onSimularMobile }) {
  const voteUrl = getMobileVoteUrl();

  return (
    <div className="jk-screen jk-screen-center jk-mobile-guard" data-cy="desktop-mobile-guard">
      <div className="jk-mobile-guard-card">
        <div className="jk-brand" style={{ justifyContent: "center" }}>
          <span className="jk-brand-icon jk-brand-icon-sm" aria-hidden="true">
            📱
          </span>
          <span className="jk-brand-title jk-brand-title-sm">
            JUKE<span>BOX</span> · MOBILE
          </span>
        </div>

        <h1>Tela exclusiva para celulares</h1>
        <p className="muted">
          Detectamos que você está em um computador. Escaneie o QR Code abaixo com a câmera do
          seu celular para votar ao vivo!
        </p>

        <div className="jk-mobile-guard-qr">
          <QrCodeBox url={voteUrl} size={184} label="" />
          <code className="jk-mobile-guard-url">{voteUrl}</code>
        </div>

        <div className="jk-mobile-guard-actions">
          {onVoltarTv && (
            <button type="button" className="jk-btn-primary" onClick={onVoltarTv}>
              ← Voltar para a JukeBox (TV)
            </button>
          )}
          {onSimularMobile && (
            <button
              type="button"
              className="jk-btn-ghost"
              onClick={onSimularMobile}
              data-cy="open-mobile-simulator"
            >
              Simular visualização de celular
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Card retangular da 5ª Tela (Mobile):
 * - Esquerda: badge numérico colorido.
 * - Centro:
 *   - Tela 1 (músicas): Header = Álbum | Título = Música | Sub = Autor
 *   - Tela 2 (gêneros): Título do card = Gênero | Centro = Música | Sub = Artista
 * - Direita (quando votado): botão "✕" para retirar/desistir do voto na hora.
 */
function MobileOptionCard({
  numero,
  cor,
  topLabel,
  mainTitle,
  subLabel,
  variante = "track",
  isSelected,
  isDimmed,
  disabled,
  enviando,
  onVotar,
  onDesistir,
  dataCy,
}) {
  return (
    <div
      className={`jk-mobile-card-wrap ${isSelected ? "is-selected" : ""} ${
        isDimmed ? "is-dimmed" : ""
      }`}
      style={{ "--pad-color": cor }}
    >
      <button
        type="button"
        className={`jk-mobile-card jk-mobile-card-${variante}`}
        disabled={disabled}
        onClick={onVotar}
        data-cy={dataCy}
      >
        <span className="jk-mobile-card-num">{numero}</span>

        <div className="jk-mobile-card-content">
          {topLabel && (
            <span
              className={
                variante === "genre"
                  ? "jk-mobile-card-genre-title"
                  : "jk-mobile-card-album-header"
              }
              title={topLabel}
            >
              {topLabel}
            </span>
          )}
          <strong className="jk-mobile-card-main" title={mainTitle}>
            {mainTitle}
          </strong>
          {subLabel && (
            <span className="jk-mobile-card-sub" title={subLabel}>
              {subLabel}
            </span>
          )}
        </div>
      </button>

      {isSelected && (
        <button
          type="button"
          className="jk-mobile-card-cancel-x"
          disabled={enviando}
          onClick={(e) => {
            e.stopPropagation();
            if (onDesistir) onDesistir();
          }}
          title="Desistir do voto"
          aria-label="Desistir do voto"
          data-cy="mobile-cancel-vote"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 14 14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}

/**
 * TELA 5 — Controle Remoto de Votação Exclusivo para Celulares.
 * - Zero rolagem (`100dvh`, `overflow: hidden`) adaptável a qualquer tamanho de tela.
 * - Cards horizontais retangulares, limpos e legíveis (sem rodapé).
 * - Botão "✕" direto na opção escolhida para desistir do voto.
 * - Não exibe a música que está tocando agora.
 */
export default function MobileVoteView({ modoSimulado = false, onSairSimulacao }) {
  const [estado, setEstado] = useState(null);
  const [wsConectado, setWsConectado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [meuVotoPlayer, setMeuVotoPlayer] = useState(null);
  const [meuVotoGenero, setMeuVotoGenero] = useState(null);

  const rodadaPlayerRef = useRef(null);
  const rodadaGeneroRef = useRef(null);

  const sincronizarSnapshot = useCallback((snap, origemBroadcast = false) => {
    if (!snap) return;

    if (
      rodadaPlayerRef.current !== null &&
      snap.rodadaPlayerId !== rodadaPlayerRef.current
    ) {
      setMeuVotoPlayer(null);
    }
    if (
      rodadaGeneroRef.current !== null &&
      snap.rodadaGeneroId !== rodadaGeneroRef.current
    ) {
      setMeuVotoGenero(null);
    }

    rodadaPlayerRef.current = snap.rodadaPlayerId;
    rodadaGeneroRef.current = snap.rodadaGeneroId;

    if (!origemBroadcast) {
      setMeuVotoPlayer(snap.meuVotoPlayer || null);
      setMeuVotoGenero(snap.meuVotoGenero || null);
    }

    setEstado(snap);
  }, []);

  // Carga inicial autenticada (cria/renova JWT guest único deste celular)
  useEffect(() => {
    let ativo = true;
    jukeboxService.getState(true).then((snap) => {
      if (ativo) sincronizarSnapshot(snap, false);
    });
    return () => {
      ativo = false;
    };
  }, [sincronizarSnapshot]);

  // Inscrição em tempo real via WebSocket Observer (?client=mobile)
  useEffect(() => {
    const disconnect = jukeboxService.connectRealtime(
      "mobile",
      (snap) => {
        sincronizarSnapshot(snap, true);
      },
      (conectado) => {
        setWsConectado(conectado);
      }
    );
    return disconnect;
  }, [sincronizarSnapshot]);

  // Fallback leve de polling somente se o WebSocket cair
  useEffect(() => {
    if (wsConectado) return undefined;
    const interval = setInterval(() => {
      jukeboxService.getState(true).then((snap) => {
        sincronizarSnapshot(snap, false);
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [wsConectado, sincronizarSnapshot]);

  const telaAtiva = estado?.telaAtiva || "player";
  const opcoesMusicas = (estado?.opcoesMusicas || []).slice(0, 4);
  const generosExibidos = (estado?.generosExibidos || []).slice(0, 7);

  const proximaTravadaSemMeuVoto =
    telaAtiva === "player" && Boolean(estado?.proximaMusicaDefinida) && !meuVotoPlayer;

  const executarAcao = async (fn) => {
    if (enviando) return;
    setEnviando(true);
    try {
      const snap = await fn();
      sincronizarSnapshot(snap, false);
    } finally {
      setEnviando(false);
    }
  };

  const handleVotarMusica = (item) => {
    if (meuVotoPlayer || proximaTravadaSemMeuVoto) return;
    executarAcao(() => jukeboxService.voteTrack(item.id));
  };

  const handleVotarMaisMusicas = () => {
    if (meuVotoPlayer || proximaTravadaSemMeuVoto) return;
    executarAcao(() => jukeboxService.voteMoreGenreTracks());
  };

  const handleVotarMudarGenero = () => {
    if (meuVotoPlayer || proximaTravadaSemMeuVoto) return;
    executarAcao(() => jukeboxService.voteChangeGenre());
  };

  const handleVotarGenero = (item) => {
    if (meuVotoGenero) return;
    executarAcao(() => jukeboxService.voteGenre(item.genero));
  };

  const handleVotarMaisGeneros = () => {
    if (meuVotoGenero) return;
    executarAcao(() => jukeboxService.voteMoreGenres());
  };

  const handleDesistirVoto = () => {
    if (telaAtiva === "genres") {
      if (!meuVotoGenero) return;
      executarAcao(() => jukeboxService.cancelGenreVote());
    } else {
      if (!meuVotoPlayer) return;
      executarAcao(() => jukeboxService.cancelPlayerVote());
    }
  };

  const onlineCount =
    estado?.celularesConectados > 0
      ? estado.celularesConectados
      : estado?.usuariosConectados || 1;

  const badgeFase =
    telaAtiva === "genres"
      ? "MUDAR GÊNERO"
      : telaAtiva === "result"
      ? "RESULTADO"
      : estado?.generoAtual || "ROCK";

  const conteudo = (
    <div
      className={`jk-mobile-shell ${modoSimulado ? "is-simulated" : ""}`}
      data-cy="screen-mobile-vote"
    >
      {/* Cabeçalho ultrafino — nunca exibe a música tocando agora */}
      <header className="jk-mobile-header">
        <div className="jk-mobile-brand">
          <span className="jk-mobile-logo" aria-hidden="true">
            🎵
          </span>
          <span className="jk-mobile-title">
            JUKE<span>BOX</span>
          </span>
        </div>

        <div className="jk-mobile-status">
          <span className="jk-mobile-phase-pill" data-cy="mobile-phase-pill">
            {badgeFase}
          </span>
          <span
            className={`jk-mobile-live-dot ${wsConectado ? "is-live" : "is-poll"}`}
            title={wsConectado ? "Sincronizado em tempo real" : "Sincronizando..."}
          >
            👥 {onlineCount}
          </span>
        </div>
      </header>

      {/* Área principal ocupando 100% da tela livre, sem rodapé e sem scroll */}
      <main className="jk-mobile-main">
        {!estado ? (
          <div className="jk-mobile-center-card">
            <span className="jk-mobile-big-emoji" aria-hidden="true">
              🎧
            </span>
            <h2>Conectando à JukeBox...</h2>
            <p className="muted">Carregando opções da rodada atual</p>
          </div>
        ) : telaAtiva === "result" ? (
          <div className="jk-mobile-center-card" data-cy="mobile-waiting-result">
            <span className="jk-mobile-big-emoji" aria-hidden="true">
              🎉
            </span>
            <h2>Gênero escolhido!</h2>
            {estado.resultadoVotacao?.generoEscolhido && (
              <span
                className="jk-mobile-winner-pill"
                style={{
                  borderColor: estado.resultadoVotacao.corGenero || "#00e676",
                  color: estado.resultadoVotacao.corGenero || "#00e676",
                }}
              >
                {estado.resultadoVotacao.generoEscolhido}
              </span>
            )}
            <p className="muted">
              Aguarde alguns segundos — a próxima votação abrirá automaticamente!
            </p>
          </div>
        ) : telaAtiva === "genres" ? (
          /* GÊNEROS NO CELULAR: Título do card = Gênero | Centro = Música | Sub = Artista */
          <div className="jk-mobile-grid jk-mobile-grid-genres" data-cy="mobile-genre-grid">
            {generosExibidos.map((item) => {
              const isMeuVoto =
                meuVotoGenero?.tipo === "genre" && meuVotoGenero?.valor === item.genero;

              return (
                <MobileOptionCard
                  key={`${item.numero}-${item.genero}`}
                  numero={item.numero}
                  cor={item.cor || "#00b0ff"}
                  topLabel={item.genero}
                  mainTitle={item.musica}
                  subLabel={item.artista}
                  variante="genre"
                  isSelected={isMeuVoto}
                  isDimmed={Boolean(meuVotoGenero) && !isMeuVoto}
                  disabled={Boolean(meuVotoGenero) || enviando}
                  enviando={enviando}
                  onVotar={() => handleVotarGenero(item)}
                  onDesistir={handleDesistirVoto}
                  dataCy={`mobile-genre-btn-${item.numero}`}
                />
              );
            })}

            <MobileOptionCard
              numero={8}
              cor="#06b6d4"
              topLabel="OPÇÃO EXTRA"
              mainTitle="Mais Gêneros"
              subLabel="Atualizar a lista de gêneros"
              variante="genre"
              isSelected={meuVotoGenero?.tipo === "more_genres"}
              isDimmed={Boolean(meuVotoGenero) && meuVotoGenero.tipo !== "more_genres"}
              disabled={Boolean(meuVotoGenero) || enviando}
              enviando={enviando}
              onVotar={handleVotarMaisGeneros}
              onDesistir={handleDesistirVoto}
              dataCy="mobile-genre-btn-8"
            />
          </div>
        ) : (
          /* ESCOLHER MÚSICA NO CELULAR: Header = Álbum | Título = Música | Sub = Autor */
          <div className="jk-mobile-grid jk-mobile-grid-player" data-cy="mobile-player-grid">
            {opcoesMusicas.map((item, idx) => {
              const numero = idx + 1;
              const isMeuVoto =
                meuVotoPlayer?.tipo === "track" && meuVotoPlayer?.valor === item.id;

              return (
                <MobileOptionCard
                  key={item.id}
                  numero={numero}
                  cor={KAHOOT_TRACK_COLORS[idx % 4]}
                  topLabel={item.album}
                  mainTitle={item.titulo}
                  subLabel={item.artista}
                  variante="track"
                  isSelected={isMeuVoto}
                  isDimmed={
                    (Boolean(meuVotoPlayer) && !isMeuVoto) || proximaTravadaSemMeuVoto
                  }
                  disabled={
                    Boolean(meuVotoPlayer) || proximaTravadaSemMeuVoto || enviando
                  }
                  enviando={enviando}
                  onVotar={() => handleVotarMusica(item)}
                  onDesistir={handleDesistirVoto}
                  dataCy={`mobile-track-btn-${numero}`}
                />
              );
            })}

            <MobileOptionCard
              numero={5}
              cor="#06b6d4"
              topLabel="OPÇÃO DO GÊNERO"
              mainTitle="Mais Músicas"
              subLabel="Novas opções deste gênero"
              variante="action"
              isSelected={meuVotoPlayer?.tipo === "more_tracks"}
              isDimmed={
                (Boolean(meuVotoPlayer) && meuVotoPlayer.tipo !== "more_tracks") ||
                proximaTravadaSemMeuVoto
              }
              disabled={Boolean(meuVotoPlayer) || proximaTravadaSemMeuVoto || enviando}
              enviando={enviando}
              onVotar={handleVotarMaisMusicas}
              onDesistir={handleDesistirVoto}
              dataCy="mobile-track-btn-5"
            />

            <MobileOptionCard
              numero={6}
              cor="#ec4899"
              topLabel="ESTILO MUSICAL"
              mainTitle="Mudar Gênero"
              subLabel="Trocar o gênero principal"
              variante="action"
              isSelected={meuVotoPlayer?.tipo === "change_genre"}
              isDimmed={
                (Boolean(meuVotoPlayer) && meuVotoPlayer.tipo !== "change_genre") ||
                proximaTravadaSemMeuVoto
              }
              disabled={Boolean(meuVotoPlayer) || proximaTravadaSemMeuVoto || enviando}
              enviando={enviando}
              onVotar={handleVotarMudarGenero}
              onDesistir={handleDesistirVoto}
              dataCy="mobile-track-btn-6"
            />
          </div>
        )}
      </main>
    </div>
  );

  if (modoSimulado) {
    return (
      <div className="jk-phone-simulator-stage">
        <div className="jk-phone-simulator-topbar">
          <span>📱 Pré-visualização da 5ª Tela (Exclusiva para Celulares)</span>
          {onSairSimulacao && (
            <button type="button" className="jk-btn-ghost" onClick={onSairSimulacao}>
              ← Voltar para a TV
            </button>
          )}
        </div>
        <div className="jk-phone-frame">{conteudo}</div>
      </div>
    );
  }

  return conteudo;
}
