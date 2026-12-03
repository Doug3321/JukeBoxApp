# 🎵 JukeBoxApp

> **DCA3603 — Engenharia de Software (UFRN · 2026.2)** · **Grupo 7**

Aplicação web full-stack de **JukeBox interativa ao vivo**: a tela principal (TV/PC) reproduz as músicas oficiais sincronizadas em tempo real enquanto o público escaneia um **QR Code** e vota pelo celular, sem precisar instalar nenhum aplicativo.

---

## ✨ Fluxo das 5 Telas

1. **Tela 2 — Escolha de Gênero *(tela inicial)***
   - Sorteia **7 gêneros do banco MySQL** (sempre **4 clássicos/fortes** + **3 secundários**) com uma música destaque de cada, opção **`8 — Mais Gêneros`**, QR Code no cabeçalho e cronômetro regressivo de **20 segundos** (encerra antes se todos os celulares conectados votarem; desempate aleatório em empate ou zero votos).
2. **Tela 3 — Resultado da Votação**
   - Exibe o gênero e a música vencedora por **5 segundos** enquanto **pré-carrega** o `video_id`, a capa do álbum na API (`ytmusicapi`) e o buffer no YouTube Player (`cueVideoById`).
3. **Tela 1 — Player Principal (TV/PC)**
   - Disco de vinil girando com a capa no centro, gênero principal em destaque, metadados, barra de progresso sincronizada no **segundo exato** (estilo rádio ao vivo para novos PCs ou `F5`), QR Code à direita, opções **`1`–`4`** do mesmo gênero (nunca repetindo a música atual), **`5 — Mais Músicas do Gênero`**, **`6 — Mudar Gênero`** e acesso às configurações de ADM no rodapé.
4. **Tela 4 — Dashboard Administrativo (ADM)**
   - Gráficos analíticos (Recharts) e **CRUD completo** sobre o catálogo musical no MySQL, protegido por autenticação JWT + RBAC (`role: "admin"`).
5. **Tela 5 — Votação Exclusiva para Celulares (`/votar`)**
   - Detecção automática de dispositivo: celulares abrem diretamente a interface mobile em tela cheia (**zero scroll `100dvh`**), com cards horizontais retangulares e sem exibir a música tocando agora.
   - **1 voto por rodada** por dispositivo, **botão `✕`** direto na opção escolhida para **desistir do voto**, e deduplicação por `device_id` no WebSocket (sem usuários fantasmas ao sair e voltar no navegador).
   - Computadores que acessarem `/votar` recebem aviso de acesso exclusivo mobile com QR Code.

---

## 🐳 Arquitetura Conteinerizada

O sistema é orquestrado pelo [`docker-compose.yml`](./docker-compose.yml) com **3 contêineres isolados** (1 processo por contêiner) em rede interna (`jukebox_net`):

| Contêiner | Imagem / Stack | Porta | Responsabilidade |
|---|---|---|---|
| **`jukebox-db`** | `mysql:8.0` + volume `jukebox_mysql_data` | `3307:3306` | Banco relacional persistente com carga automática de **89.738 músicas**, **114 gêneros**, **29.859 artistas** e **46.591 álbuns** ([`jukebox_backup.sql`](./backend/data/jukebox_backup.sql)) |
| **`jukebox-backend`** | `python:3.12-slim` (multi-stage, usuário não-root `uid=1001`) | `8000:8000` | API REST FastAPI, JWT + `bcrypt` + RBAC, busca `ytmusicapi` com score de relevância + cache TTL, WebSocket Observer (`/api/jukebox/ws`) |
| **`jukebox-frontend`** | `node:20-alpine` → `nginx:1.27-alpine` (multi-stage, `~75 MB`) | `8080:80` | Entrega da SPA React (100% `.js`) e **proxy reverso** de `/api/` e WebSocket para o backend na mesma origem (sem CORS) |

---

## 🚀 Como Executar

### 1. Subir tudo com Docker (recomendado)
Pré-requisito: apenas **Docker** (Docker Desktop no Windows/Mac ou Docker Engine no Linux).

```bash
git clone https://github.com/Doug3321/JukeBoxApp.git
cd JukeBoxApp
docker compose up --build -d
```

- **Aplicação completa (TV + Mobile):** http://localhost:8080
- **Documentação interativa da API (Swagger):** http://localhost:8000/docs
- **Healthcheck:** http://localhost:8000/health

Para desligar preservando o banco no volume Docker (`jukebox_mysql_data`):
```bash
docker compose down
```

### 2. Expor para celulares na sala (Cloudflare Quick Tunnel — gratuito e sem conta)
Com os contêineres rodando, abra um túnel HTTPS apontando para o Nginx:

```bash
cloudflared tunnel --url http://127.0.0.1:8080
```
*(Ou via Docker, sem instalar nada: `docker run --rm --network jukeboxapp_jukebox_net cloudflare/cloudflared:latest tunnel --url http://jukebox-frontend:80`)*

Abra o link `https://<aleatorio>.trycloudflare.com` no navegador do PC — o **QR Code** das Telas 1 e 2 apontará automaticamente para `/votar` nesse domínio público, funcionando no 4G/5G ou Wi-Fi.

### 3. Modo Desenvolvimento Local (sem rebuild de contêiner)
```bash
# Back-End (com fonte CSV ou MySQL via backend/.env)
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Front-End (em outro terminal)
cd frontend
npm install
npm run start
```

---

## 🔐 Autenticação, Autorização (RBAC) e Regras de Voto

- **JWT HS256 (`Authorization: Bearer <token>`)** com claims obrigatórias `sub`, `role` e `exp` (`JWT_SECRET >= 32` bytes via variável de ambiente) e hash de senhas com **`bcrypt`**.
- **Visitantes / Celulares (`role: "user"`):** recebem token automático via `POST /api/auth/guest` (validade 60 min + renovação automática). Votam democraticamente e recebem **`403 Forbidden`** em rotas administrativas.
- **Administrador (`role: "admin"`):**
  - Credenciais padrão de demonstração: login **`juke3321`** · senha **`3321`** (configuráveis via `ADMIN_LOGIN` e `ADMIN_PASSWORD`).
  - Qualquer clique de voto diretamente no **PC/TV** exige autenticação de Administrador.
  - **Voto absoluto do Admin (validado no servidor via JWT):** na Tela 1 troca a música tocando instantaneamente; na Tela 2 define o gênero vencedor com maioria absoluta; além de liberar o **Dashboard CRUD** (Tela 4).

### Principais Endpoints

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `POST` | `/api/auth/login` | Público | Autentica usuário/ADM e retorna JWT Bearer |
| `POST` | `/api/auth/guest` | Público | Cria sessão visitante (`role: "user"`) para celulares |
| `GET` | `/api/auth/me` | Autenticado (`401`) | Retorna identidade e papel do token atual |
| `GET` | `/api/jukebox/state` | Opcional | Estado atual (tela ativa, faixa, segundo exato, opções, voto do usuário) |
| `POST` | `/api/jukebox/tracks/{id}/vote` | Autenticado | Registra voto em música (ou troca instantânea se `admin`) |
| `POST` | `/api/jukebox/player/more-tracks/vote` | Autenticado | Vota na opção `5 — Mais Músicas do Gênero` |
| `POST` | `/api/jukebox/player/change-genre/vote` | Autenticado | Vota na opção `6 — Mudar Gênero` |
| `DELETE` | `/api/jukebox/player/vote` | Autenticado | Desiste do voto na Tela 1 |
| `POST` | `/api/jukebox/genres/vote` | Autenticado | Vota em um gênero na Tela 2 (voto absoluto se `admin`) |
| `POST` | `/api/jukebox/genres/more/vote` | Autenticado | Vota na opção `8 — Mais Gêneros` |
| `DELETE` | `/api/jukebox/genres/vote` | Autenticado | Desiste do voto na Tela 2 |
| `POST` | `/api/jukebox/genres/open` · `/next-page` | Admin (`403`) | Controle direto de troca/paginação de gêneros pelo PC |
| `WS` | `/api/jukebox/ws?client=tv\|mobile&device_id=...` | Tempo Real | Canal WebSocket Observer com deduplicação por dispositivo |
| `*` | `/api/dashboard/*` | Admin (`403`) | Estatísticas agregadas e CRUD completo do catálogo MySQL |

---

## 🧩 Princípios SOLID e Padrões de Projeto (GoF)

| Padrão / Princípio | Onde está aplicado | Por que existe no projeto |
|---|---|---|
| **Adapter (GoF)** | [`backend/app/adapters/`](./backend/app/adapters/) (`MusicProviderAdapter` → `YouTubeMusicAdapter`) | Isola a biblioteca externa `ytmusicapi`, encapsula cache TTL e pontuação de relevância (`pontuar_candidato_youtube`), permitindo trocar o provedor sem tocar nas regras de negócio |
| **Observer (GoF)** | [`backend/app/observers/jukebox_observer.py`](./backend/app/observers/jukebox_observer.py) (`JukeboxEventHub`, `JukeboxObserver`, `WebSocketClientObserver`) | Mantém TV e celulares sincronizados em tempo real via WebSocket sem acoplar o serviço de votação à camada de transporte |
| **Repository + DIP (SOLID)** | [`backend/app/repositories/`](./backend/app/repositories/) (`MusicaRepository` → `MySQLMusicaRepository` / `CsvMusicaRepository`) | Serviços dependem de abstrações, permitindo rodar com MySQL 8.0 no Docker ou CSV/memória em testes isolados |
| **Factory Method** | [`backend/app/repositories/__init__.py`](./backend/app/repositories/__init__.py) (`get_musica_repository`) | Seleciona a implementação concreta de persistência via `DATA_SOURCE` (`mysql` ou `csv`) |
| **SRP (SOLID)** | Separação em `controllers/`, `services/`, `repositories/`, `adapters/`, `observers/`, `security/`, `schemas/` e `frontend/src/{views,services,customs}/` | Cada módulo tem responsabilidade única, favorecendo manutenção e testabilidade |

---

## 📁 Estrutura do Repositório

```text
JukeBoxApp/
├── docker-compose.yml             # Orquestração MySQL 8.0 + Backend + Frontend Nginx
├── backend/
│   ├── Dockerfile                 # Multi-stage Python 3.12-slim (não-root)
│   ├── requirements.txt
│   ├── data/
│   │   ├── jukebox_backup.sql     # Carga inicial MySQL (UTF-8, 89.738 músicas)
│   │   └── datasetFiltrado.csv    # Dataset alternativo para execução/testes locais
│   └── app/
│       ├── main.py
│       ├── adapters/              # Padrão Adapter (YouTube Music + score de relevância)
│       ├── controllers/           # Rotas REST e WebSocket (/auth, /jukebox, /dashboard)
│       ├── core/                  # Configurações e validação de variáveis (.env)
│       ├── database/              # Conexão SQLAlchemy + PyMySQL
│       ├── entities/              # Entidades de domínio (Musica, Album, Artista, Genero, Usuario)
│       ├── observers/             # Padrão Observer (JukeboxEventHub + WebSocket)
│       ├── repositories/          # Padrão Repository (MySQL, CSV, Usuários)
│       ├── schemas/               # DTOs Pydantic
│       ├── security/              # JWT HS256, bcrypt, auth_middleware (401), admin_middleware (403)
│       └── services/              # Regras de negócio (JukeboxService, AuthService, DashboardService)
└── frontend/
    ├── Dockerfile                 # Multi-stage Node 20 -> Nginx 1.27 Alpine
    ├── nginx.conf                 # SPA fallback + proxy reverso /api/ e WebSocket
    ├── public/favicon.svg
    └── src/                       # 100% arquivos .js (React + Vite)
        ├── App.js
        ├── views/                 # As 5 telas + AdminLoginModal
        ├── services/              # BaseService (Axios), authService, jukeboxService, dashboardService
        └── customs/               # YouTubeAudioPlayer, QrCodeBox, deviceDetection, hooks e estilos
```
