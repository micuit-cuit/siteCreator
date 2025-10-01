require('dotenv').config();
const { client } = require('./bot');
const { app, startServer } = require('./server');
const console = require('./utils/logger');
console.debug("(7) Application starting...");
app.set("trust proxy", true);
const ENV = process.env;
const port = ENV.PORT || 5500;

client.login(ENV.DISCORD);

startServer(port);
