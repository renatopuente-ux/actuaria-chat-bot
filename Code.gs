/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║   ACTUARIA GOOGLE CHAT BOT — Auto-responder con Claude AI   ║
 * ║   Versión: 1.0.0                                            ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * CONFIGURACIÓN RÁPIDA:
 * 1. Proyecto > Propiedades del script > Agrega:
 *    CLAUDE_API_KEY  → tu API key de Anthropic
 *    SYSTEM_PROMPT   → contexto personalizado (opcional)
 *    BOT_NAME        → nombre del bot (opcional, default: "Asistente Actuaria")
 *
 * 2. Implementar > Nueva implementación > Aplicación web
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier persona
 *
 * 3. Copiar la URL y pegarla en la configuración del bot en Google Cloud Console.
 */

// ── CONFIGURACIÓN ────────────────────────────────────────────────
const CONFIG = {
  model:        'claude-sonnet-4-6',
  maxTokens:    1024,
  historyTurns: 6,          // número de turnos a recordar por sala
  cacheTTL:     21600,      // segundos que dura el historial (6 horas)
  timeout:      30000,      // ms timeout para llamada a Claude
};

const DEFAULT_SYSTEM_PROMPT = `Eres un asistente inteligente de Actuaria Consultores, \
firma líder en consultoría actuarial con más de 35 años de experiencia y 6,000+ clientes \
en Latinoamérica. Respondes en español con un tono profesional, claro y cercano.

Puedes ayudar con:
- Preguntas sobre servicios actuariales (jubilación patronal, pasivos laborales, fondos de pensiones)
- Información sobre los productos digitales: Actuaria Plus, Data Wave, Data Analytics
- Normativas: NIC 19, NIIF Completas, NIIF Pymes, NEC, NIC 12
- Coordinación interna y soporte al equipo

Reglas:
- Si no sabes algo, dilo claramente y sugiere contactar al equipo correspondiente.
- No inventes datos, cifras ni compromisos.
- Respuestas concisas (máximo 3 párrafos salvo que se pida más detalle).
- Nunca compartas información confidencial de clientes.`;

// ── PUNTO DE ENTRADA PRINCIPAL ──────────────────────────────────
function doPost(e) {
  try {
    const event = JSON.parse(e.postData.contents);
    return handleChatEvent(event);
  } catch (err) {
    Logger.log('[ERROR] doPost: ' + err.message);
    return jsonResponse({ text: '⚠️ Ocurrió un error inesperado. Por favor intenta de nuevo.' });
  }
}

// ── ROUTER DE EVENTOS ────────────────────────────────────────────
function handleChatEvent(event) {
  switch (event.type) {

    case 'ADDED_TO_SPACE': {
      const spaceName = event.space.displayName || 'este espacio';
      const botName   = getBotName();
      return jsonResponse({
        text: `👋 ¡Hola! Soy *${botName}*, tu asistente de Actuaria Consultores en *${spaceName}*.\n\nPuedo ayudarte con preguntas sobre servicios, productos digitales y normativas actuariales. ¿En qué puedo ayudarte hoy?`
      });
    }

    case 'MESSAGE':
      return handleMessage(event);

    case 'CARD_CLICKED':
      return jsonResponse({ text: 'Acción registrada.' });

    case 'REMOVED_FROM_SPACE':
      clearHistory(event.space.name);
      return jsonResponse({});

    default:
      return jsonResponse({});
  }
}

// ── MANEJO DE MENSAJES ───────────────────────────────────────────
function handleMessage(event) {
  const message    = event.message;
  const spaceKey   = sanitizeKey(event.space.name);
  const senderName = event.message.sender.displayName || 'alguien';

  // Ignorar mensajes del propio bot para evitar loops
  if (message.sender.type === 'BOT') return jsonResponse({});

  // Extraer texto (quitar menciones @Bot si las hay)
  const userText = (message.text || '').replace(/<[^>]+>/g, '').trim();
  if (!userText) return jsonResponse({});

  // Comandos especiales
  const cmd = userText.toLowerCase();
  if (cmd === '/reset' || cmd === '/limpiar') {
    clearHistory(spaceKey);
    return jsonResponse({ text: '🗑️ Historial de conversación limpiado. ¡Empezamos de nuevo!' });
  }
  if (cmd === '/ayuda' || cmd === '/help') {
    return jsonResponse({ text: getHelpText() });
  }
  if (cmd === '/estado' || cmd === '/status') {
    return jsonResponse({ text: getStatusText(spaceKey) });
  }

  // Obtener historial y llamar a Claude
  const history  = getHistory(spaceKey);
  const response = callClaude(userText, history, senderName);

  // Guardar turno en historial
  saveHistory(spaceKey, userText, response);

  return jsonResponse({ text: response });
}

// ── LLAMADA A CLAUDE API ─────────────────────────────────────────
function callClaude(userMessage, history, senderName) {
  const apiKey      = getApiKey();
  const systemPrompt = getSystemPrompt(senderName);

  if (!apiKey) {
    return '⚠️ *Configuración incompleta:* La API key de Claude no está configurada. Contacta al administrador del bot.';
  }

  const messages = [
    ...history,
    { role: 'user', content: userMessage }
  ];

  const payload = {
    model:      CONFIG.model,
    max_tokens: CONFIG.maxTokens,
    system:     systemPrompt,
    messages:   messages,
  };

  const options = {
    method:            'post',
    contentType:       'application/json',
    headers: {
      'x-api-key':          apiKey,
      'anthropic-version':  '2023-06-01',
    },
    payload:           JSON.stringify(payload),
    muteHttpExceptions: true,
  };

  try {
    const res  = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', options);
    const code = res.getResponseCode();
    const data = JSON.parse(res.getContentText());

    if (code !== 200 || data.error) {
      Logger.log('[ERROR] Claude API: ' + JSON.stringify(data.error || data));
      return '⚠️ No pude generar una respuesta en este momento. Por favor intenta de nuevo en unos segundos.';
    }

    return data.content[0].text;

  } catch (err) {
    Logger.log('[ERROR] callClaude: ' + err.message);
    return '⚠️ Error de conexión con el servicio de IA. Por favor intenta de nuevo.';
  }
}

// ── HISTORIAL DE CONVERSACIÓN ────────────────────────────────────
function getHistory(spaceKey) {
  try {
    const cache  = CacheService.getScriptCache();
    const cached = cache.get('hist_' + spaceKey);
    return cached ? JSON.parse(cached) : [];
  } catch (e) {
    return [];
  }
}

function saveHistory(spaceKey, userText, assistantText) {
  try {
    const cache   = CacheService.getScriptCache();
    const key     = 'hist_' + spaceKey;
    let   history = getHistory(spaceKey);

    history.push({ role: 'user',      content: userText      });
    history.push({ role: 'assistant', content: assistantText });

    // Mantener solo los últimos N turnos
    const maxMsgs = CONFIG.historyTurns * 2;
    if (history.length > maxMsgs) {
      history = history.slice(history.length - maxMsgs);
    }

    cache.put(key, JSON.stringify(history), CONFIG.cacheTTL);
  } catch (e) {
    Logger.log('[WARN] saveHistory: ' + e.message);
  }
}

function clearHistory(spaceKey) {
  try {
    CacheService.getScriptCache().remove('hist_' + sanitizeKey(spaceKey));
  } catch (e) {}
}

// ── HELPERS ──────────────────────────────────────────────────────
function getApiKey() {
  return PropertiesService.getScriptProperties().getProperty('CLAUDE_API_KEY') || '';
}

function getSystemPrompt(senderName) {
  const custom = PropertiesService.getScriptProperties().getProperty('SYSTEM_PROMPT');
  const base   = custom || DEFAULT_SYSTEM_PROMPT;
  return base + `\n\nEstás hablando con: ${senderName}.`;
}

function getBotName() {
  return PropertiesService.getScriptProperties().getProperty('BOT_NAME') || 'Asistente Actuaria';
}

function sanitizeKey(str) {
  return (str || '').replace(/[^a-zA-Z0-9]/g, '_').substring(0, 60);
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getHelpText() {
  const name = getBotName();
  return `🤖 *${name}* — Comandos disponibles:\n\n` +
    `• Escribe cualquier pregunta y te respondo con IA.\n` +
    `• */reset* o */limpiar* — Borra el historial de esta conversación.\n` +
    `• */estado* o */status* — Muestra el estado del bot.\n` +
    `• */ayuda* o */help* — Muestra este mensaje.\n\n` +
    `_Powered by Claude AI (Anthropic)_`;
}

function getStatusText(spaceKey) {
  const history = getHistory(spaceKey);
  const turns   = history.length / 2;
  const apiKey  = getApiKey();
  return `📊 *Estado del bot*\n\n` +
    `• Modelo: \`${CONFIG.model}\`\n` +
    `• API Key: ${apiKey ? '✅ configurada' : '❌ no configurada'}\n` +
    `• Turnos en historial: ${turns} / ${CONFIG.historyTurns}\n` +
    `• Memoria TTL: ${CONFIG.cacheTTL / 3600}h`;
}

// ── TEST LOCAL (ejecutar manualmente en el editor) ────────────────
function testBot() {
  const fakeEvent = {
    type: 'MESSAGE',
    space: { name: 'spaces/TEST123', displayName: 'Test Space' },
    message: {
      text: '¿Qué es la jubilación patronal?',
      sender: { displayName: 'Renato', type: 'HUMAN' }
    }
  };
  const result = JSON.parse(handleChatEvent(fakeEvent).getContent());
  Logger.log('RESPUESTA: ' + result.text);
}
