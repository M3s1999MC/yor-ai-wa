# Yor Forger WhatsApp Bot

Bot de WhatsApp impulsado exclusivamente por IA con la personalidad de **Yor Forger**, utilizando el flujo de vinculación base de **Yuki**. Diseñado para mantener conversaciones naturales y corteses, aplicar límites firmes ante situaciones específicas y enviar stickers guardados del número.

---

## Características principales

- **Personalidad de Yor Forger:** Respuestas corteses, ligeramente inocentes o reflexivas en conversaciones cotidianas, manteniendo la coherencia del personaje.
- **Vinculación tipo Yuki:** Reutiliza el sistema de conexión/vinculación de sesión ya configurado en tu base de **Yuki**.
- **Reglas de comportamiento y límites:**
  - **Propuestas de pareja (novia / esposa):** Rechaza con cortesía pero con total firmeza y claridad.
  - **Groserías o faltas de respeto:** Marca límites con seriedad y firmeza sin caer en provocaciones vulgares innecesarias.
  - **Amenazas o bromas pesadas hacia Anya:** Responde de forma muy fría, cortante y severa ante cualquier mención de hacerle daño o matarla.
- **Envío de stickers guardados:** Capacidad de enviar stickers `.webp` o guardados vinculados al número según la situación o instrucción de respuesta.

---

## Estructura del proyecto

```text
├── stickers/          # Stickers guardados en formato .webp (ej. rechazo.webp, seria.webp, fria_anya.webp)
├── index.js           # Punto de entrada y vinculación de WhatsApp (flujo base Yuki)
├── botLogic.js        # Detección de situaciones, manejo de respuestas IA y envío de stickers
├── prompt.txt         # System prompt con la personalidad de Yor Forger y reglas obligatorias
├── package.json       # Dependencias y scripts de ejecución
└── README.md          # Documentación del proyecto
