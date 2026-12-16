const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 10000;

// 1. Servidor HTTP para pings do Cron-job.org e Health Checks do Render
const server = http.createServer((req, res) => {
  // Responde 'OK' para qualquer requisição HTTP GET na raiz ou em /health
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('OK'); 
});

// 2. Acopla o servidor WebSocket ao mesmo servidor HTTP
const wss = new WebSocketServer({ server });

console.log(`Servidor de sinalização WebRTC rodando na porta ${PORT}`);

wss.on('connection', (ws) => {
  console.log('Novo cliente WebSocket conectado!');

  ws.on('message', (message) => {
    // Lógica de sinalização SDP / ICE Candidates
    console.log('Mensagem de sinalização recebida:', message.toString());
  });

  ws.on('close', () => {
    console.log('Cliente desconectado.');
  });
});

// Inicia o servidor HTTP na porta definida pelo Render
server.listen(PORT);