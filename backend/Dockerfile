# Estágio 1: Instalação isolada das dependências Python (aproveitamento de cache de camadas)
FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /build

# Dependências mudam menos que o código -> camada cacheada no OverlayFS
COPY requirements.txt ./
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --upgrade pip \
    && /opt/venv/bin/pip install -r requirements.txt

# Estágio 2: Imagem final enxuta com usuário não-root (1 processo por contêiner)
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

RUN addgroup --system --gid 1001 appgroup \
    && adduser --system --uid 1001 --ingroup appgroup appuser

COPY --from=builder /opt/venv /opt/venv
COPY app ./app
COPY data/datasetFiltrado.csv ./data/datasetFiltrado.csv

RUN chown -R appuser:appgroup /app

USER 1001:1001

EXPOSE 8000

ENTRYPOINT ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
