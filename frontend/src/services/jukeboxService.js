import { BaseService } from "./BaseService";
import {
  GENRES_CATALOG,
  buildGenreSelectionPage,
  buildTrackObject,
  buildTrackOptionsForGenre,
  getGenreEntry,
} from "./mock/jukeboxMock";

const USUARIOS_CONECTADOS_PADRAO = 10;

/**
 * JukeboxService: estende BaseService (Axios) e fornece também um motor Mock
 * completo em memória para testar todas as telas e transições sem back-end.
 *
 * Regra de atalho por quórum total:
 * - Quando o total de votos da rodada atinge a quantidade de usuários conectados,
 *   o timer da tela atual é encerrado/pulado imediatamente.
 */
export class JukeboxService extends BaseService {
  constructor() {
    super("/jukebox");
    this.useMock = true;
    this._resetMockState();
  }

  _resetMockState() {
    const rock = getGenreEntry("ROCK");
    this._usuariosConectados = USUARIOS_CONECTADOS_PADRAO;
    this._generoAtual = rock.genero;
    this._musicaAtual = buildTrackObject(rock, rock.musicas[0], 104);
    this._votosMusicas = {};
    this._votosMudarGenero = 0;
    this._paginaGeneros = 0;
    this._votosGeneros = this._gerarVotosZeradosGeneros(0);
    this._resultadoVotacao = null;
  }

  _gerarVotosZeradosGeneros(page) {
    const totalPages = Math.ceil(GENRES_CATALOG.length / 7);
    const normalized = ((page % totalPages) + totalPages) % totalPages;
    const slice = GENRES_CATALOG.slice(normalized * 7, normalized * 7 + 7);
    const map = {};
    slice.forEach((item) => {
      map[item.genero] = 0;
    });
    return map;
  }

  _totalVotosMusicas() {
    return Object.values(this._votosMusicas).reduce((acc, v) => acc + v, 0);
  }

  _totalVotosGeneros() {
    return Object.values(this._votosGeneros).reduce((acc, v) => acc + v, 0);
  }

  _snapshot() {
    const opcoesMusicas = buildTrackOptionsForGenre(
      this._generoAtual,
      this._musicaAtual.id,
      this._votosMusicas
    );
    const generosExibidos = buildGenreSelectionPage(
      this._paginaGeneros,
      this._votosGeneros
    );
    const totalVotosMusicas = this._totalVotosMusicas();
    const totalVotosGeneros = this._totalVotosGeneros();

    return {
      usuariosConectados: this._usuariosConectados,
      musicaAtual: { ...this._musicaAtual },
      opcoesMusicas,
      generoAtual: this._generoAtual,
      totalVotosMusicas,
      totalVotosGeneros,
      votosMudarGenero: this._votosMudarGenero,
      todosVotaramGenero: totalVotosGeneros >= this._usuariosConectados,
      generosExibidos,
      resultadoVotacao: this._resultadoVotacao ? { ...this._resultadoVotacao } : null,
    };
  }

  async getState() {
    if (!this.useMock) {
      return this.get("/state");
    }
    return this._snapshot();
  }

  async tickProgress(segundos = 1) {
    if (!this.useMock) return this.getState();

    const novoTempo = this._musicaAtual.tempoAtualSegundos + segundos;
    if (novoTempo >= this._musicaAtual.duracaoSegundos) {
      return this.skipToMostVoted();
    }

    this._musicaAtual = {
      ...this._musicaAtual,
      tempoAtualSegundos: novoTempo,
    };
    return this._snapshot();
  }

  async voteTrack(trackId) {
    if (!this.useMock) {
      return this.post(`/tracks/${trackId}/vote`);
    }
    this._votosMusicas[trackId] = (this._votosMusicas[trackId] || 0) + 1;

    // Se todos os usuários conectados votaram, pula o restante do timer da música
    if (this._totalVotosMusicas() >= this._usuariosConectados) {
      const snap = await this.skipToMostVoted();
      return { ...snap, pulouPorQuorum: true };
    }

    return { ...this._snapshot(), pulouPorQuorum: false };
  }

  async skipToMostVoted() {
    if (!this.useMock) {
      return this.post("/player/next");
    }

    const opcoes = buildTrackOptionsForGenre(
      this._generoAtual,
      this._musicaAtual.id,
      this._votosMusicas
    );

    const escolhida = opcoes.reduce(
      (melhor, atual) => (atual.votos > melhor.votos ? atual : melhor),
      opcoes[0]
    );

    const entry = getGenreEntry(this._generoAtual);
    const raw = entry.musicas.find((m) => m.id === escolhida.id) || entry.musicas[0];

    this._musicaAtual = buildTrackObject(entry, raw, 0);
    this._votosMusicas = {};
    return this._snapshot();
  }

  async registerChangeGenreVote(forceOpen = false) {
    if (!this.useMock) {
      return this.post("/genres/request-change");
    }

    this._votosMudarGenero = forceOpen
      ? this._usuariosConectados
      : this._votosMudarGenero + 1;

    const atingiuMeta = this._votosMudarGenero >= this._usuariosConectados;
    if (atingiuMeta) {
      this._votosMudarGenero = 0;
      this._votosGeneros = this._gerarVotosZeradosGeneros(this._paginaGeneros);
    }

    return {
      ...this._snapshot(),
      abrirTelaGeneros: atingiuMeta,
    };
  }

  async nextGenrePage() {
    if (!this.useMock) {
      return this.post("/genres/next-page");
    }
    const totalPages = Math.ceil(GENRES_CATALOG.length / 7);
    this._paginaGeneros = (this._paginaGeneros + 1) % totalPages;
    this._votosGeneros = this._gerarVotosZeradosGeneros(this._paginaGeneros);
    return this._snapshot();
  }

  async voteGenre(genero) {
    if (!this.useMock) {
      return this.post("/genres/vote", { genre: genero });
    }
    if (this._totalVotosGeneros() < this._usuariosConectados) {
      this._votosGeneros[genero] = (this._votosGeneros[genero] || 0) + 1;
    }
    return this._snapshot();
  }

  async simulateMobileVotes(tela = "player", quantidade = 5) {
    if (!this.useMock) return this.getState();

    if (tela === "player") {
      const opcoes = buildTrackOptionsForGenre(
        this._generoAtual,
        this._musicaAtual.id,
        this._votosMusicas
      );
      const restantes = Math.max(0, this._usuariosConectados - this._totalVotosMusicas());
      const qtd = Math.min(quantidade, restantes);

      for (let i = 0; i < qtd; i += 1) {
        const sorteada = opcoes[Math.floor(Math.random() * opcoes.length)];
        this._votosMusicas[sorteada.id] = (this._votosMusicas[sorteada.id] || 0) + 1;
      }

      if (this._totalVotosMusicas() >= this._usuariosConectados) {
        const snap = await this.skipToMostVoted();
        return { ...snap, pulouPorQuorum: true };
      }
      return { ...this._snapshot(), pulouPorQuorum: false };
    }

    if (tela === "genres") {
      const generos = buildGenreSelectionPage(this._paginaGeneros, this._votosGeneros);
      const restantes = Math.max(0, this._usuariosConectados - this._totalVotosGeneros());
      const qtd = Math.min(quantidade, restantes);

      for (let i = 0; i < qtd; i += 1) {
        const sorteado = generos[Math.floor(Math.random() * generos.length)];
        this._votosGeneros[sorteado.genero] = (this._votosGeneros[sorteado.genero] || 0) + 1;
      }
    }

    return this._snapshot();
  }

  async finalizeGenreVoting(vencedorManual = null) {
    const generos = buildGenreSelectionPage(this._paginaGeneros, this._votosGeneros);
    const totalVotos = generos.reduce((acc, g) => acc + g.votos, 0);

    const vencedor =
      vencedorManual ||
      generos.reduce((maior, atual) => (atual.votos > maior.votos ? atual : maior), generos[0]);

    const entry = getGenreEntry(vencedor.genero);
    const faixaVencedora = entry.musicas[0];

    this._generoAtual = entry.genero;
    this._musicaAtual = buildTrackObject(entry, faixaVencedora, 0);
    this._votosMusicas = {};

    this._resultadoVotacao = {
      generoEscolhido: entry.genero,
      corGenero: entry.cor,
      musicaEscolhida: faixaVencedora.titulo,
      artista: faixaVencedora.artista,
      album: faixaVencedora.album,
      votosVencedor: vencedor.votos,
      totalVotos: Math.max(totalVotos, vencedor.votos),
      capaUrl: vencedor.capaUrl,
    };

    return this._snapshot();
  }
}

export const jukeboxService = new JukeboxService();
export default jukeboxService;
