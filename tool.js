const http = require("http");
const OpenAI = require("openai").default;

const port = Number(process.env.PORT || 3000);
const apiKey = process.env.OPENAI_API_KEY;
const client = apiKey ? new OpenAI({ apiKey }) : null;

const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Agente de IA con voz</title>
    <style>
      :root { color-scheme: dark; }
      body {
        font-family: Arial, sans-serif;
        background: linear-gradient(135deg, #0f172a, #1d4ed8);
        color: #f8fafc;
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px;
      }
      .card {
        width: min(760px, 100%);
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 20px;
        padding: 24px;
        box-shadow: 0 20px 35px rgba(0,0,0,0.28);
      }
      h1 { margin-top: 0; }
      textarea {
        width: 100%;
        min-height: 120px;
        border-radius: 12px;
        border: 1px solid #334155;
        padding: 12px;
        font-size: 16px;
        margin-top: 12px;
        resize: vertical;
      }
      .actions {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin-top: 12px;
      }
      button {
        border: 0;
        border-radius: 999px;
        padding: 10px 16px;
        font-size: 15px;
        cursor: pointer;
        font-weight: 600;
      }
      button.primary { background: #38bdf8; color: #082f49; }
      button.secondary { background: #475569; color: white; }
      #status { margin-top: 12px; color: #cbd5e1; min-height: 24px; }
      .hint { color: #93c5fd; font-size: 14px; margin-top: 8px; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Agente de IA con voz</h1>
      <p>Habla o escribe tu mensaje y la IA responderá en voz.</p>
      <textarea id="prompt" placeholder="Escribe algo como: ¿Qué me recomiendas hacer hoy?"></textarea>
      <div class="actions">
        <button class="primary" id="sendBtn">Enviar</button>
        <button class="secondary" id="voiceBtn">Hablar</button>
      </div>
      <div id="status">Listo para escuchar.</div>
      <div class="hint">Necesitas permitir el micrófono en tu navegador.</div>
    </div>

    <script>
      const prompt = document.getElementById('prompt');
      const sendBtn = document.getElementById('sendBtn');
      const voiceBtn = document.getElementById('voiceBtn');
      const status = document.getElementById('status');

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      let recognition;
      let listening = false;

      if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.lang = 'es-ES';
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => {
          listening = true;
          voiceBtn.textContent = 'Escuchando...';
          status.textContent = 'Escuchando tu voz...';
        };

        recognition.onresult = async (event) => {
          const text = event.results[0][0].transcript;
          prompt.value = text;
          await sendMessage(text);
        };

        recognition.onerror = (event) => {
          status.textContent = 'No se pudo escuchar: ' + event.error;
          voiceBtn.textContent = 'Hablar';
        };

        recognition.onend = () => {
          listening = false;
          voiceBtn.textContent = 'Hablar';
        };
      } else {
        status.textContent = 'Tu navegador no soporta reconocimiento de voz.';
      }

      async function sendMessage(text) {
        const message = text?.trim();
        if (!message) return;

        status.textContent = 'Pensando...';
        sendBtn.disabled = true;
        voiceBtn.disabled = true;

        try {
          const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
          });

          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || 'Error en la respuesta');
          }

          status.textContent = 'Respuesta lista.';
          const utterance = new SpeechSynthesisUtterance(data.reply);
          utterance.lang = 'es-ES';
          window.speechSynthesis.speak(utterance);
        } catch (error) {
          status.textContent = error.message;
        } finally {
          sendBtn.disabled = false;
          voiceBtn.disabled = false;
        }
      }

      sendBtn.addEventListener('click', () => sendMessage(prompt.value));
      voiceBtn.addEventListener('click', () => {
        if (!recognition) return;
        if (listening) {
          recognition.stop();
        } else {
          recognition.start();
        }
      });
    </script>
  </body>
</html>`;

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error("El cuerpo de la solicitud no es JSON válido"));
      }
    });
    req.on("error", reject);
  });
}

async function getAssistantReply(message) {
  if (!client) {
    return `Hola. Estoy funcionando en modo demo. Configura OPENAI_API_KEY para respuestas reales. Tu mensaje fue: ${message}`;
  }

  const response = await client.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content: "Eres un asistente útil, amigable y conversacional. Responde en español, de forma breve y natural."
      },
      { role: "user", content: message }
    ]
  });

  return response.choices?.[0]?.message?.content || "No pude generar una respuesta.";
}

function createServer() {
  return http.createServer(async (req, res) => {
    if (req.url === "/" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    if (req.url === "/api/chat" && req.method === "POST") {
      try {
        const { message } = await readBody(req);
        if (typeof message !== "string" || !message.trim()) {
          sendJson(res, 400, { error: "Debes enviar un mensaje válido." });
          return;
        }

        const reply = await getAssistantReply(message);
        sendJson(res, 200, { reply });
      } catch (error) {
        sendJson(res, 500, { error: error.message || "Error al procesar la solicitud" });
      }
      return;
    }

    if (req.url === "/health" && req.method === "GET") {
      sendJson(res, 200, { ok: true });
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "No encontrado" }));
  });
}

function listenWithFallback(server, currentPort, attempt = 1) {
  server.once("error", (error) => {
    if (error.code === "EADDRINUSE" && attempt < 10) {
      const nextPort = currentPort + 1;
      console.log(`Puerto ${currentPort} ocupado. Intentando ${nextPort}...`);
      listenWithFallback(server, nextPort, attempt + 1);
      return;
    }

    console.error(error);
    process.exit(1);
  });

  server.listen(currentPort, () => {
    console.log(`Servidor listo en http://localhost:${currentPort}`);
    if (!apiKey) {
      console.log("Define OPENAI_API_KEY para que la IA responda.");
    }
  });
}

const server = createServer();
listenWithFallback(server, port);