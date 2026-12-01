import { useEffect } from "react";

const TEMPO_EXIBICAO_RESULTADO_MS = 5000;

/**
 * TELA 3 — Resultado da Votação (sem rolagem).
 * Exibe a música vencedora, o gênero escolhido e o aviso de que a JukeBox
 * passará a exibir músicas daquele gênero. Retorna automaticamente para
 * a Tela 1 após 5 segundos (sem exibir contador).
 */
export default function VoteResultView({ resultado, onVoltarPlayer }) {
  useEffect(() => {
    const timeout = setTimeout(() => {
      onVoltarPlayer();
    }, TEMPO_EXIBICAO_RESULTADO_MS);

    return () => clearTimeout(timeout);
  }, [onVoltarPlayer]);

  return (
    <div className="jk-screen jk-screen-result" data-cy="screen-vote-result">
      <section
        className="jk-result-card"
        style={{ "--result-accent": resultado.corGenero || "#00E676" }}
      >
        <span className="jk-result-pill">🏆 RESULTADO DA VOTAÇÃO</span>

        <div className="jk-result-cover-wrap">
          {resultado.capaUrl ? (
            <img
              src={resultado.capaUrl}
              alt={`Capa de ${resultado.musicaEscolhida}`}
              className="jk-result-cover"
            />
          ) : (
            <div className="jk-result-cover jk-vinyl-label-fallback">
              <span style={{ fontSize: 18 }}>{resultado.generoEscolhido}</span>
            </div>
          )}
        </div>

        <div className="jk-result-genre-tag" data-cy="winner-genre">
          GÊNERO ESCOLHIDO: {resultado.generoEscolhido}
        </div>

        <h1 className="jk-result-title" data-cy="winner-track">
          {resultado.musicaEscolhida}
        </h1>
        <p className="jk-result-artist">{resultado.artista}</p>

        <div className="jk-result-notice">
          <p>
            A música <strong>{resultado.musicaEscolhida}</strong> foi escolhida na votação!
          </p>
          <p>
            A partir de agora, a JukeBox vai exibir músicas do gênero{" "}
            <strong className="jk-result-highlight">{resultado.generoEscolhido}</strong>.
          </p>
        </div>

        <div className="jk-result-stats">
          <span>🗳️ {resultado.votosVencedor} votos na faixa vencedora</span>
          <span>•</span>
          <span>📊 {resultado.totalVotos} votos totais na rodada</span>
        </div>
      </section>
    </div>
  );
}
