# Estágio 1: Build de produção da SPA React + Vite
FROM node:20-alpine AS build

WORKDIR /app

# Dependências copiadas primeiro para reutilizar cache em builds posteriores
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

# Dentro do Docker Compose, o Nginx faz proxy de /api -> backend:8000 (mesma origem, sem CORS)
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# Estágio 2: Nginx enxuto servindo os arquivos estáticos e o proxy reverso da API
FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
