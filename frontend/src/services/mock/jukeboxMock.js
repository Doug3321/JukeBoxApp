/**
 * Dados estáticos iniciais para construção visual das Telas 1, 2 e 3 da JukeBox.
 * Serão substituídos pela API REST / YouTube Music Adapter na próxima etapa.
 */

const createCoverArt = (title, accentA, accentB) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${accentA}" />
          <stop offset="100%" stop-color="${accentB}" />
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stop-color="rgba(255,255,255,0.28)" />
          <stop offset="100%" stop-color="rgba(8,11,18,0.85)" />
        </radialGradient>
      </defs>
      <rect width="400" height="400" fill="#080b12" />
      <rect width="400" height="400" fill="url(#bg)" opacity="0.82" />
      <rect width="400" height="400" fill="url(#glow)" />
      <circle cx="200" cy="185" r="108" fill="#090d16" stroke="rgba(255,255,255,0.22)" stroke-width="4" />
      <circle cx="200" cy="185" r="82" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2" />
      <circle cx="200" cy="185" r="56" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2" />
      <circle cx="200" cy="185" r="32" fill="${accentA}" />
      <circle cx="200" cy="185" r="9" fill="#080b12" />
      <text x="200" y="346" text-anchor="middle" fill="#f8fafc" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="800" letter-spacing="2">${title}</text>
    </svg>
  `)}`;

export const NOW_PLAYING_MOCK = {
  id: "trk-rock-00",
  titulo: "Zóio de Lula",
  artista: "Charlie Brown Jr.",
  album: "Preço Curto... Prazo Longo",
  capaUrl: createCoverArt("ROCK EDITION", "#00B0FF", "#00E676"),
  classificacao: "Livre",
  notaClassificacao: "9.4",
  popularidade: 91,
  duracaoSegundos: 252, // 04:12
  tempoAtualSegundos: 104, // 01:44
  generoPrincipal: "ROCK",
  subgeneros: ["Skate Punk", "Rock Alternativo", "Rock Nacional"],
};

export const TRACK_OPTIONS_MOCK = [
  {
    numero: 1,
    id: "trk-rock-01",
    artista: "Charlie Brown Jr.",
    titulo: "Tamo Aí na Atividade",
    album: "Tamo Aí na Atividade",
    duracao: "03:38",
    votos: 18,
    maisVotada: true,
  },
  {
    numero: 2,
    id: "trk-rock-02",
    artista: "Legião Urbana",
    titulo: "Tempo Perdido",
    album: "Dois",
    duracao: "05:02",
    votos: 14,
    maisVotada: false,
  },
  {
    numero: 3,
    id: "trk-rock-03",
    artista: "Linkin Park",
    titulo: "In The End",
    album: "Hybrid Theory",
    duracao: "03:36",
    votos: 11,
    maisVotada: false,
  },
  {
    numero: 4,
    id: "trk-rock-04",
    artista: "Red Hot Chili Peppers",
    titulo: "Californication",
    album: "Californication",
    duracao: "05:29",
    votos: 7,
    maisVotada: false,
  },
];

export const GENRE_SELECTION_SETS = [
  [
    {
      numero: 1,
      genero: "REGGAE",
      cor: "#22C55E",
      musica: "Is This Love",
      artista: "Bob Marley & The Wailers",
      votos: 24,
      capaUrl: createCoverArt("REGGAE", "#16A34A", "#EAB308"),
    },
    {
      numero: 2,
      genero: "RAP",
      cor: "#F59E0B",
      musica: "Negro Drama",
      artista: "Racionais MC's",
      votos: 31,
      capaUrl: createCoverArt("RAP", "#F59E0B", "#EF4444"),
    },
    {
      numero: 3,
      genero: "HIP HOP",
      cor: "#A855F7",
      musica: "HUMBLE.",
      artista: "Kendrick Lamar",
      votos: 27,
      capaUrl: createCoverArt("HIP HOP", "#9333EA", "#00B0FF"),
    },
    {
      numero: 4,
      genero: "ROCK",
      cor: "#00B0FF",
      musica: "Tamo Aí na Atividade",
      artista: "Charlie Brown Jr.",
      votos: 39,
      capaUrl: createCoverArt("ROCK", "#00B0FF", "#2563EB"),
    },
    {
      numero: 5,
      genero: "METAL",
      cor: "#EF4444",
      musica: "Enter Sandman",
      artista: "Metallica",
      votos: 22,
      capaUrl: createCoverArt("METAL", "#DC2626", "#1E293B"),
    },
    {
      numero: 6,
      genero: "FUNK",
      cor: "#EC4899",
      musica: "Baile de Favela",
      artista: "MC João",
      votos: 29,
      capaUrl: createCoverArt("FUNK", "#EC4899", "#F97316"),
    },
    {
      numero: 7,
      genero: "CLÁSSICA",
      cor: "#38BDF8",
      musica: "Nocturne Op. 9 No. 2",
      artista: "Frédéric Chopin",
      votos: 15,
      capaUrl: createCoverArt("CLÁSSICA", "#38BDF8", "#6366F1"),
    },
  ],
  [
    {
      numero: 1,
      genero: "MPB",
      cor: "#10B981",
      musica: "Construção",
      artista: "Chico Buarque",
      votos: 21,
      capaUrl: createCoverArt("MPB", "#10B981", "#0EA5E9"),
    },
    {
      numero: 2,
      genero: "ELETRÔNICA",
      cor: "#06B6D4",
      musica: "One More Time",
      artista: "Daft Punk",
      votos: 33,
      capaUrl: createCoverArt("ELETRÔNICA", "#06B6D4", "#8B5CF6"),
    },
    {
      numero: 3,
      genero: "POP",
      cor: "#F43F5E",
      musica: "Blinding Lights",
      artista: "The Weeknd",
      votos: 36,
      capaUrl: createCoverArt("POP", "#F43F5E", "#F59E0B"),
    },
    {
      numero: 4,
      genero: "SERTANEJO",
      cor: "#D97706",
      musica: "Evidências",
      artista: "Chitãozinho & Xororó",
      votos: 42,
      capaUrl: createCoverArt("SERTANEJO", "#D97706", "#B45309"),
    },
    {
      numero: 5,
      genero: "JAZZ",
      cor: "#6366F1",
      musica: "Blue Train",
      artista: "John Coltrane",
      votos: 19,
      capaUrl: createCoverArt("JAZZ", "#6366F1", "#0EA5E9"),
    },
    {
      numero: 6,
      genero: "SAMBA",
      cor: "#EAB308",
      musica: "Deixa a Vida Me Levar",
      artista: "Zeca Pagodinho",
      votos: 28,
      capaUrl: createCoverArt("SAMBA", "#EAB308", "#16A34A"),
    },
    {
      numero: 7,
      genero: "FORRÓ",
      cor: "#F97316",
      musica: "Xote das Meninas",
      artista: "Luiz Gonzaga",
      votos: 26,
      capaUrl: createCoverArt("FORRÓ", "#F97316", "#EF4444"),
    },
  ],
];

export const VOTE_RESULT_MOCK = {
  generoEscolhido: "REGGAE",
  corGenero: "#22C55E",
  musicaEscolhida: "Is This Love",
  artista: "Bob Marley & The Wailers",
  album: "Kaya",
  votosVencedor: 24,
  totalVotos: 86,
  capaUrl: createCoverArt("REGGAE", "#16A34A", "#EAB308"),
};
