const express = require('express');
const { Readable, pipeline } = require("stream");
const { promisify } = require("util");
const { client } = require('../bot');
const render = require('../utils/render');
const console = require('../utils/logger');
const { renderTemplate } = require("../utils/preProsessMessage");
const path = require('path');
const fs = require("fs");
/**
 * Cache object to store rendered pages
 * @Key: URL
 * @Value: { filename: string, timestamp: number }
 * 
 * Files are stored in /cache directory
 */
const cache = {}
//vide le cache toutes les nuits a 3h du matin
setInterval(() => {
    const now = Date.now();
    for (const key in cache) {
        if (now - cache[key].timestamp > 12 * 60 * 60 * 1000) { //12h
            //supprime le fichier
            if (cache[key].filename && fs.existsSync(path.join(__dirname, "../cache", cache[key].filename))) {
                fs.unlink(path.join(__dirname, "../cache", cache[key].filename), err => {
                    if (err) {
                        console.error("Error deleting old cache file:", err);
                    }
                });
            }
            delete cache[key];
            console.debug("Cache cleared for", key);
        }
    }
}, 60 * 60 * 1000); //1h
// vide le dosier de cashe au demarage
fs.readdir(path.join(__dirname, "../cache"), (err, files) => {
    if (err) {
        console.error("Error reading cache directory:", err);
        return;
    }
    for (const file of files) {
        if (file.startsWith("cache_") || file.startsWith("cache_css_")) {
            fs.unlink(path.join(__dirname, "../cache", file), err => {
                if (err) {
                    console.error("Error deleting old cache file:", err);
                }
            });
        }
    }
});

const router = express.Router();
const streamPipeline = promisify(pipeline);
console.debug("(5) Guild router created");
router.get(["/:discordId", "/:discordId/{*splat}"], (req, res, next) => { //middleware pour fixer l'id si l'url ne ressemble pas a un id
    const referrer = req.get('referer');

    if (!/^\d{17,20}$/.test(req.params.discordId)) {
        if (referrer) {
            const match = referrer.match(/\/(\d{17,20})(?:\/|$)/);
            if (match) {
                if (!req.params.splat)
                    req.params.splat = []
                req.params.splat.unshift(req.params.discordId)
                req.params.discordId = match[0].replace(/\//g, "");
                //updaye l'url
                req.url = "/" + path.join(req.params.discordId, ...req.params.splat)
            }
        }
    }
    next();
});


router.get(["/:discordId", "/:discordId/{*splat}"], (req, res, next) => { //middleware pour gérer le cache
    //cache ici
    if (
        process.env.SERVER_CACHE_ACTIVE != "true" ||
        req.query.nocache === "true"
    ) {
        next();
        return;
    }
    //indique que les serveurs peuvent mettre en cache cette page
    res.setHeader("Cache-Control", "public, max-age=3600");// 1 heure
    //indique l'url a utiliser pour le cache
    req.cacheUrl = req.url;//permet d'indexer le cache par url corectement malgré les modifs futures
    const key = req.cacheUrl;
    if (
        cache[key] &&
        (Date.now() - cache[key].timestamp < 12 * 60 * 60 * 1000) &&//12h
        (new Date(cache[key].timestamp).toDateString() === new Date().toDateString())//meme jour
    ) {
        try {
            console.success("Serving from cache:", key, cache[key]);
            //test si le fichier existe
            if (fs.existsSync(path.join(__dirname, "../cache", cache[key].filename))) {
                console.success("Cache file found, serving:", key, cache[key]);
                res.sendFile(path.join(__dirname, "../cache", cache[key].filename));
            } else {
                console.warn("Cache file not found, regenerating:", path.join(__dirname, "../cache", cache[key].filename));
                delete cache[key];
                next();
                return;
            }
        } catch (err) {
            console.error("Error serving from cache:", err);
            delete cache[key];
            next();
            return;
        }
        return;
    } else {
        next();
    }
});


router.get(["/:discordId", "/:discordId/{*splat}"], (req, res, next) => { //middleware pour récupérer la guilde et le message de config
    const guild = client.guilds.cache.get(req.params.discordId);
    if (!client || !client.readyAt) {
        return res.status(503).send(renderTemplate(path.join(__dirname, "../static/error.html"), { NAME: "503", MESSAGE: "Service Unavailable: Bot is not ready, please try again later. (in a few seconds generally)" }));
    }
    //si l'adresse ne resemble pas a un id, on met l'id dy referrer
    // Vérifie si l'ID ressemble à un ID Discord (18-20 chiffres)
    if (!guild) return res.status(404).send(renderTemplate(path.join(__dirname, "../static/error.html"), { NAME: "404", MESSAGE: "Guild not found" }));
    // recherche un salon don le nom est "setting-sitecreator-do-no-delet-or-rename"
    const channel = guild.channels.cache.find(c => c.name === "setting-sitecreator-do-no-delet-or-rename");
    channel?.messages.fetch({ limit: 1 }).then(messages => {
        if (messages.size != 1)
            return res.status(503).send(renderTemplate(path.join(__dirname, "../static/error.html"), { NAME: "503", MESSAGE: "Service Unavailable: please create a channel named 'setting-sitecreator-do-no-delet-or-rename' and configure it. msg !=1" }));
        const lastMsg = messages.at(0);
        if (!lastMsg) {
            return res.status(503).send(renderTemplate(path.join(__dirname, "../static/error.html"), { NAME: "503", MESSAGE: "Service Unavailable: please create a channel named 'setting-sitecreator-do-no-delet-or-rename' and configure it. !lastMsg" }));
        }
        req.guild = guild;
        req.guildSettings = lastMsg;
        next();
    }).catch(err => {
        console.error("Erreur fetch:", err);
        return res.status(503).send(renderTemplate(path.join(__dirname, "../static/error.html"), { NAME: "503", MESSAGE: "Service Unavailable: please create a channel named 'setting-sitecreator-do-no-delet-or-rename' and configure it. catchErr" }));
    });
    // return res.status(503).send(renderTemplate(path.join(__dirname,"../static/error.html"), { NAME: "503", MESSAGE: "Service Unavailable: please create a channel named 'setting-sitecreator-do-no-delet-or-rename' and configure it." }));
});

router.get("/:discordId/favicon.ico", async (req, res) => { //favicon de la guilde
    const iconUrl = req.guild?.iconURL({ size: 64, extension: "webp" });
    if (!iconUrl) {
        return res.sendFile(__dirname + "/../defaultIcon.webp");
    }
    try {
        const response = await fetch(iconUrl);
        if (!response.ok || !response.body) {
            return res.sendFile(__dirname + "/../defaultIcon.webp");
        }
        res.setHeader("Content-Type", "image/webp");
        await streamPipeline(Readable.fromWeb(response.body), res);
    } catch (err) {
        console.error("Erreur fetch:", err);
        //res.sendFile(__dirname + "/../defaultIcon.webp");
    }
});
router.get(["/:discordId/style.css"], (req, res) => { //css de la guilde
    res.setHeader("Content-Type", "text/css");
    if (req.guildSettings && req.guildSettings.content) {
        //cherche le paramètre "template" dans le message
        const template = req.guildSettings.content.split("\n").find(l => l.trim().toLowerCase().startsWith("template:"))?.replace(/^template:/i, "").trim() || "null";
        let pathCss = __dirname + "/../static/style.css";
        if (template === "null") {
            pathCss = __dirname + "/../static/style.css";
        }
        //si le template est n01, on renvois la css n01
        else if (template === "n01") {
            console.warn(path.join(__dirname, "/../templates/n01/style.css"))
            pathCss = path.join(__dirname, "/../templates/n01/style.css");
        }
        else if (template === "n02") {
            console.warn(path.join(__dirname, "/../templates/n02/style.css"))
            pathCss = path.join(__dirname, "/../templates/n02/style.css");
        }
        //sinon on renvois la css par défaut
        //met un cache
        if (process.env.SERVER_CACHE_ACTIVE == "true") {
            const key = req.cacheUrl;
            //sauvegarde le css dans un fichier
            const filename = `cache_css_${Date.now()}.css`;
            const filepath = path.join(__dirname, "../cache", filename);
            fs.copyFile(pathCss, filepath, err => {
                if (err) {
                    console.error("Error saving cache file:", err);
                } else {
                    //supprime l'ancien fichier du cache
                    if (cache[key] && cache[key].filename && cache[key].filename !== filename && cache[key].filename.startsWith("cache_css_")) {
                        fs.unlink(path.join(__dirname, "../cache", cache[key].filename), err => {
                            if (err) {
                                console.error("Error deleting old cache file:", err);
                            }
                        });
                    }
                    cache[key] = { filename, timestamp: Date.now() };
                    console.debug("Cache saved for", key);
                }
            });
        }
        return res.sendFile(pathCss);
    }
});

router.get(["/:discordId", "/:discordId/{*splat}"], (req, res) => { //page de la guilde
    render(req, res).then(result => {
        if (result.type === "html") {
            if (process.env.SERVER_CACHE_ACTIVE == "true" && result.code === 200) {
                //sauvegarde le html dans un fichier
                const filename = `cache_${Date.now()}.html`;
                const filepath = path.join(__dirname, "../cache", filename);
                fs.writeFile(filepath, result.data, err => {
                    if (err) {
                        console.error("Error saving cache file:", err);
                    } else {
                        //supprime l'ancien fichier du cache
                        const key = req.cacheUrl;
                        if (cache[key] && cache[key].filename && cache[key].filename !== filename) {
                            fs.unlink(path.join(__dirname, "../cache", cache[key].filename), err => {
                                if (err) {
                                    console.error("Error deleting old cache file:", err);
                                }
                            });
                        }
                        cache[key] = { filename, timestamp: Date.now() };
                        console.debug("Cache saved for", key);
                    }
                });
            }
            res.setHeader("Content-Type", "text/html");
            res.status(result.code).send(result.data);
        } else if (result.type === "redirect") {
            res.redirect(result.code, result.url);
        } else if (result.type === "json") {
            res.status(result.code).json(result.data);
        } else {
            res.status(500).send(renderTemplate(path.join(__dirname, "../static/error.html"), { NAME: "500", MESSAGE: "Internal Server Error: Unknown response type." }));
        }
    }).catch(err => {
        console.error("Error in render:", err);
        res.status(500).send(renderTemplate(path.join(__dirname, "../static/error.html"), { NAME: "500", MESSAGE: "Internal Server Error: " + err.message }));
    });
})

module.exports = router;
