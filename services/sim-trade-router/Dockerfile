FROM python:3.11-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN addgroup --system app && adduser --system --group app
USER app
EXPOSE 8015
HEALTHCHECK --interval=30s --timeout=10s --retries=3 CMD curl -f http://localhost:8015/health || exit 1
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8015"]
