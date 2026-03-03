// index.js
// Bot: Carrera de Caballos (Baraja Española) - SOLO JUEGO
// Cambios pedidos:
// 1) Asigna palo a cada jugador (muestra el mapeo)
// 2) Un solo mensaje embed que se EDITA en cada acción/tick (no spam de mensajes)
// 3) Roba 1 carta cada 2.5s
// 4) Solo aparecen caballos según cantidad de jugadores (2 a 4)

import "dotenv/config";
import {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} from "discord.js";

// ------------------------------
// Configuración
// ------------------------------
const COMMAND_ALIASES = new Set(["!hr", "!horses", "!horseracing", "!hracing"]);

const SUITS_ALL = ["Bastos", "Copas", "Espadas", "Oros"];
const HORSE_RANK = 11; // Cambia a 1 si quieres usar As como "caballo"
const TRACK_LENGTH = 7;

const LOBBY_SECONDS = 30;
const TICK_MS = 2500;

// Estados por canal
const activeLobbies = new Map(); // channelId -> { authorId, players:Set, lobbyMsgId }
const activeGames = new Map(); // channelId -> gameState

// ------------------------------
// Utilidades baraja / aleatoriedad
// ------------------------------
function buildSpanishDeck() {
  // Baraja española de 40: 1..7,10,11,12
  const ranks = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
  const deck = [];
  for (const suit of SUITS_ALL) {
    for (const rank of ranks) deck.push({ rank, suit, key: `${rank}${suit}` });
  }
  return deck;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickAndRemove(deck, predicate) {
  const idx = deck.findIndex(predicate);
  if (idx === -1) return null;
  return deck.splice(idx, 1)[0];
}

// ------------------------------
// Emojis (custom del servidor)
// ------------------------------
function resolveEmojiMap(guild) {
  const map = new Map();
  for (const emoji of guild.emojis.cache.values()) {
    map.set(emoji.name, emoji.toString()); // "<:name:id>"
  }
  return map;
}

function cardEmoji(card, emojiMap) {
  const name = `${card.rank}${card.suit}`;
  return emojiMap.get(name) ?? `\`${name}\``;
}

function hiddenCardEmoji(emojiMap) {
  // Si tienes un emoji llamado "Back" úsalo. Si no, fallback.
  return emojiMap.get("Back") ?? "🂠";
}

// ------------------------------
// Render tablero (solo palos activos)
// Posición: 0 = salida, 1..7 = casillas cruzadas
// ------------------------------
function renderBoard(state) {
  const { track, revealed, horsesPos, emojiMap, activeSuits } = state;

  const trackLine = track
    .map((c, i) => (revealed[i] ? cardEmoji(c, emojiMap) : hiddenCardEmoji(emojiMap)))
    .join(" ");

  const lines = [];
  for (const suit of activeSuits) {
    const pos = horsesPos[suit]; // 0..7
    const horse = cardEmoji({ rank: HORSE_RANK, suit }, emojiMap);

    const cells = [];
    for (let i = 1; i <= TRACK_LENGTH; i++) cells.push(pos === i ? horse : "▫️");

    const startMarker = pos === 0 ? `${horse} |` : "🏁 |";
    const finishMarker = pos >= TRACK_LENGTH ? " 🏁" : "";

    lines.push(`**${suit}:** ${startMarker} ${cells.join(" ")}${finishMarker}`);
  }

  return `**Pista (7 cartas):**\n${trackLine}\n\n**Carrera:**\n${lines.join("\n")}`;
}

// ------------------------------
// Lobby embed + botones
// ------------------------------
function createLobbyEmbed(players, authorId) {
  const list = [...players].map((id, i) => `${i + 1}. <@${id}>`).join("\n") || "—";

  return new EmbedBuilder()
    .setTitle("🏇 Carrera de Caballos (Lobby)")
    .setDescription(
      `**Participantes (máx. 4):**\n${list}\n\n` +
        `⏳ El lobby dura **${LOBBY_SECONDS} segundos**.\n` +
        `👑 Solo <@${authorId}> puede **CANCELAR**.`
    )
    .setColor(0x2b2d31);
}

function lobbyButtons(disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("hr_cancel")
      .setLabel("CANCELAR")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId("hr_join")
      .setLabel("UNIRSE")
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId("hr_leave")
      .setLabel("ABANDONAR")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled)
  );
}

// ------------------------------
// Helpers: asignación jugador->palo
// ------------------------------
function assignSuitsToPlayers(playerIds) {
  // Orden fijo: Bastos, Copas, Espadas, Oros
  const activeSuits = SUITS_ALL.slice(0, playerIds.length);
  const playerBySuit = {};
  const suitByPlayer = {};

  for (let i = 0; i < playerIds.length; i++) {
    const p = playerIds[i];
    const s = activeSuits[i];
    playerBySuit[s] = p;
    suitByPlayer[p] = s;
  }

  return { activeSuits, playerBySuit, suitByPlayer };
}

function renderPlayerMapping(playerBySuit, activeSuits) {
  return activeSuits.map((s) => `• <@${playerBySuit[s]}> → **${s}**`).join("\n");
}

// ------------------------------
// Juego: un solo embed editado
// Reglas implementadas (tu versión):
// - Track: 7 cartas boca abajo (aleatorias)
// - Cada 2.5s se roba 1 carta del mazo restante
// - El palo robado avanza su caballo +1 (si ese palo está en juego)
// - Al cruzar una casilla k por primera vez se destapa carta k
//   y si el palo destapado está en juego, ese caballo retrocede -1
// - Gana el primero en llegar a la casilla 7
// ------------------------------
async function startGame(channel, guild, playerIds) {
  const { activeSuits, playerBySuit } = assignSuitsToPlayers(playerIds);

  const deck = shuffle(buildSpanishDeck());

  // Remover del mazo solo los caballos de los palos activos
  for (const suit of activeSuits) {
    pickAndRemove(deck, (c) => c.rank === HORSE_RANK && c.suit === suit);
  }

  // Track: 7 cartas aleatorias
  const track = [];
  for (let i = 0; i < TRACK_LENGTH; i++) track.push(deck.pop());

  const emojiMap = resolveEmojiMap(guild);

  const state = {
    channelId: channel.id,
    guildId: guild.id,
    activeSuits,
    playerIds,
    playerBySuit,
    deck,
    track,
    revealed: Array(TRACK_LENGTH).fill(false),
    horsesPos: Object.fromEntries(activeSuits.map((s) => [s, 0])),
    emojiMap,
    winnerSuit: null,
    interval: null,
    message: null, // mensaje embed del juego (se edita)
    tick: 0,
    lastEvent: "El juego inicia. 🎲",
  };

  activeGames.set(channel.id, state);

  const gameEmbed = new EmbedBuilder()
    .setTitle("🏇 Carrera de Caballos")
    .setColor(0x57f287)
    .addFields(
      { name: "Jugadores y palos", value: renderPlayerMapping(state.playerBySuit, state.activeSuits) },
      { name: "Estado", value: renderBoard(state) },
      { name: "Último evento", value: state.lastEvent }
    )
    .setFooter({ text: `Robo: cada ${(TICK_MS / 1000).toFixed(1)}s • Pista: ${TRACK_LENGTH} cartas` });

  const msg = await channel.send({ embeds: [gameEmbed] });
  state.message = msg;

  async function safeEditEmbed() {
    const embed = new EmbedBuilder()
      .setTitle("🏇 Carrera de Caballos")
      .setColor(state.winnerSuit ? 0xfee75c : 0x57f287)
      .addFields(
        { name: "Jugadores y palos", value: renderPlayerMapping(state.playerBySuit, state.activeSuits) },
        { name: "Estado", value: renderBoard(state) },
        { name: "Último evento", value: state.lastEvent }
      )
      .setFooter({
        text: state.winnerSuit
          ? `Ganó ${state.winnerSuit}`
          : `Turno ${state.tick} • Robo: cada ${(TICK_MS / 1000).toFixed(1)}s`,
      });

    await state.message.edit({ embeds: [embed] });
  }

  state.interval = setInterval(async () => {
    try {
      if (state.winnerSuit) return;

      state.tick += 1;

      const drawn = state.deck.pop();
      if (!drawn) {
        clearInterval(state.interval);
        activeGames.delete(channel.id);
        state.lastEvent = "Se acabó el mazo. Fin del juego.";
        await safeEditEmbed();
        return;
      }

      // Si sale un palo que NO está en juego (porque hay menos jugadores), no avanza nadie.
      if (!state.activeSuits.includes(drawn.suit)) {
        state.lastEvent = `🃏 Sale: ${cardEmoji(drawn, state.emojiMap)} → ese palo no está en juego, no avanza nadie.`;
        await safeEditEmbed();
        return;
      }

      // 1) Avanza
      const suit = drawn.suit;
      state.horsesPos[suit] = Math.min(TRACK_LENGTH, state.horsesPos[suit] + 1);

      // 2) Revelar casilla si es primera vez que alguien pisa esa casilla
      // (Solo cuando el caballo que avanzó llegó a una nueva casilla k)
      const k = state.horsesPos[suit]; // 0..7
      let revealText = "";

      if (k >= 1 && k <= TRACK_LENGTH && !state.revealed[k - 1]) {
        state.revealed[k - 1] = true;

        const revealedCard = state.track[k - 1];
        const penaltySuit = revealedCard.suit;

        if (state.activeSuits.includes(penaltySuit) && state.horsesPos[penaltySuit] > 0) {
          state.horsesPos[penaltySuit] -= 1;
          revealText =
            `\n🔍 Se destapa carta ${k}: ${cardEmoji(revealedCard, state.emojiMap)} ` +
            `→ ↩️ retrocede **${penaltySuit}**.`;
        } else {
          revealText =
            `\n🔍 Se destapa carta ${k}: ${cardEmoji(revealedCard, state.emojiMap)} ` +
            `→ sin efecto (palo no juega o ya está en 0).`;
        }
      }

      // 3) Victoria
      for (const s of state.activeSuits) {
        if (state.horsesPos[s] >= TRACK_LENGTH) {
          state.winnerSuit = s;
          break;
        }
      }

      const owner = state.playerBySuit[suit];
      state.lastEvent =
        `🃏 Sale: ${cardEmoji(drawn, state.emojiMap)} → avanza **${suit}** (Jugador: <@${owner}>).` +
        revealText;

      if (state.winnerSuit) {
        const winnerPlayer = state.playerBySuit[state.winnerSuit];
        state.lastEvent += `\n🏁 **GANADOR:** <@${winnerPlayer}> con el palo **${state.winnerSuit}**.`;
        clearInterval(state.interval);
        activeGames.delete(channel.id);
      }

      await safeEditEmbed();
    } catch (err) {
      clearInterval(state.interval);
      activeGames.delete(channel.id);
      state.lastEvent = "⚠️ Error inesperado. Se canceló la partida.";
      try {
        await safeEditEmbed();
      } catch {}
    }
  }, TICK_MS);
}

// ------------------------------
// Cliente Discord
// ------------------------------
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel],
});

client.on("messageCreate", async (message) => {
  try {
    if (!message.guild) return;
    if (message.author.bot) return;

    const raw = message.content.trim();
    if (!raw) return;

    const firstWord = raw.toLowerCase().split(/\s+/)[0];
    if (!COMMAND_ALIASES.has(firstWord)) return;

    // Evitar conflicto por canal
    if (activeLobbies.has(message.channel.id)) {
      await message.reply("Ya hay un lobby activo en este canal.");
      return;
    }
    if (activeGames.has(message.channel.id)) {
      await message.reply("Ya hay un juego en curso en este canal.");
      return;
    }

    const authorId = message.author.id;
    const players = new Set([authorId]);

    const lobbyMsg = await message.channel.send({
      embeds: [createLobbyEmbed(players, authorId)],
      components: [lobbyButtons(false)],
    });

    activeLobbies.set(message.channel.id, { authorId, players, lobbyMsgId: lobbyMsg.id });

    const collector = lobbyMsg.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: LOBBY_SECONDS * 1000,
    });

    collector.on("collect", async (interaction) => {
      const lobby = activeLobbies.get(message.channel.id);
      if (!lobby) {
        await interaction.reply({ content: "Este lobby ya no existe.", ephemeral: true });
        return;
      }

      const userId = interaction.user.id;

      if (interaction.customId === "hr_cancel") {
        if (userId !== lobby.authorId) {
          await interaction.reply({ content: "Solo el autor puede cancelar.", ephemeral: true });
          return;
        }
        await interaction.deferUpdate();
        collector.stop("cancelled");
        return;
      }

      if (interaction.customId === "hr_join") {
        if (lobby.players.size >= 4) {
          await interaction.reply({ content: "El lobby ya está lleno (máx. 4).", ephemeral: true });
          return;
        }
        lobby.players.add(userId);
        await interaction.deferUpdate();
      }

      if (interaction.customId === "hr_leave") {
        if (!lobby.players.has(userId)) {
          await interaction.reply({ content: "No estás en la lista.", ephemeral: true });
          return;
        }
        lobby.players.delete(userId);
        await interaction.deferUpdate();
      }

      await lobbyMsg.edit({
        embeds: [createLobbyEmbed(lobby.players, lobby.authorId)],
        components: [lobbyButtons(false)],
      });
    });

    collector.on("end", async (_collected, reason) => {
      const lobby = activeLobbies.get(message.channel.id);
      activeLobbies.delete(message.channel.id);

      // Deshabilitar botones
      try {
        await lobbyMsg.edit({ components: [lobbyButtons(true)] });
      } catch {}

      if (!lobby) return;

      if (reason === "cancelled") {
        await message.channel.send("🚫 Lobby cancelado por el autor.");
        return;
      }

      const finalPlayers = [...lobby.players];
      if (finalPlayers.length <= 1) {
        await message.channel.send("No se puede jugar con un solo jugador. ❌");
        return;
      }

      // Iniciar juego (ya no spameamos; el juego usa un embed editado)
      await startGame(message.channel, message.guild, finalPlayers);
    });
  } catch {
    // Evitar spam de errores en chat
  }
});

client.once("ready", () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.login(process.env.DISCORD_TOKEN);