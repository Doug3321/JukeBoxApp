/**
 * DashboardService: estende BaseService para comunicação com os endpoints
 * analíticos e CRUD do Dashboard Administrativo (Tela 4).
 */
import { BaseService } from "./BaseService";
import mock from "./mock/dashboardMock.json";

let mockAtivo =
  typeof window !== "undefined" ? localStorage.getItem("jukebox_usar_mock") !== "false" : true;

const dadosVazios = {
  resumo: {
    total_musicas: 0,
    total_artistas: 0,
    total_albuns: 0,
    total_generos: 0,
    popularidade_media: 0,
    dancabilidade_media: 0,
    duracao_media_min: 0,
    percentual_improprio: 0,
  },
  topMusicas: [],
  generos: [],
  artistas: [],
  improprio: [],
  faixas: [],
  listaGeneros: [],
  cantores: [],
  cantorDetalhe: (nome) => ({
    nome_artista: nome,
    total_musicas: 0,
    popularidade_media: 0,
    dancabilidade_media: 0,
    generos: [],
    musicas: [],
    albuns_sucesso: [],
  }),
};

class DashboardService extends BaseService {
  constructor() {
    super("/dashboard");
  }

  isMockAtivo() {
    return mockAtivo;
  }

  setMockAtivo(ativo) {
    mockAtivo = Boolean(ativo);
    if (typeof window !== "undefined") {
      localStorage.setItem("jukebox_usar_mock", mockAtivo ? "true" : "false");
    }
  }

  async _fetchWithFallback(path, params, dadosMock, fallbackVazio) {
    if (mockAtivo) {
      return { data: dadosMock, mock: true };
    }
    try {
      const data = await this.get(path, params);
      return { data, mock: false };
    } catch (err) {
      console.warn(`[dashboardService] Backend indisponível em ${path}:`, err.message);
      return { data: fallbackVazio, mock: false, erro: err.message };
    }
  }

  getResumo(genero) {
    return this._fetchWithFallback("/resumo", { genero }, mock.resumo, dadosVazios.resumo);
  }

  getTopMusicas(limit = 10, genero) {
    return this._fetchWithFallback(
      "/top-musicas",
      { limit, genero },
      mock.topMusicas.slice(0, limit),
      []
    );
  }

  getGeneros(limit = 10, ordenarPor = "total_musicas") {
    return this._fetchWithFallback(
      "/generos",
      { limit, ordenar_por: ordenarPor },
      [...mock.generos].sort((a, b) => b[ordenarPor] - a[ordenarPor]).slice(0, limit),
      []
    );
  }

  getArtistas(limit = 10, genero) {
    return this._fetchWithFallback(
      "/artistas",
      { limit, genero },
      mock.artistas.slice(0, limit),
      []
    );
  }

  getImproprio(genero) {
    return this._fetchWithFallback("/improprio", { genero }, mock.improprio, []);
  }

  getFaixasPopularidade(genero) {
    return this._fetchWithFallback(
      "/faixas-popularidade",
      { genero },
      mock.faixasPopularidade,
      []
    );
  }

  getListaGeneros() {
    return this._fetchWithFallback("/lista-generos", {}, mock.listaGeneros, []);
  }

  getCantoresLista(limit = 150) {
    return this._fetchWithFallback(
      "/cantores/lista",
      { limit },
      mock.artistas ? mock.artistas.map((a) => a.artista) : [],
      []
    );
  }

  getCantorDetalhe(nomeArtista) {
    return this._fetchWithFallback(
      "/cantores/detalhe",
      { nome_artista: nomeArtista },
      dadosVazios.cantorDetalhe(nomeArtista),
      dadosVazios.cantorDetalhe(nomeArtista)
    );
  }

  buscarMusicas(termo, limit = 50) {
    return this._fetchWithFallback(
      "/musicas/buscar",
      { q: termo, limit },
      mock.topMusicas.filter(
        (m) =>
          m.titulo_musica.toLowerCase().includes(termo.toLowerCase()) ||
          m.nome_album.toLowerCase().includes(termo.toLowerCase()) ||
          m.artistas.some((a) => a.toLowerCase().includes(termo.toLowerCase()))
      ),
      []
    );
  }

  async criarMusica(dados) {
    if (mockAtivo) {
      return {
        sucesso: true,
        mensagem: `Música '${dados.titulo_musica}' cadastrada com sucesso!`,
        sql_executado: `INSERT INTO musica (titulo_musica, duracao_ms, popularidade, dancabilidade, id_album) VALUES ('${dados.titulo_musica}', 210000, ${dados.popularidade}, ${dados.dancabilidade}, '${dados.album}');`,
      };
    }
    return this.post("/musicas", dados);
  }

  async atualizarItem(dados) {
    if (mockAtivo) {
      return {
        sucesso: true,
        mensagem: `${dados.tipo.charAt(0).toUpperCase() + dados.tipo.slice(1)} atualizado para '${dados.novo_nome}' com sucesso!`,
        sql_executado: `UPDATE ${dados.tipo} SET nome = '${dados.novo_nome}' WHERE id = '${dados.identificador}';`,
      };
    }
    return this.put("/atualizar", dados);
  }

  async deletarMusica(idMusica) {
    if (mockAtivo) {
      return {
        sucesso: true,
        mensagem: "Música removida com sucesso!",
        sql_executado: `DELETE FROM musica WHERE id_musica = '${idMusica}';`,
      };
    }
    return this.delete(`/musicas/${idMusica}`);
  }
}

export const dashboardService = new DashboardService();
export default dashboardService;
