# 🎵 JukeBoxApp

Projeto desenvolvido para a disciplina **DCA3603 — Engenharia de Software (UFRN · 2026.2)**.

Uma **JukeBox interativa ao vivo**: a tela principal (PC/TV) exibe e reproduz as músicas sincronizadas em tempo real enquanto o público escaneia o **QR Code** e vota pelo celular (com opção de desistir do voto). O sistema também conta com login administrativo (JWT + RBAC) com voto absoluto e Dashboard CRUD completo.

## 🚀 Como rodar (baixar e pronto)

O projeto é 100% conteinerizado com Docker (**MySQL 8.0 + FastAPI + React/Nginx**). Só precisa ter o **Docker** instalado e rodar:

```bash
git clone https://github.com/Doug3321/JukeBoxApp.git
cd JukeBoxApp
docker compose up --build -d
```

Pronto! O banco com as músicas já sobe carregado automaticamente:
- **JukeBox:** http://localhost:8080
- **API (Swagger):** http://localhost:8000/docs

*(Opcional — para liberar votação em celulares no 4G/Wi-Fi via QR Code: `cloudflared tunnel --url http://127.0.0.1:8080`)*

## 👥 Integrantes (Grupo 7)

- **Douglas Gabriel**
- **Alexandre Lyra**
- **Mateus Anselmo**
- **Hélio Arruda**
