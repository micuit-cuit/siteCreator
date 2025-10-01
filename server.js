const express = require('express');
const console = require('./utils/logger');

const rootRoutes = require('./routes/root');
const faviconRoutes = require('./routes/favicon');
const guildRoutes = require('./routes/guild');

const app = express();
console.debug("(6) Express app created");

app.use('{*splat}' , (req, res, next) => {
    const realIpCandidates = [
        req.headers["cf-connecting-ip"],
        req.headers["x-forwarded-for"],
        req.ip
    ];
    console.info("Incoming request:");
    console.info(`   Request IP: ${realIpCandidates}`);
    console.info(`   Request URL: ${req.originalUrl}`);
    console.info(`   Request Method: ${req.method}`);
    console.info(`   Request Time: ${new Date().toISOString()}`);
    next();
});

app.use('/', rootRoutes);
app.use('/', faviconRoutes);
app.use('/', guildRoutes);//dois absolument etre le dernier

function startServer(port) {
    app.listen(port, () => {
        console.success(`Example app listening on port ${port}`);
    });
}

module.exports = { app, startServer };
