import { BaseService } from "./BaseService";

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

/**
 * Serviço de comunicação com os endpoints analíticos e CRUD do Dashboard Administrativo.
 */
class DashboardService extends BaseService {
  constructor() {
    super("/dashboard");
  }

  async _fetchSafe(path, params, fallbackVazio) {
    try {
      const data = await this.get(path, params);
      return { data };
    } catch (err) {
      return { data: fallbackVazio, erro: err.message };
    }
  }

  getResumo(genero) {
    return this._fetchSafe("/resumo", { genero }, dadosVazios.resumo);
  }

  getTopMusicas(limit = 10, genero) {
    return this._fetchSafe("/top-musicas", { limit, genero }, []);
  }

  getGeneros(limit = 10, ordenarPor = "total_musicas") {
    return this._fetchSafe("/generos", { limit, ordenar_por: ordenarPor }, []);
  }

  getArtistas(limit = 10, genero) {
    return this._fetchSafe("/artistas", { limit, genero }, []);
  }

  getImproprio(genero) {
    return this._fetchSafe("/improprio", { genero }, []);
  }

  getFaixasPopularidade(genero) {
    return this._fetchSafe("/faixas-popularidade", { genero }, []);
  }

  getListaGeneros() {
    return this._fetchSafe("/lista-generos", {}, []);
  }

  getCantoresLista(limit = 150) {
    return this._fetchSafe("/cantores/lista", { limit }, []);
  }

  getCantorDetalhe(nomeArtista) {
    return this._fetchSafe(
      "/cantores/detalhe",
      { nome_artista: nomeArtista },
      dadosVazios.cantorDetalhe(nomeArtista)
    );
  }

  buscarMusicas(termo, limit = 50) {
    return this._fetchSafe("/musicas/buscar", { q: termo, limit }, []);
  }

  criarMusica(dados) {
    return this.post("/musicas", dados);
  }

  atualizarItem(dados) {
    return this.put("/atualizar", dados);
  }

  deletarMusica(idMusica) {
    return this.delete(`/musicas/${idMusica}`);
  }
}

export const dashboardService = new DashboardService();
export default dashboardService;
