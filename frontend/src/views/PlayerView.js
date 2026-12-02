import OptionKeyCard from "../customs/components/OptionKeyCard";
import QrCodeBox from "../customs/components/QrCodeBox";
import { getMobileVoteUrl } from "../customs/utils/deviceDetection";
import { fmtSegundos } from "../customs/utils/formatters";

/**
 * TELA 1 — Tela de Tocar Música (Exibição Principal da JukeBox — sem rolagem).
 * - Centro: disco de vinil girando com a capa do álbum (caso exista) no centro,
 *   gênero principal em destaque (subgêneros quase invisíveis), título, artista,
 *   álbum, classificação e barra de progresso/duração.
 * - Parte inferior: opções numeradas 1..4 (excluindo a música atual e sem contagem de votos),
 *   5 (Mais Músicas do Gênero) e 6 (Mudar Gênero -> Tela 2).
 * - Rodapé: opção para acessar configurações de ADM (login -> Tela 4).
 */
export default function PlayerView({
  musicaAtual,
  proximaMusicaDefinida = null,
  opcoesMusicas,
  somLiberado = true,
  adminLogado = false,
  onToggleSom,
  onSairAdmin,
  onVotarMusica,
  onVotarMaisMusicas,
  onIrParaGeneros,
  onAbrirLoginAdm,
}) {
  const progressoPercent = Math.min(
    100,
    Math.round((musicaAtual.tempoAtualSegundos / musicaAtual.duracaoSegundos) * 100)
  );

  // Garante que a música que está tocando nunca apareça na lista de opções
  const opcoesFiltradas = opcoesMusicas
    .filter(
      (item) =>
        item.id !== musicaAtual.id &&
        item.titulo.trim().toLowerCase() !== musicaAtual.titulo.trim().toLowerCase()
    )
    .slice(0, 4);

  return (
    <div className="jk-screen jk-screen-player" data-cy="screen-player">
      {/* Cabeçalho compacto da JukeBox */}
      <header className="jk-header jk-header-compact">
        <div className="jk-brand">
          <span className="jk-brand-icon jk-brand-icon-sm" aria-hidden="true">
            🎵
          </span>
          <span className="jk-brand-title jk-brand-title-sm">
            JUKE<span>BOX</span>
          </span>
        </div>

        <div className="jk-header-actions">
          {adminLogado && onSairAdmin && (
            <button
              type="button"
              className="jk-admin-active-pill"
              onClick={onSairAdmin}
              title="Modo Administrador ativo (voto absoluto). Clique para sair."
            >
              🛡️ ADM · Sair
            </button>
          )}

          {onToggleSom && (
            <button
              type="button"
              className={`jk-sound-toggle ${somLiberado ? "is-on" : ""}`}
              onClick={onToggleSom}
              title={somLiberado ? "Silenciar áudio" : "Ativar áudio"}
            >
              {somLiberado ? "🔊 Som" : "🔇 Mudo"}
            </button>
          )}
        </div>
      </header>

      {/* CENTRO DA TELA — Disco de Vinil Girando com Capa do Álbum no Centro */}
      <section className="jk-stage jk-stage-fit">
        <div className="jk-vinyl-solo-wrap">
          <div className="jk-vinyl-disc jk-vinyl-disc-solo">
            <div className="jk-vinyl-grooves" />
            <div className="jk-vinyl-label jk-vinyl-label-lg">
              {musicaAtual.capaUrl ? (
                <img
                  src={musicaAtual.capaUrl}
                  alt={`Capa do álbum ${musicaAtual.album}`}
                />
              ) : (
                <div className="jk-vinyl-label-fallback">
                  <span>{musicaAtual.generoPrincipal}</span>
                </div>
              )}
              <span className="jk-vinyl-hole" />
            </div>
          </div>
        </div>

        <div className="jk-track-info">
          {/* Gênero principal em destaque + subgêneros bem discretos */}
          <div className="jk-genre-block">
            <span className="jk-genre-main" data-cy="main-genre">
              {musicaAtual.generoPrincipal}
            </span>
            <span className="jk-subgenres" title="Subgêneros relacionados">
              {musicaAtual.subgeneros.join(" · ")}
            </span>
          </div>

          <h1 className="jk-track-title" data-cy="track-title">
            {musicaAtual.titulo}
          </h1>

          <p className="jk-track-artist">{musicaAtual.artista}</p>

          <div className="jk-track-meta-row">
            <span className="jk-meta-chip">
              💿 Álbum: <strong>{musicaAtual.album}</strong>
            </span>
            <span className="jk-meta-chip jk-meta-rating">
              ⭐ Classificação: <strong>{musicaAtual.notaClassificacao}</strong>
              <span className="jk-classification-tag">{musicaAtual.classificacao}</span>
            </span>
          </div>

          {/* Barra de Progresso e Duração */}
          <div className="jk-progress-area">
            <div className="jk-progress-track">
              <div
                className="jk-progress-fill"
                style={{ width: `${progressoPercent}%` }}
              />
            </div>
            <div className="jk-progress-times">
              <span>{fmtSegundos(musicaAtual.tempoAtualSegundos)}</span>
              <span>{fmtSegundos(musicaAtual.duracaoSegundos)}</span>
            </div>
          </div>
        </div>

        {/* QR Code para abrir a 5ª Tela exclusiva de votação no celular */}
        <div className="jk-stage-qr">
          <QrCodeBox url={getMobileVoteUrl()} size={126} label="Vote no celular" />
        </div>
      </section>

      {/* PARTE DE BAIXO — Opções 1..4 (sem contagem de votos) + 5 Mais Músicas do Gênero + 6 Mudar Gênero */}
      <section className="jk-panel jk-panel-compact">
        <div className="jk-panel-header jk-panel-header-compact">
          <h2>
            Músicas de <span className="jk-accent">{musicaAtual.generoPrincipal}</span>
          </h2>
        </div>

        <div className="jk-options-grid jk-options-grid-compact">
          {opcoesFiltradas.map((item, idx) => {
            const isCampea = proximaMusicaDefinida?.id === item.id;
            return (
              <OptionKeyCard
                key={item.id}
                numero={idx + 1}
                titulo={`${item.artista} — ${item.titulo}`}
                subtitulo={`Álbum: ${item.album} · ${item.duracao}`}
                badge={isCampea ? "Próxima" : undefined}
                variante={isCampea ? "highlight" : "default"}
                onClick={() => onVotarMusica && onVotarMusica(item)}
                dataCy={`track-option-${idx + 1}`}
              />
            );
          })}

          <OptionKeyCard
            numero={5}
            titulo="Mais Músicas do Gênero"
            subtitulo="Atualiza a lista com novas músicas deste gênero"
            variante="action-next"
            meta="🔄 Mais"
            onClick={onVotarMaisMusicas}
            dataCy="option-more-genre-tracks"
          />

          <OptionKeyCard
            numero={6}
            titulo="Mudar Gênero"
            subtitulo="Trocar o gênero principal da JukeBox"
            variante="action-genre"
            meta="🔀 Gêneros"
            onClick={onIrParaGeneros}
            dataCy="option-skip-genre"
          />
        </div>
      </section>

      {/* RODAPÉ — Acesso às Configurações de ADM (Tela 4 via Login) */}
      <footer className="jk-footer jk-footer-compact">
        <span className="muted small">Grupo 7 • Projeto JukeBox • DCA3603</span>
        <button
          type="button"
          className="jk-admin-trigger"
          onClick={onAbrirLoginAdm}
          data-cy="open-admin-login"
        >
          🔒 Acessar configurações de ADM
        </button>
      </footer>
    </div>
  );
}
