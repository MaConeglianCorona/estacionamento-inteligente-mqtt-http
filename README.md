# Estacionamento Inteligente com MQTT + HTTP + IA

MVP de estacionamento inteligente para campus com 3 setores, 90 vagas, comunicação MQTT, API HTTP REST e banco de dados SQLite.

A IA será integrada posteriormente. Neste MVP, a lógica de recomendação é baseada em regras operacionais.

## Objetivo

Implementar um sistema capaz de:

- Simular 90 sensores, sendo 1 sensor por vaga
- Simular 3 gateways, sendo 1 gateway por setor
- Publicar eventos em tempo real usando MQTT
- Consumir os eventos no backend
- Persistir estado atual, histórico, incidentes e recomendações em banco de dados
- Expor uma API HTTP REST para consultas e relatórios
- Detectar inconsistências nos sensores
- Recomendar outro setor quando um setor estiver lotado

## Layout do estacionamento

O estacionamento possui 3 setores:

- Setor A: A-01 até A-30
- Setor B: B-01 até B-30
- Setor C: C-01 até C-30

Total: 90 vagas.

## Arquitetura

Fluxo principal:

```text
Simulador Node.js → MQTT → Mosquitto → Backend Node.js → SQLite → API HTTP REST
```

O simulador publica eventos MQTT representando sensores de vagas e status dos gateways.

O Mosquitto atua como broker MQTT.

O backend assina os tópicos MQTT, processa os eventos, salva no banco e disponibiliza dados via HTTP.

## Tecnologias utilizadas

- Node.js
- Express
- MQTT.js
- Eclipse Mosquitto
- SQLite
- Docker Compose
- UUID

## Banco de dados

O projeto utiliza SQLite e cria as seguintes tabelas:

- `spots`
- `spot_events`
- `sector_snapshots`
- `incidents`
- `recommendations_log`

## Tópicos MQTT

Eventos de vaga:

```text
campus/parking/sectors/<sectorId>/spots/<spotId>/events
```

Status de gateway:

```text
campus/parking/sectors/<sectorId>/gateway/status
```

Exemplo de payload de evento:

```json
{
  "eventId": "uuid",
  "ts": "2026-04-29T10:15:30.000Z",
  "sectorId": "A",
  "spotId": "A-07",
  "state": "OCCUPIED",
  "source": "sensor"
}
```

## API HTTP REST

Endpoints principais:

```text
GET /api/v1/map
GET /api/v1/sectors
GET /api/v1/sectors/:sectorId/spots
GET /api/v1/sectors/:sectorId/free-spots?limit=10
GET /api/v1/reports/turnover?sectorId=A&from=...&to=...
GET /api/v1/incidents?status=open
GET /api/v1/recommendation?fromSector=A
```

## Regras implementadas

### Idempotência

O backend não duplica eventos no banco, pois usa `eventId` como identificador único.

Se um evento MQTT chegar repetido, ele é ignorado e não é salvo novamente.

### Atualização de estado

A cada evento recebido, o backend:

1. Salva o evento histórico em `spot_events`
2. Atualiza o estado atual da vaga em `spots`
3. Gera snapshot do setor em `sector_snapshots`
4. Verifica possíveis incidentes
5. Permite recomendação via API

### Detecção de incidentes

O sistema detecta:

- `STUCK_OCCUPIED`
- `STUCK_FREE`
- `FLAPPING`

Os incidentes são registrados na tabela `incidents` e podem ser consultados por HTTP.

Endpoint:

```text
GET /api/v1/incidents?status=open
```

### Recomendação de setor

Quando um setor atinge ocupação maior ou igual a 90%, a API recomenda outro setor com mais vagas livres.

Endpoint:

```text
GET /api/v1/recommendation?fromSector=A
```

Exemplo de resposta:

```json
{
  "fromSector": "A",
  "recommendedSector": "C",
  "reason": "Setor A está com 100% de ocupação; Setor C possui 20 vagas livres",
  "ts": "2026-05-05T23:49:34.538Z"
}
```

## Como executar

### 1. Instalar dependências

```bash
npm install
```

### 2. Subir o broker Mosquitto

```bash
docker compose up -d
```

### 3. Rodar o backend

```bash
npm run backend
```

A API roda na porta `3000`.

### 4. Rodar o simulador com API de falhas

Em outro terminal:

```bash
npm run simulator:api
```

O simulador publica eventos MQTT e expõe a API de falhas na porta `4000`.

## Como demonstrar

### Ver setores atualizando

```bash
curl http://localhost:3000/api/v1/sectors
```

### Ver mapa completo

```bash
curl http://localhost:3000/api/v1/map
```

### Consultar vagas de um setor

```bash
curl http://localhost:3000/api/v1/sectors/A/spots
```

### Consultar vagas livres de um setor

```bash
curl "http://localhost:3000/api/v1/sectors/A/free-spots?limit=10"
```

### Injetar falha em uma vaga

```bash
curl -X POST http://localhost:4000/simulator/failures \
  -H "Content-Type: application/json" \
  -d '{"spotId":"A-07","type":"flapping"}'
```

Depois consultar incidentes:

```bash
curl "http://localhost:3000/api/v1/incidents?status=open"
```

### Lotar setor A para gerar recomendação

```bash
curl -X POST http://localhost:4000/simulator/sectors/A/fill \
  -H "Content-Type: application/json" \
  -d '{"occupiedCount":28}'
```

Depois consultar recomendação:

```bash
curl "http://localhost:3000/api/v1/recommendation?fromSector=A"
```

## Documentação complementar

- `docs/topicos-mqtt.md`
- `docs/api.md`

## Checklist da demonstração

Na demonstração, é possível mostrar:

- Mosquitto rodando
- Backend conectado ao MQTT
- Simulador gerando eventos MQTT
- `/api/v1/map` atualizando
- `/api/v1/sectors` atualizando
- Injeção de falha em uma vaga
- Incidente aparecendo em `/api/v1/incidents`
- Setor sendo lotado artificialmente
- Recomendação aparecendo em `/api/v1/recommendation`

## Conclusão

O projeto implementa um MVP funcional de estacionamento inteligente com MQTT, HTTP REST e banco de dados.

Ele simula sensores e gateways, processa eventos em tempo real, armazena histórico, detecta inconsistências e gera recomendações de setor quando uma área está lotada.