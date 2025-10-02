const express = require('express');
const router = express.Router();
const console = require('../utils/logger');
const {client} = require('../bot');
console.debug("(2) Root route loaded");

router.get('/', (req, res) => {
    res.send('Welcome to the Discord site created by micuit-Cuit!');
});
router.get('/status', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});/*
router.get('/siteList', (req, res) => {
    //crée une liste des guilds du bot sous forme html avec des liens vers /:id
    const guilds = client.guilds.cache.map(guild => {
        return `<li><a href="/${guild.id}">${guild.name}</a></li>`;
    }).join('');
    res.send(`<ul>${guilds}</ul>`);
});*/
module.exports = router;
