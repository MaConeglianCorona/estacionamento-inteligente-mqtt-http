const mqtt = require("mqtt");
const { ingestSpotEvent } = require("./parkingService");

const brokerUrl = process.env.MQTT_URL || "mqtt://localhost:1883";

function startMqttClient() {
  const client = mqtt.connect(brokerUrl, {
    clientId: "parking-backend",
    clean: true,
    reconnectPeriod: 2000
  });

  client.on("connect", () => {
    console.log(`Backend conectado ao broker MQTT: ${brokerUrl}`);

    client.subscribe("campus/parking/sectors/+/spots/+/events", { qos: 1 }, (error) => {
      if (error) {
        console.error("Erro ao assinar eventos de vagas:", error.message);
        return;
      }

      console.log("Assinando eventos de vagas MQTT.");
    });

    client.subscribe("campus/parking/sectors/+/gateway/status", { qos: 1 }, (error) => {
      if (error) {
        console.error("Erro ao assinar status dos gateways:", error.message);
        return;
      }

      console.log("Assinando status dos gateways MQTT.");
    });
  });

  client.on("message", async (topic, message) => {
    try {
      const payloadText = message.toString();

      if (topic.includes("/gateway/status")) {
        console.log(`Status de gateway recebido em ${topic}: ${payloadText}`);
        return;
      }

      const event = JSON.parse(payloadText);

      const result = await ingestSpotEvent(event);

      if (result.inserted) {
        console.log(`Evento ingerido: ${event.spotId} -> ${event.state}`);
      } else {
        console.log(`Evento duplicado ignorado: ${event.eventId}`);
      }
    } catch (error) {
      console.error("Erro ao processar mensagem MQTT:", error.message);
    }
  });

  client.on("error", (error) => {
    console.error("Erro no cliente MQTT do backend:", error.message);
  });

  return client;
}

module.exports = {
  startMqttClient
};
