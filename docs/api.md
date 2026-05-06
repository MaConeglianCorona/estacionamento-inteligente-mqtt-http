# API HTTP REST

A API HTTP REST permite consultar o estado atual do estacionamento, relatórios, incidentes e recomendações.

## URL base

http://localhost:3000

No Codespaces, a URL será a porta 3000 exposta pelo ambiente.

## Endpoints principais

### Status da API

GET /

Retorna informações gerais da API e lista de endpoints disponíveis.

### Mapa atual

GET /api/v1/map

Retorna os setores A, B e C, suas vagas e o estado atual de cada vaga.

### Disponibilidade por setor

GET /api/v1/sectors

Retorna, para cada setor:

- totalSpots
- occupiedCount
- freeCount
- occupancyRate
- lastUpdateTs

### Vagas de um setor

GET /api/v1/sectors/:sectorId/spots

Exemplo:

GET /api/v1/sectors/A/spots

Retorna todas as vagas do setor informado.

### Vagas livres de um setor

GET /api/v1/sectors/:sectorId/free-spots?limit=10

Exemplo:

GET /api/v1/sectors/A/free-spots?limit=10

Retorna até 10 vagas livres do setor informado.

### Relatório de rotatividade

GET /api/v1/reports/turnover?sectorId=A&from=...&to=...

Exemplo:

GET /api/v1/reports/turnover?sectorId=A

A rotatividade é calculada contando as transições para o estado OCCUPIED no período consultado.

### Incidentes

GET /api/v1/incidents?status=open

Retorna os incidentes registrados no banco.

Tipos de incidente:

- STUCK_OCCUPIED
- STUCK_FREE
- FLAPPING

### Recomendação de setor

GET /api/v1/recommendation?fromSector=A

Quando o setor informado está com ocupação maior ou igual a 90%, a API recomenda outro setor com mais vagas livres.

Exemplo de resposta:

{
  "fromSector": "A",
  "recommendedSector": "C",
  "reason": "Setor A está com 100% de ocupação; Setor C possui 20 vagas livres",
  "ts": "2026-05-05T23:49:34.538Z"
}

## Endpoints do simulador

A API do simulador roda na porta 4000.

### Listar falhas ativas

GET /simulator/failures

### Injetar falha

POST /simulator/failures

Body:

{
  "spotId": "A-07",
  "type": "flapping"
}

Tipos aceitos:

- stuck_occupied
- stuck_free
- flapping

### Remover falha

DELETE /simulator/failures/A-07

### Lotar setor para teste de recomendação

POST /simulator/sectors/A/fill

Body:

{
  "occupiedCount": 28
}

Esse endpoint força o setor A a ficar com ocupação maior ou igual a 90%, permitindo testar a recomendação.
