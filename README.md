# Actuaria Chat Bot — Auto-responder con Claude AI

Bot para Google Chat (Workspace) que responde mensajes automáticamente usando Claude AI de Anthropic. Corre 100% en Google Apps Script, sin servidor ni costo de infraestructura.

---

## Cómo funciona

```
Usuario escribe en Google Chat
        ↓
Google Chat envía webhook a Apps Script
        ↓
Apps Script llama a Claude API con el mensaje + historial
        ↓
Claude genera respuesta inteligente
        ↓
Apps Script envía la respuesta de vuelta al chat
```

---

## Configuración paso a paso

### 1. Crear el proyecto en Google Apps Script

1. Ve a [script.google.com](https://script.google.com) e inicia sesión con tu cuenta Workspace.
2. Crea un **nuevo proyecto**.
3. Renómbralo a `Actuaria Chat Bot`.
4. Borra el contenido del archivo `Código.gs` y pega el contenido de `Code.gs` de este repositorio.

---

### 2. Configurar la API Key de Claude

1. En el editor de Apps Script: **Proyecto > Propiedades del script > Propiedades del script**.
2. Agrega las siguientes propiedades:

| Propiedad | Valor | Requerido |
|---|---|---|
| `CLAUDE_API_KEY` | Tu API key de [console.anthropic.com](https://console.anthropic.com) | ✅ Sí |
| `BOT_NAME` | Nombre del bot (ej: `Asistente Actuaria`) | No |
| `SYSTEM_PROMPT` | Contexto personalizado para Claude | No |

> ⚠️ Nunca pongas la API key directamente en el código — usa siempre las Propiedades del script.

---

### 3. Desplegar como Aplicación Web

1. En el editor: **Implementar > Nueva implementación**.
2. Selecciona tipo: **Aplicación web**.
3. Configura:
   - **Ejecutar como:** Yo (tu cuenta)
   - **Quién tiene acceso:** Cualquier persona
4. Haz clic en **Implementar**.
5. **Copia la URL** que aparece — la necesitarás en el paso 5.

---

### 4. Crear el proyecto en Google Cloud Console

1. Ve a [console.cloud.google.com](https://console.cloud.google.com).
2. Crea un nuevo proyecto o usa uno existente.
3. Activa la **API de Google Chat**: Busca "Google Chat API" y habilítala.

---

### 5. Configurar el bot en Google Chat API

1. En Google Cloud Console: **APIs y servicios > Google Chat API > Configuración**.
2. Completa los campos:

| Campo | Valor |
|---|---|
| Nombre | `Actuaria Bot` |
| URL del endpoint de mensajes | La URL del paso 3 |
| Tipo de conexión | Aplicación web de Apps Script |
| Permisos | Según necesites (DMs, salas, etc.) |

3. Guarda los cambios.

---

### 6. Probar el bot

1. En Google Chat, busca el bot por su nombre.
2. Envíale un mensaje directo.
3. Debe responder en segundos.

Para probar sin configurar el bot completo, usa la función `testBot()` directamente en el editor de Apps Script y revisa los logs.

---

## Comandos disponibles

| Comando | Acción |
|---|---|
| Cualquier mensaje | Claude genera respuesta automática |
| `/reset` o `/limpiar` | Borra el historial de esa conversación |
| `/estado` o `/status` | Estado del bot y configuración actual |
| `/ayuda` o `/help` | Lista de comandos |

---

## Personalizar el System Prompt

El bot viene con un contexto predeterminado de Actuaria Consultores. Para personalizarlo, agrega la propiedad `SYSTEM_PROMPT` en las Propiedades del script con el texto que quieras.

Ejemplo:
```
Eres el asistente del equipo de Ingeniería de Actuaria. Respondes preguntas técnicas sobre
Actuaria Plus, APIs, y procesos de desarrollo. Tono: técnico pero directo.
```

---

## Configuración avanzada

En `Code.gs`, dentro del objeto `CONFIG` puedes ajustar:

```javascript
const CONFIG = {
  model:        'claude-sonnet-4-6',  // modelo de Claude a usar
  maxTokens:    1024,                  // longitud máxima de respuesta
  historyTurns: 6,                     // turnos de historial por sala
  cacheTTL:     21600,                 // segundos de vida del historial (6h)
};
```

---

## Notas

- El historial se guarda en **CacheService** de Apps Script (máx. 6 horas por default).
- Cada sala/DM tiene su propio historial independiente.
- El bot ignora mensajes de otros bots para evitar loops.
- Los logs están disponibles en **Apps Script > Ejecuciones**.
