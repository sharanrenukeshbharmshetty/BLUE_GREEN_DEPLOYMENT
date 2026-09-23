FROM python:3.9-slim

WORKDIR /app

RUN pip install requests docker prometheus_client

COPY controller.py .

CMD ["python", "-u", "controller.py"]
