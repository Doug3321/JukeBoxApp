/**
 * Catálogo e motor Mock completo da JukeBox para testes ponta a ponta no front-end.
 * Contém 14 gêneros com 5 músicas cada (70 faixas), garantindo que:
 * - A música tocando nunca apareça nas opções 1..4 da Tela 1.
 * - Ao escolher um novo gênero (Tela 2 -> Tela 3 -> Tela 1), a faixa vencedora
 *   comece a tocar e as 4 opções seguintes sejam daquele mesmo gênero.
 */

const createCoverArt = (label, accentA, accentB) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${accentA}" />
          <stop offset="100%" stop-color="${accentB}" />
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stop-color="rgba(255,255,255,0.28)" />
          <stop offset="100%" stop-color="rgba(8,11,18,0.82)" />
        </radialGradient>
      </defs>
      <rect width="400" height="400" fill="#080b12" />
      <rect width="400" height="400" fill="url(#bg)" opacity="0.88" />
      <rect width="400" height="400" fill="url(#glow)" />
      <circle cx="200" cy="200" r="128" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="5" />
      <circle cx="200" cy="200" r="88" fill="rgba(8,11,18,0.35)" stroke="rgba(255,255,255,0.16)" stroke-width="3" />
      <text x="200" y="208" text-anchor="middle" fill="#f8fafc" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="900" letter-spacing="2">${label}</text>
    </svg>
  `)}`;

export const GENRES_CATALOG = [
  {
    genero: "ROCK",
    cor: "#00B0FF",
    corB: "#00E676",
    subgeneros: ["Skate Punk", "Rock Alternativo", "Rock Nacional"],
    musicas: [
      { id: "rock-1", titulo: "Zóio de Lula", artista: "Charlie Brown Jr.", album: "Preço Curto... Prazo Longo", duracaoSegundos: 252, nota: "9.4", classificacao: "Livre" },
      { id: "rock-2", titulo: "Tamo Aí na Atividade", artista: "Charlie Brown Jr.", album: "Tamo Aí na Atividade", duracaoSegundos: 218, nota: "9.5", classificacao: "Livre" },
      { id: "rock-3", titulo: "Tempo Perdido", artista: "Legião Urbana", album: "Dois", duracaoSegundos: 302, nota: "9.7", classificacao: "Livre" },
      { id: "rock-4", titulo: "In The End", artista: "Linkin Park", album: "Hybrid Theory", duracaoSegundos: 216, nota: "9.6", classificacao: "12+" },
      { id: "rock-5", titulo: "Californication", artista: "Red Hot Chili Peppers", album: "Californication", duracaoSegundos: 329, nota: "9.3", classificacao: "14+" },
      { id: "rock-6", titulo: "Smells Like Teen Spirit", artista: "Nirvana", album: "Nevermind", duracaoSegundos: 301, nota: "9.8", classificacao: "12+" },
      { id: "rock-7", titulo: "Bohemian Rhapsody", artista: "Queen", album: "A Night at the Opera", duracaoSegundos: 354, nota: "9.9", classificacao: "Livre" },
      { id: "rock-8", titulo: "Sweet Child O' Mine", artista: "Guns N' Roses", album: "Appetite for Destruction", duracaoSegundos: 356, nota: "9.7", classificacao: "Livre" },
      { id: "rock-9", titulo: "Pais e Filhos", artista: "Legião Urbana", album: "As Quatro Estações", duracaoSegundos: 308, nota: "9.6", classificacao: "Livre" },
    ],
  },
  {
    genero: "REGGAE",
    cor: "#22C55E",
    corB: "#EAB308",
    subgeneros: ["Roots Reggae", "Dub", "Reggae Nacional"],
    musicas: [
      { id: "reg-1", titulo: "Is This Love", artista: "Bob Marley & The Wailers", album: "Kaya", duracaoSegundos: 232, nota: "9.6", classificacao: "Livre" },
      { id: "reg-2", titulo: "Three Little Birds", artista: "Bob Marley & The Wailers", album: "Exodus", duracaoSegundos: 180, nota: "9.5", classificacao: "Livre" },
      { id: "reg-3", titulo: "Presente de um Beija-Flor", artista: "Natiruts", album: "Nativus", duracaoSegundos: 245, nota: "9.2", classificacao: "Livre" },
      { id: "reg-4", titulo: "Me Namora", artista: "Edu Ribeiro", album: "Luau", duracaoSegundos: 224, nota: "8.9", classificacao: "Livre" },
      { id: "reg-5", titulo: "Liberdade Pra Dentro da Cabeça", artista: "Natiruts", album: "Nativus", duracaoSegundos: 266, nota: "9.1", classificacao: "Livre" },
    ],
  },
  {
    genero: "RAP",
    cor: "#F59E0B",
    corB: "#EF4444",
    subgeneros: ["Boom Bap", "Rap Nacional", "Consciente"],
    musicas: [
      { id: "rap-1", titulo: "Negro Drama", artista: "Racionais MC's", album: "Nada Como um Dia Após o Outro Dia", duracaoSegundos: 412, nota: "9.8", classificacao: "16+" },
      { id: "rap-2", titulo: "Vida Loka Pt. 1", artista: "Racionais MC's", album: "Nada Como um Dia Após o Outro Dia", duracaoSegundos: 303, nota: "9.6", classificacao: "16+" },
      { id: "rap-3", titulo: "A Vida é Desafio", artista: "Racionais MC's", album: "Nada Como um Dia Após o Outro Dia", duracaoSegundos: 432, nota: "9.7", classificacao: "14+" },
      { id: "rap-4", titulo: "Lose Yourself", artista: "Eminem", album: "8 Mile", duracaoSegundos: 326, nota: "9.7", classificacao: "16+" },
      { id: "rap-5", titulo: "AmarElo", artista: "Emicida", album: "AmarElo", duracaoSegundos: 318, nota: "9.4", classificacao: "Livre" },
    ],
  },
  {
    genero: "HIP HOP",
    cor: "#A855F7",
    corB: "#00B0FF",
    subgeneros: ["West Coast", "Trap", "East Coast"],
    musicas: [
      { id: "hh-1", titulo: "HUMBLE.", artista: "Kendrick Lamar", album: "DAMN.", duracaoSegundos: 177, nota: "9.4", classificacao: "16+" },
      { id: "hh-2", titulo: "Still D.R.E.", artista: "Dr. Dre ft. Snoop Dogg", album: "2001", duracaoSegundos: 270, nota: "9.6", classificacao: "16+" },
      { id: "hh-3", titulo: "SICKO MODE", artista: "Travis Scott", album: "ASTROWORLD", duracaoSegundos: 312, nota: "9.2", classificacao: "16+" },
      { id: "hh-4", titulo: "N.Y. State of Mind", artista: "Nas", album: "Illmatic", duracaoSegundos: 294, nota: "9.5", classificacao: "16+" },
      { id: "hh-5", titulo: "God's Plan", artista: "Drake", album: "Scorpion", duracaoSegundos: 198, nota: "9.1", classificacao: "14+" },
    ],
  },
  {
    genero: "METAL",
    cor: "#EF4444",
    corB: "#7F1D1D",
    subgeneros: ["Heavy Metal", "Thrash Metal", "Nu Metal"],
    musicas: [
      { id: "met-1", titulo: "Enter Sandman", artista: "Metallica", album: "Metallica", duracaoSegundos: 331, nota: "9.6", classificacao: "12+" },
      { id: "met-2", titulo: "The Trooper", artista: "Iron Maiden", album: "Piece of Mind", duracaoSegundos: 252, nota: "9.5", classificacao: "12+" },
      { id: "met-3", titulo: "Chop Suey!", artista: "System Of A Down", album: "Toxicity", duracaoSegundos: 210, nota: "9.6", classificacao: "14+" },
      { id: "met-4", titulo: "Paranoid", artista: "Black Sabbath", album: "Paranoid", duracaoSegundos: 168, nota: "9.5", classificacao: "12+" },
      { id: "met-5", titulo: "Master of Puppets", artista: "Metallica", album: "Master of Puppets", duracaoSegundos: 515, nota: "9.8", classificacao: "14+" },
    ],
  },
  {
    genero: "FUNK",
    cor: "#EC4899",
    corB: "#F97316",
    subgeneros: ["Funk Carioca", "Funk Melody", "Mandelão"],
    musicas: [
      { id: "fnk-1", titulo: "Baile de Favela", artista: "MC João", album: "Baile de Favela", duracaoSegundos: 168, nota: "9.0", classificacao: "16+" },
      { id: "fnk-2", titulo: "Bum Bum Tam Tam", artista: "MC Fioti", album: "Bum Bum Tam Tam", duracaoSegundos: 170, nota: "9.1", classificacao: "14+" },
      { id: "fnk-3", titulo: "Rap da Felicidade", artista: "Cidinho & Doca", album: "Eu Só Quero É Ser Feliz", duracaoSegundos: 245, nota: "9.5", classificacao: "Livre" },
      { id: "fnk-4", titulo: "Glamurosa", artista: "MC Marcinho", album: "Falando com as Estrelas", duracaoSegundos: 221, nota: "9.4", classificacao: "Livre" },
      { id: "fnk-5", titulo: "Cerol na Mão", artista: "Bonde do Tigrão", album: "Bonde do Tigrão", duracaoSegundos: 194, nota: "8.9", classificacao: "14+" },
    ],
  },
  {
    genero: "CLÁSSICA",
    cor: "#38BDF8",
    corB: "#6366F1",
    subgeneros: ["Romantismo", "Barroco", "Piano Solo"],
    musicas: [
      { id: "cls-1", titulo: "Nocturne Op. 9 No. 2", artista: "Frédéric Chopin", album: "Nocturnes", duracaoSegundos: 273, nota: "9.7", classificacao: "Livre" },
      { id: "cls-2", titulo: "Moonlight Sonata", artista: "Ludwig van Beethoven", album: "Piano Sonatas", duracaoSegundos: 345, nota: "9.8", classificacao: "Livre" },
      { id: "cls-3", titulo: "Clair de Lune", artista: "Claude Debussy", album: "Suite Bergamasque", duracaoSegundos: 302, nota: "9.6", classificacao: "Livre" },
      { id: "cls-4", titulo: "As Quatro Estações: Primavera", artista: "Antonio Vivaldi", album: "Le Quattro Stagioni", duracaoSegundos: 215, nota: "9.5", classificacao: "Livre" },
      { id: "cls-5", titulo: "Swan Lake Theme", artista: "Pyotr Ilyich Tchaikovsky", album: "Swan Lake", duracaoSegundos: 189, nota: "9.4", classificacao: "Livre" },
    ],
  },
  {
    genero: "MPB",
    cor: "#10B981",
    corB: "#0EA5E9",
    subgeneros: ["Bossa Nova", "Tropicália", "MPB Clássica"],
    musicas: [
      { id: "mpb-1", titulo: "Construção", artista: "Chico Buarque", album: "Construção", duracaoSegundos: 384, nota: "9.8", classificacao: "Livre" },
      { id: "mpb-2", titulo: "Águas de Março", artista: "Elis Regina & Tom Jobim", album: "Elis & Tom", duracaoSegundos: 213, nota: "9.9", classificacao: "Livre" },
      { id: "mpb-3", titulo: "Oceano", artista: "Djavan", album: "Djavan", duracaoSegundos: 296, nota: "9.6", classificacao: "Livre" },
      { id: "mpb-4", titulo: "Sozinho", artista: "Caetano Veloso", album: "Prenda Minha", duracaoSegundos: 192, nota: "9.3", classificacao: "Livre" },
      { id: "mpb-5", titulo: "Aquarela do Brasil", artista: "Gal Costa", album: "Aquarela do Brasil", duracaoSegundos: 248, nota: "9.4", classificacao: "Livre" },
    ],
  },
  {
    genero: "ELETRÔNICA",
    cor: "#06B6D4",
    corB: "#8B5CF6",
    subgeneros: ["House", "French House", "EDM"],
    musicas: [
      { id: "ele-1", titulo: "One More Time", artista: "Daft Punk", album: "Discovery", duracaoSegundos: 320, nota: "9.6", classificacao: "Livre" },
      { id: "ele-2", titulo: "Levels", artista: "Avicii", album: "Levels", duracaoSegundos: 199, nota: "9.5", classificacao: "Livre" },
      { id: "ele-3", titulo: "Titanium", artista: "David Guetta ft. Sia", album: "Nothing but the Beat", duracaoSegundos: 245, nota: "9.3", classificacao: "Livre" },
      { id: "ele-4", titulo: "Hear Me Now", artista: "Alok & Bruno Martini", album: "Hear Me Now", duracaoSegundos: 194, nota: "9.2", classificacao: "Livre" },
      { id: "ele-5", titulo: "Strobe", artista: "deadmau5", album: "For Lack of a Better Name", duracaoSegundos: 407, nota: "9.6", classificacao: "Livre" },
    ],
  },
  {
    genero: "POP",
    cor: "#F43F5E",
    corB: "#F59E0B",
    subgeneros: ["Synth-Pop", "Dance Pop", "Pop Internacional"],
    musicas: [
      { id: "pop-1", titulo: "Blinding Lights", artista: "The Weeknd", album: "After Hours", duracaoSegundos: 200, nota: "9.6", classificacao: "Livre" },
      { id: "pop-2", titulo: "Billie Jean", artista: "Michael Jackson", album: "Thriller", duracaoSegundos: 294, nota: "9.9", classificacao: "Livre" },
      { id: "pop-3", titulo: "Levitating", artista: "Dua Lipa", album: "Future Nostalgia", duracaoSegundos: 203, nota: "9.2", classificacao: "Livre" },
      { id: "pop-4", titulo: "Uptown Funk", artista: "Mark Ronson ft. Bruno Mars", album: "Uptown Special", duracaoSegundos: 269, nota: "9.4", classificacao: "Livre" },
      { id: "pop-5", titulo: "As It Was", artista: "Harry Styles", album: "Harry's House", duracaoSegundos: 167, nota: "9.1", classificacao: "Livre" },
    ],
  },
  {
    genero: "SERTANEJO",
    cor: "#D97706",
    corB: "#B45309",
    subgeneros: ["Sertanejo Raiz", "Universitário", "Modão"],
    musicas: [
      { id: "ser-1", titulo: "Evidências", artista: "Chitãozinho & Xororó", album: "Cowboy do Asfalto", duracaoSegundos: 279, nota: "9.9", classificacao: "Livre" },
      { id: "ser-2", titulo: "Infiel", artista: "Marília Mendonça", album: "Marília Mendonça Ao Vivo", duracaoSegundos: 204, nota: "9.5", classificacao: "12+" },
      { id: "ser-3", titulo: "Dormi na Praça", artista: "Bruno & Marrone", album: "Acústico Ao Vivo", duracaoSegundos: 215, nota: "9.4", classificacao: "Livre" },
      { id: "ser-4", titulo: "Pode Chorar", artista: "Jorge & Mateus", album: "Ao Vivo em Goiânia", duracaoSegundos: 185, nota: "9.2", classificacao: "Livre" },
      { id: "ser-5", titulo: "Boate Azul", artista: "Bruno & Marrone", album: "Acústico", duracaoSegundos: 212, nota: "9.6", classificacao: "12+" },
    ],
  },
  {
    genero: "JAZZ",
    cor: "#6366F1",
    corB: "#0EA5E9",
    subgeneros: ["Hard Bop", "Cool Jazz", "Modal Jazz"],
    musicas: [
      { id: "jaz-1", titulo: "Blue Train", artista: "John Coltrane", album: "Blue Train", duracaoSegundos: 342, nota: "9.7", classificacao: "Livre" },
      { id: "jaz-2", titulo: "So What", artista: "Miles Davis", album: "Kind of Blue", duracaoSegundos: 562, nota: "9.8", classificacao: "Livre" },
      { id: "jaz-3", titulo: "Take Five", artista: "Dave Brubeck", album: "Time Out", duracaoSegundos: 324, nota: "9.7", classificacao: "Livre" },
      { id: "jaz-4", titulo: "Fly Me to the Moon", artista: "Frank Sinatra", album: "It Might as Well Be Swing", duracaoSegundos: 147, nota: "9.5", classificacao: "Livre" },
      { id: "jaz-5", titulo: "Autumn Leaves", artista: "Chet Baker", album: "Chet in Paris", duracaoSegundos: 281, nota: "9.4", classificacao: "Livre" },
    ],
  },
  {
    genero: "SAMBA",
    cor: "#EAB308",
    corB: "#16A34A",
    subgeneros: ["Pagode", "Samba de Raiz", "Partido Alto"],
    musicas: [
      { id: "sam-1", titulo: "Deixa a Vida Me Levar", artista: "Zeca Pagodinho", album: "Deixa a Vida Me Levar", duracaoSegundos: 277, nota: "9.7", classificacao: "Livre" },
      { id: "sam-2", titulo: "O Show Tem Que Continuar", artista: "Fundo de Quintal", album: "O Mapa da Mina", duracaoSegundos: 243, nota: "9.6", classificacao: "Livre" },
      { id: "sam-3", titulo: "Trem das Onze", artista: "Adoniran Barbosa", album: "Adoniran Barbosa", duracaoSegundos: 164, nota: "9.6", classificacao: "Livre" },
      { id: "sam-4", titulo: "Tá Escrito", artista: "Grupo Revelação", album: "360° Ao Vivo", duracaoSegundos: 234, nota: "9.5", classificacao: "Livre" },
      { id: "sam-5", titulo: "Cheia de Manias", artista: "Raça Negra", album: "Raça Negra Vol. 3", duracaoSegundos: 208, nota: "9.6", classificacao: "Livre" },
    ],
  },
  {
    genero: "FORRÓ",
    cor: "#F97316",
    corB: "#EF4444",
    subgeneros: ["Baião", "Xote", "Forró Pé-de-Serra"],
    musicas: [
      { id: "for-1", titulo: "Xote das Meninas", artista: "Luiz Gonzaga", album: "O Rei do Baião", duracaoSegundos: 214, nota: "9.7", classificacao: "Livre" },
      { id: "for-2", titulo: "Asa Branca", artista: "Luiz Gonzaga", album: "Asa Branca", duracaoSegundos: 198, nota: "9.9", classificacao: "Livre" },
      { id: "for-3", titulo: "Esperando na Janela", artista: "Gilberto Gil", album: "Eu Tu Eles", duracaoSegundos: 256, nota: "9.5", classificacao: "Livre" },
      { id: "for-4", titulo: "Xote da Alegria", artista: "Falamansa", album: "Deixa Entrar", duracaoSegundos: 237, nota: "9.3", classificacao: "Livre" },
      { id: "for-5", titulo: "Anunciação", artista: "Alceu Valença", album: "Anjo Avesso", duracaoSegundos: 229, nota: "9.7", classificacao: "Livre" },
    ],
  },
];

const formatDuration = (sec) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export function buildTrackObject(genreEntry, rawTrack, tempoAtualSegundos = 0) {
  return {
    id: rawTrack.id,
    titulo: rawTrack.titulo,
    artista: rawTrack.artista,
    album: rawTrack.album,
    capaUrl: createCoverArt(genreEntry.genero, genreEntry.cor, genreEntry.corB),
    classificacao: rawTrack.classificacao,
    notaClassificacao: rawTrack.nota,
    duracaoSegundos: rawTrack.duracaoSegundos,
    duracao: formatDuration(rawTrack.duracaoSegundos),
    tempoAtualSegundos,
    generoPrincipal: genreEntry.genero,
    corGenero: genreEntry.cor,
    subgeneros: genreEntry.subgeneros,
  };
}

export function getGenreEntry(genreName) {
  return (
    GENRES_CATALOG.find((g) => g.genero === genreName) || GENRES_CATALOG[0]
  );
}

/**
 * Monta as 4 opções numeradas do gênero atual, excluindo sempre a música que está tocando.
 */
export function buildTrackOptionsForGenre(
  genreName,
  playingTrackId,
  votesMap = {},
  offset = 0
) {
  const entry = getGenreEntry(genreName);
  const disponiveis = entry.musicas.filter((m) => m.id !== playingTrackId);
  if (!disponiveis.length) return [];

  const inicio = (offset * 4) % disponiveis.length;
  const selecionadas = [];
  for (let i = 0; i < Math.min(4, disponiveis.length); i += 1) {
    selecionadas.push(disponiveis[(inicio + i) % disponiveis.length]);
  }

  return selecionadas.map((m, idx) => ({
    ...buildTrackObject(entry, m, 0),
    numero: idx + 1,
    votos: votesMap[m.id] ?? 0,
  }));
}

/**
 * Gera os 2 blocos de 7 gêneros para a Tela 2 (opção 8 alterna entre blocos sem repetir).
 */
export function buildGenreSelectionPage(page = 0, genreVotesMap = {}) {
  const totalPages = Math.ceil(GENRES_CATALOG.length / 7);
  const normalizedPage = ((page % totalPages) + totalPages) % totalPages;
  const slice = GENRES_CATALOG.slice(normalizedPage * 7, normalizedPage * 7 + 7);

  return slice.map((entry, idx) => {
    const destaque = entry.musicas[0];
    return {
      numero: idx + 1,
      id: destaque.id,
      genero: entry.genero,
      cor: entry.cor,
      musica: destaque.titulo,
      artista: destaque.artista,
      album: destaque.album,
      votos: genreVotesMap[entry.genero] ?? (idx + 1) * 3,
      capaUrl: createCoverArt(entry.genero, entry.cor, entry.corB),
    };
  });
}

// Exports padrão para compatibilidade inicial
const rockEntry = GENRES_CATALOG[0];
export const NOW_PLAYING_MOCK = buildTrackObject(rockEntry, rockEntry.musicas[0], 104);
export const TRACK_OPTIONS_MOCK = buildTrackOptionsForGenre("ROCK", NOW_PLAYING_MOCK.id);
export const GENRE_SELECTION_SETS = [
  buildGenreSelectionPage(0),
  buildGenreSelectionPage(1),
];
export const VOTE_RESULT_MOCK = {
  generoEscolhido: "REGGAE",
  corGenero: "#22C55E",
  musicaEscolhida: "Is This Love",
  artista: "Bob Marley & The Wailers",
  votosVencedor: 24,
  totalVotos: 86,
  capaUrl: createCoverArt("REGGAE", "#22C55E", "#EAB308"),
};
