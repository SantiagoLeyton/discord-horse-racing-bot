# 🏇 Discord Horse Racing Bot (Baraja Española)

Bot de Discord desarrollado en **JavaScript (Node.js)** que implementa un juego de **Carrera de Caballos usando baraja española**, donde los jugadores compiten mediante los palos de las cartas.

El bot permite crear un lobby, unirse a la partida y simular la carrera mediante el robo de cartas del mazo.

---

# 🎮 Funcionamiento del Juego

El juego simula una **carrera de caballos basada en los palos de la baraja española**.

Cada jugador recibe un caballo representado por un palo:

- Bastos
- Copas
- Espadas
- Oros

Dependiendo del número de jugadores se utilizarán **2 a 4 caballos**.

---

## Preparación del Juego

1. Se inicia el comando:

```

!hr

```

También funcionan:

```

!horses
!horseracing
!hracing

```

2. Se crea un **lobby de 30 segundos** donde los jugadores pueden:

- **UNIRSE**
- **ABANDONAR**
- **CANCELAR (solo el creador)**

3. Cuando termina el lobby:

- Si hay **1 jugador** → el juego se cancela
- Si hay **2-4 jugadores** → inicia la carrera

---

# 🃏 Reglas de la Carrera

La carrera funciona de la siguiente forma:

1. Se genera una **pista de 7 cartas boca abajo**.
2. Cada caballo inicia en la línea de salida.
3. Cada **2.5 segundos** el bot roba una carta del mazo.
4. El **palo de la carta robada avanza su caballo**.

Ejemplo:

```

Sale: 7 de Bastos
→ avanza el caballo Bastos

```

---

## Evento de las Cartas de la Pista

Cuando un caballo cruza una posición de la pista:

1. Se revela la carta en esa posición.
2. Si el palo de esa carta coincide con un caballo:

```

ese caballo retrocede una posición

```

---

## Condición de Victoria

Gana el **primer caballo que llegue al final de la pista (posición 7)**.

El bot mostrará:

```

🏁 GANADOR: JugadorX con el palo Espadas

````

---

# 🤖 Características del Bot

- Lobby interactivo con **botones**
- Soporte para **2-4 jugadores**
- Asignación automática de palos
- Uso de **emojis personalizados del servidor**
- Actualización del juego mediante **un solo embed editado**
- Simulación automática de la carrera
- Prevención de múltiples partidas simultáneas

---

# 🛠 Tecnologías Utilizadas

- **Node.js**
- **Discord.js v14**
- **JavaScript**
- **Discord API**

---

# 📦 Instalación

Clonar el repositorio:

```bash
git clone https://github.com/tuusuario/discord-horse-racing-bot
````

Entrar a la carpeta:

```bash
cd discord-horse-racing-bot
```

Instalar dependencias:

```bash
npm install
```

---

# ⚙️ Configuración

Crear un archivo `.env` en la raíz del proyecto.

```
.env
```

Agregar el token del bot:

```
DISCORD_TOKEN=tu_token_aqui
```

El token se obtiene en:

```
https://discord.com/developers/applications
```

---

# ▶️ Ejecutar el Bot

Iniciar el bot con:

```bash
node index.js
```

Si todo funciona correctamente aparecerá en la consola:

```
Logged in as NombreDelBot
```

---

# 🔗 Aplicación Desplegada

El bot puede desplegarse en plataformas como:

* Render
* Railway
* Vercel
* Replit
* VPS

Ejemplo de despliegue:

```
https://render.com/
```

*(El enlace real debe colocarlo el desarrollador una vez desplegado)*

---

# 📂 Estructura del Proyecto

```
discord-horse-racing-bot
│
├── index.js
├── package.json
├── .env
├── README.md
└── node_modules
```

---

# 🚀 Posibles Mejoras Futuras

* Sistema de apuestas
* Ranking de victorias
* Animaciones más avanzadas
* Comandos slash
* Modo torneo

---

# 👨‍💻 Autor

Proyecto desarrollado como práctica académica para ingeniería de software.

```
Discord Horse Racing Bot
2026
```

```

---

💡 **Consejo importante:**  
Cuando subas esto a GitHub, el profesor normalmente revisa:

- README claro ✔  
- código funcional ✔  
- bot desplegado ✔  

---

## En el siguiente paso (muy importante para tu entrega)

Te voy a ayudar a crear **el documento que te pidió el profesor**:

📄 **Documento paso a paso de cómo se llegó a la solución**

con:

- análisis  
- alternativas  
- diseño  
- implementación  
- pruebas  
- conclusiones  

que es **exactamente lo que piden en la metodología de solución de problemas**.

Y te lo dejaré **listo para Word / PDF**.
```
