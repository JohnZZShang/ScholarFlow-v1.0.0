FROM mcr.microsoft.com/devcontainers/javascript-node:24-bookworm

# Python is needed by the "数据展示" module (matplotlib / seaborn sandbox).
RUN apt-get update \
    && export DEBIAN_FRONTEND=noninteractive \
    && apt-get install -y --no-install-recommends \
        python3 \
        python3-venv \
        python3-pip \
        curl \
        ca-certificates \
        util-linux \
    && rm -rf /var/lib/apt/lists/*

# Keep the plotting stack in its own venv and put it first on PATH so the
# server's `python3` lookup resolves to an interpreter with the packages.
RUN python3 -m venv /opt/scholarflow-venv \
    && /opt/scholarflow-venv/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/scholarflow-venv/bin/pip install --no-cache-dir \
        pandas numpy matplotlib seaborn

ENV PATH="/opt/scholarflow-venv/bin:${PATH}"
