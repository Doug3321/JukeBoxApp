import { BaseService } from "./BaseService";
import {
  GENRE_SELECTION_SETS,
  NOW_PLAYING_MOCK,
  TRACK_OPTIONS_MOCK,
  VOTE_RESULT_MOCK,
} from "./mock/jukeboxMock";

/**
 * JukeboxService: comunicação com os endpoints das telas principais da JukeBox
 * (Tela 1 - Reprodução, Tela 2 - Seleção de Gênero, Tela 3 - Resultado da Votação).
 *
 * Nesta fase inicial de construção das páginas, os métodos mantêm a assinatura
 * pronta para o back-end e expõem dados estáticos de visualização.
 */
export class JukeboxService extends BaseService {
  constructor() {
    super("/jukebox");
  }

  async getNowPlaying() {
    return NOW_PLAYING_MOCK;
  }

  async getTrackOptions() {
    return TRACK_OPTIONS_MOCK;
  }

  async getGenreSelectionSet(page = 0) {
    return GENRE_SELECTION_SETS[page % GENRE_SELECTION_SETS.length];
  }

  async getVoteResult() {
    return VOTE_RESULT_MOCK;
  }

  // Assinaturas prontas para integração futura com a API REST:
  voteTrack(trackId) {
    return this.post(`/tracks/${trackId}/vote`);
  }

  skipToMostVoted() {
    return this.post("/player/next");
  }

  voteGenreTrack(genre, trackId) {
    return this.post("/genres/vote", { genre, track_id: trackId });
  }
}

export const jukeboxService = new JukeboxService();
export default jukeboxService;
