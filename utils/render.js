const { JSDOM } = require("jsdom");
const path = require("path");
const console = require("./logger");
const templatesN01 = require("../templates/n01/setting");
const templatesN02 = require("../templates/n02/setting");
const { getTopicValue, renderTemplate } = require("./preProsessMessage");
const { type } = require("os");

console.debug("(4) Render utility loaded");

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */


function send404(message = "Page not found") {
    return { type: "html", code: 404, data: renderTemplate(path.join(__dirname, "../static/error.html"), {
            NAME: "404",
            MESSAGE: message,
        })
    };
}

function send500(message = "Internal server error") {
    return { type: "html", code: 500, data: renderTemplate(path.join(__dirname, "../static/error.html"), {
            NAME: "500",
            MESSAGE: message,
        })
    };
}

/* -------------------------------------------------------------------------- */
/*                                Main Renderer                               */
/* -------------------------------------------------------------------------- */
/**
 * Renders the page for the given request and response.
 * @async
 * @param {*} req - The request object.
 * @param {*} res - The response object.
 * @returns {Promise<{type: string, code: number, data: string|object }>} - The render result.
 */

function render(req, res) {
    return new Promise((resolve) => {
        // --- Préparation de l’arbre des channels ---
        const channels = req.guild.channels.cache.map((channel) => ({
            id: channel.id,
            name: channel.name,
            type: channel.type,
            parentId: channel.parentId,
        }));

        const data = { channels };
        const tree = require("./processChannels")(channels);
        data.tree = tree;

        let pathParts = (req.params.splat || "").filter?.((p) => p) || [];
        if (pathParts.length === 0) {
            pathParts = ["index"];
        }

        // --- Recherche du channel correspondant au chemin ---
        let currentNode = tree;
        for (const part of pathParts) {
            if (!currentNode) break;
            if (currentNode.type === 0 || currentNode.type === 11) break;

            let temp = currentNode.children.find((child) => child.name === "/" + part);
            if (!temp) temp = currentNode.children.find((child) => child.name === part);

            currentNode = temp;
        }

        // --- Debug mode ---
        if (pathParts[0] === "debug") {
            resolve( {
                type: "json", code: 200,
                data: {
                    guild: { id: req.guild.id, name: req.guild.name },
                    channels,
                    tree,
                    currentNode,
                }
            });
            return;
        }

        if (!currentNode) resolve( send404())

        data.currentChannel = currentNode;

        // --- Cas des channels virtuels ---
        if (currentNode.id.startsWith("tmp_")) {
            resolve(send404()); return;
        }

        const channel = req.guild.channels.cache.get(currentNode.id);
        if (!channel || channel.type === 4) {
            resolve( send404()); return;
        }

        data.currentChannelDiscord = { id: channel.id, name: channel.name };

        // --- Paramètres par défaut de la page ---
        let pageSettings = {
            title: `${req.guild.name} - ${currentNode.name}`,
            pageType: pathParts[0] === "index" ? "home" : "article",
            description: "",
            keywords: "",
            onlyLastMessage: false,
        };

        let siteSetting = {
            backgroundcolor: "#ffffff",
            color: "#000",
            template: "null",
        };

        // --- Guild settings ---
        if (req.guildSettings?.content) {
            siteSetting.backgroundcolor =
                getTopicValue(req.guildSettings.content, "backgroundcolor") || siteSetting.backgroundcolor;
            siteSetting.color = getTopicValue(req.guildSettings.content, "color") || siteSetting.color;
            siteSetting.template = getTopicValue(req.guildSettings.content, "template") || siteSetting.template;
        }

        // --- Channel topic settings ---
        if (channel.type === 0 && channel.topic) {
            pageSettings.title = getTopicValue(channel.topic, "title") || pageSettings.title;
            pageSettings.description = getTopicValue(channel.topic, "description") || "";
            pageSettings.keywords = getTopicValue(channel.topic, "keywords") || "";
            pageSettings.onlyLastMessage = getTopicValue(channel.topic, "onlylastmessage") === "true";
            pageSettings.pageType = getTopicValue(channel.topic, "pagetype") || pageSettings.pageType;
        }

        // --- Fetch des messages ---
        channel.messages
            .fetch({ limit: pageSettings.onlyLastMessage ? 1 : 100 })
            .then(async (messages) => {
                if (messages.size === 0) {
                    data.currentMessage = null;
                    resolve( {
                        type: "html", code: 200, data:
                            renderTemplate(path.join(__dirname, "../static/error_empty.html"), {
                                TITLE: pageSettings.title,
                                CHANNEL_NAME: channel.name,
                                CHANNEL_TYPE: channel.type === 0 ? "channel topic" : "first message",
                                GUILD_ID: req.guild.id,
                                CHANNEL_ID: channel.id,
                            })
                    });
                    return;
                }

                // --- Mode template (n01/n02) ---
                if (siteSetting.template && siteSetting.template != "null" && siteSetting.template.startsWith("n")) {
                    const templateSettings = siteSetting.template === "n02" ? templatesN02 : templatesN01;

                    if (!templateSettings) return resolve( send500("Template not found")) 

                    const convertFunction = templateSettings.convertToHtml[pageSettings.pageType];
                    if (!convertFunction) return resolve( send500("Convert function not found"))

                    // Préparation des données à rendre
                    const toRenderData = await convertFunction({
                        guild: req.guild,
                        channel,
                        discordMsgs: Array.from(messages).reverse(),
                        topic: channel.topic,
                        tree,
                        guildSettings: req.guildSettings?.content || "",
                        pathParts: pathParts.join("/"),
                    });

                    toRenderData.TITLE = pageSettings.title;
                    toRenderData.DESCRIPTION = pageSettings.description;
                    toRenderData.KEYWORDS = pageSettings.keywords;

                    const html = renderTemplate(
                        path.join(
                            __dirname,
                            "../templates/",
                            siteSetting.template,
                            "/",
                            templateSettings.templates.pages[pageSettings.pageType]
                        ),
                        toRenderData
                    );
                    resolve({ type: "html", code: 200, data: html });
                    return;
                }

                // --- Mode fallback simple (JSDOM) ---
                const dom = new JSDOM(``, {
                    url: `https://siteCreator.micuit-cuit.com/${req.guild.id}/${pathParts.join("/")}`,
                    contentType: "text/html",
                    includeNodeLocations: true,
                    storageQuota: 10000000,
                });

                const { document } = dom.window;
                document.title = req.guild.name;

                // Styles globaux
                document.body.innerHTML = `<style> 
                    body {
                        background-color: ${siteSetting.backgroundcolor};
                        color: ${siteSetting.color};
                    }
                    a { color: ${siteSetting.color}; }
                    .message {
                        border: 1px solid ${siteSetting.color};
                        padding: 10px;
                        margin: 10px;
                        border-radius: 10px;
                        background-color: ${siteSetting.backgroundcolor};
                    }
                </style>`;

                for (const msg of messages.values()) {
                    if (!msg?.content?.trim()) continue;

                    const div = document.createElement("div");
                    div.className = "message";

                    const header = document.createElement("h2");
                    header.textContent = `Message from ${msg.author.username} at ${msg.createdAt.toLocaleString()}`;
                    div.appendChild(header);

                    const body = document.createElement("div");
                    body.innerHTML = msg.content.trim();
                    div.appendChild(body);

                    document.body.appendChild(div);

                    if (pageSettings.onlyLastMessage) break;
                }

                resolve({ type: "html", code: 200, data: dom.serialize() });
                return;
            })
            .catch((err) => {
                console.error(err);
                resolve(send500("Error fetching messages"));
                return;
            });
    })
}

module.exports = render;
