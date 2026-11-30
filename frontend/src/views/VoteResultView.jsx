/**
 * TELA 3 — Resultado da Votação.
 * Exibe a música vencedora e o gênero escolhido, avisando que a JukeBox
 * passará a exibir músicas daquele gênero antes de retornar à Tela 1.
 */
export default function VoteResultView({ resultado, onVoltarPlayer }) {
  return (
    <div className="jk-screen jk-screen-center" data-cy="screen-vote-result">
      <section
        className="jk-result-card"
        style={{ "--result-accent": resultado.corGenero || "#00E676" }}
      >
        <span className="jk-result-pill">🏆 RESULTADO DA VOTAÇÃO</span>

        <div className="jk-result-cover-wrap">
          <img
            src={resultado.capaUrl}
            alt={`Capa de ${resultado.musicaEscolhida}`}
            className="jk-result-cover"
          />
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
            A música <strong>{resultado.musicaEscolhida}</strong> venceu a votação!
          </p>
          <p>
            A partir de agora, a JukeBox vai exibir e tocar músicas do gênero{" "}
            <strong className="jk-result-highlight">{resultado.generoEscolhido}</strong>.
          </p>
        </div>

        <div className="jk-result-stats">
          <span>🗳️ {resultado.votosVencedor} votos na faixa vencedora</span>
          <span>•</span>
          <span>📊 {resultado.totalVotos} votos totais na rodada</span>
        </div>

        <button
          type="button"
          className="jk-primary-btn"
          onClick={onVoltarPlayer}
          data-cy="return-to-player"
        >
          ▶ Voltar para o Player (Tela 1)
        </button>
      </section>
    </div>
  );
}
