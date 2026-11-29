FROM python:3.11-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY setup_models.py server.py ai.py test_ai.py ./
RUN python -m unittest test_ai.py
RUN python setup_models.py
EXPOSE 8765
CMD ["python", "server.py"]
