# Tópicos MQTT

Este projeto utiliza MQTT para comunicação em tempo real entre sensores, gateways, broker Mosquitto e backend.

## Broker

Broker utilizado: Eclipse Mosquitto

Porta MQTT: 1883

## Estrutura dos tópicos

Os tópicos seguem a estrutura:

campus/parking/sectors/{sectorId}/spots/{spotId}/events

e

campus/parking/sectors/{sectorId}/gateway/status

## Eventos de vaga

Tópico:

campus/parking/sectors/<sectorId>/spots/<spotId>/events

Exemplos:

campus/parking/sectors/A/spots/A-01/events
campus/parking/sectors/B/spots/B-15/events
campus/parking/sectors/C/spots/C-30/events

## Payload de evento de vaga

Exemplo:

{
  "eventId": "uuid",
  "ts": "2026-04-29T10:15:30.000Z",
  "sectorId": "A",
  "spotId": "A-07",
  "state": "OCCUPIED",
  "source": "sensor"
}

## Estados possíveis

FREE: vaga livre

OCCUPIED: vaga ocupada

## Status dos gateways

Tópico:

campus/parking/sectors/<sectorId>/gateway/status

Exemplos:

campus/parking/sectors/A/gateway/status
campus/parking/sectors/B/gateway/status
campus/parking/sectors/C/gateway/status

## QoS

Foi utilizado QoS 1 para os eventos principais.

Essa escolha garante que a mensagem seja entregue pelo menos uma vez, o que é adequado para eventos de estacionamento e atualização de estado.

## Idempotência

O backend trata os eventos de forma idempotente usando o campo eventId.

Se um evento com o mesmo eventId chegar novamente, ele é ignorado e não é duplicado no banco.

## Fluxo MQTT

Sensores simulados publicam eventos de vaga.

Gateways publicam status dos setores.

O Mosquitto recebe as mensagens.

O backend assina os tópicos MQTT, processa os eventos, atualiza o banco e disponibiliza os dados via API HTTP.
