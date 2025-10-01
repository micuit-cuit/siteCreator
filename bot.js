const { Client, GatewayIntentBits } = require('discord.js');
const console = require('./utils/logger');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
console.debug("(1) Initializing Discord Bot...");
client.once("ready", () => {
    console.success("Bot is online!");
});

module.exports = { client };
