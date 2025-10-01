const marked = require("marked");
const fs = require("fs");
const path = require("path");
const { refreshAttachmentUrls, renderTemplate, preProsessMessage, getTopicValue, processArticleLink } = require("../../utils/preProsessMessage");
const console = require("../../utils/logger");

/* -------------------------------------------------------------------------- */
/*                                Helpers Utils                               */
/* -------------------------------------------------------------------------- */

/**
 * Ajoute une méthode .regex() à String pour tester ou capturer avec remplacement
 * @param {RegExp|string} pattern - Expression régulière ou string
 * @param {string} [replace] - Substitution type "$1"
 * @returns {boolean|string|undefined}
 */
String.prototype.regex = function (pattern, replace) {
    const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern);
    const match = this.match(regex);

    if (!match) return undefined;

    if (replace) {
        return replace.replace(/\$(\d+)/g, (_, i) => match[i] ?? "");
    }

    return true; // équivalent à regex.test(this)
};

/** Génère les liens vers les réseaux sociaux à partir des settings
 * @param {string} setting - Le contenu du message dans le salon setting-sitecreator-do-no-delet-or-rename
 * @returns {string} - HTML des liens sociaux
 */
async function sosialLink(setting) {
    let linksHTML = "";
    const preLink = getTopicValue(setting, "socialmedia") || "";
    const mod = getTopicValue(setting, "mod") || "";

    if (preLink) {
        const regex = /\((https?:\/\/[^\s)]+)\)\[(https?:\/\/[^\s\]]+)\]/g;
        let match;
        const matches = [];

        // 1. Collecte des liens
        while ((match = regex.exec(preLink)) !== null) {
            matches.push({ siteUrl: match[1], imageUrl: match[2] });
        }

        // 2. Sépare les images Discord
        const discordImages = matches
            .filter(m => /^https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+$/.test(m.imageUrl))
            .map(m => m.imageUrl);

        // 3. Rafraîchit en une seule requête
        let refreshedMap = {};
        if (discordImages.length > 0) {
            try {
                const refreshedUrls = await refreshAttachmentUrls(discordImages);
                refreshedMap = Object.fromEntries(refreshedUrls.map(r => [r.original, r.refreshed]));
            } catch (err) {
                console.error("Erreur lors du rafraîchissement des URLs Discord :", err);
            }
        }

        // 4. Construit le HTML
        for (const { siteUrl, imageUrl } of matches) {
            const finalUrl = refreshedMap[imageUrl] || imageUrl;
            linksHTML += `<a href="${siteUrl}" target="_blank" rel="noopener">
                <img src="${finalUrl}" alt="social media" style="width:24px;height:24px;margin-right:8px;">
            </a>\n`;
        }
    }

    return linksHTML + `<p>${mod}</p>`;
}
/** Teste si deux chemins sont identiques
 * @param {string} path1
 * @param {string} path2
 * @return {boolean}
 */
function testPath(path1, path2) {
    return path.resolve(path1) === path.resolve(path2);
}
/** Génère le menu de navigation à partir des settings
 * @param {string} setting - Le contenu du message dans le salon setting-sitecreator-do-no-delet-or-rename
 * @param {object} tree - L'arbre des channels
 * @param {string} guildID - ID du serveur
 * @param {string} chanelID - ID du channel courant (pour marquer l'élément actif)
 * @returns {string} - HTML du menu
 */
function menuCreator(setting, tree, guildID, chanelID, pathParts) {
    let menuHtml = renderTemplate(path.join(__dirname, "./paterne/menu.html"), {
        NAME: "ACCUEIL",
        LINK: "/"+guildID,
        IS_ACTIVE: (testPath(pathParts, "index") ? "active" : "")
    });
    const preMenu = getTopicValue(setting, "menu") || "";
    if (preMenu) {
        const regex = /<#[\d]{17,20}>/g;
        const matches = preMenu.match(regex) || [];
        for (const match of matches) {
            const menuLink = processArticleLink(match, tree, guildID);
            console.error("menuLink", menuLink);
            if (menuLink) {
                const isActive = (testPath("/"+guildID+"/"+pathParts, menuLink.path) ? "active" : "");
                menuHtml += renderTemplate(path.join(__dirname, "./paterne/menu.html"), {
                    NAME: menuLink.name,
                    LINK: menuLink.path,
                    IS_ACTIVE: isActive
                });
            }
        }
    }
    console.error("menuHtml", menuHtml);
    return "<div id=\"button\">" + menuHtml + "</div>";
}

/* -------------------------------------------------------------------------- */
/*                                 Export Site                                */
/* -------------------------------------------------------------------------- */

module.exports = {
    name: "n02",
    description: "site de test 02",
    icon: "icon.png",

    /* ------------------------------ Templates ------------------------------ */
    templates: {
        default: "article",
        pages: {
            article: "./article.html",
            home: "./home.html",
            articlePage: "./articlePage.html",
            empty: "./empty.html",
        },
        partials: {
            menu: "./paterne/menu.html",
            articleBody: "./paterne/article.html",
            header: "./paterne/header.html",
            footer: "./paterne/footer.html",
        },
    },

    /* ------------------------------ Converters ----------------------------- */
    convertToHtml: {
        // article: ({ guild, channel, discordMsgs, topic }) => {
        //     let msgs = "";

        //     // Utilise le dernier message si pas de topic
        //     if (!topic && discordMsgs.length > 0) {
        //         topic = discordMsgs[discordMsgs.length - 1].content;
        //     }

        //     for (const [, msg] of discordMsgs) {
        //         msgs += msg.content + "\n\n";
        //     }

        //     // Convertit en HTML via markdown
        //     msgs = marked.parse(msgs);

        //     return {
        //         ARTICLE_IMAGE: topic?.regex(/^image[: ]+(.+)$/im, "$1")?.trim() || "",
        //         ARTICLE_IMAGE_ALT: topic?.regex(/^imagealt[: ]+(.+)$/im, "$1")?.trim() || "",
        //         ARTICLE_TITLE: topic?.regex(/^title[: ]+(.+)$/im, "$1")?.trim() || channel.name,
        //         PAGE_TITLE: topic?.regex(/^title[: ]+(.+)$/im, "$1")?.trim() || channel.name,
        //         ARTICLE_CONTENT: msgs,
        //     };
        // },
        article: async ({ guild, discordMsgs, topic, tree, guildSettings, pathParts }) => {

            const processedMsgs = await Promise.all(
                [...discordMsgs].map(async ([id, msg]) => await preProsessMessage(msg, tree, guild.id))
            );

            let msgs = "";
            for (const msg of processedMsgs) {
                const [tags = "", content = msg.split("\n---\n")[1] || msg] = msg.split("\n---\n");
                msgs += renderTemplate(path.join(__dirname, "/paterne/article.html"), {
                    CONTENT: marked.parse(content),
                    CONTENT_TITLE: getTopicValue(tags, "contenttitle") || "",
                    CARD_IMAGE: getTopicValue(tags, "cardimage") || "",
                    CARD_IMAGE_ALT: getTopicValue(tags, "cardimagealt") || "",
                    CARD_TITLE: getTopicValue(tags, "cardtitle") || "",
                    CONTENT_DIRECTION: (getTopicValue(tags, "imagepos").toLowerCase() === "right" ? "row-reverse" : "row"),
                    CARD_DESCRIPTION: getTopicValue(tags, "carddescription").replace(/\\n/g, "<br>") || "",
                });
            }
            let headerImageUrl = getTopicValue(topic, "headerimage") || "";
            if (headerImageUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    headerImageUrl = (await refreshAttachmentUrls([headerImageUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', headerImageUrl);
                }
            }
            let cardImageUrl = getTopicValue(topic, "cardimage") || "";
            if (cardImageUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    cardImageUrl = (await refreshAttachmentUrls([cardImageUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', cardImageUrl);
                }
            }
            let logoUrl = getTopicValue(guildSettings, "logo") || "";
            if (logoUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    logoUrl = (await refreshAttachmentUrls([logoUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', logoUrl);
                }
            }
            return {
                CONTENT_TITLE: getTopicValue(topic, "contenttitle") || "Welcome to my site",
                HEADER_IMAGE: headerImageUrl,
                CONTENT: msgs,
                PAGE_TITLE: guild.name,
                SOCIAL_LINKS: await sosialLink(guildSettings),
                LOGO: logoUrl,
                MENU_MESSAGE: getTopicValue(guildSettings, "menumessage") || "",
                MENU: menuCreator(guildSettings, tree, guild.id, discordMsgs.length > 0 ? discordMsgs[0][1].channel.id : "", pathParts),
            };
        },
        home: async ({ guild, discordMsgs, topic, tree, guildSettings, pathParts }) => {

            console.s(pathParts)
            const processedMsgs = await Promise.all(
                [...discordMsgs].map(([id, msg]) => preProsessMessage(msg, tree, guild.id))
            );
            let msgs = processedMsgs.join("\n\n");

            msgs = marked.parse(msgs);
            if (!topic) {
                // renvois une erreur si pas de topic
                return {
                    CONTENT_TITLE: "Error",
                    CARD_TITLE: "No topic set",
                    CARD_DESCRIPTION: "Please set a topic in the channel settings.",
                    CONTENT: "<p>Please set a topic in the channel settings.</p>",
                    PAGE_TITLE: guild.name,
                    SOCIAL_LINKS: await sosialLink(guildSettings),
                    LOGO: getTopicValue(guildSettings, "logo") || "",
                    MENU_MESSAGE: getTopicValue(guildSettings, "menumessage") || "",
                    MENU: menuCreator(guildSettings, tree, guild.id, discordMsgs.length > 0 ? discordMsgs[0][1].channel.id : "", pathParts),
                };
            }
            let urlsToRefresh = [
                getTopicValue(topic, "headerimage") || "",
                getTopicValue(topic, "cardimage") || "",
                getTopicValue(guildSettings, "logo") || ""
            ];

            let refreshedUrls = await (async () => {
                try {
                    return (await refreshAttachmentUrls(urlsToRefresh.map(url => url.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/) ? url : null).filter(Boolean)))
                        .map(obj => obj.refreshed);
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement des URL d'attachement :", err);
                    return urlsToRefresh; // fallback sur les URL originales si erreur
                }
            })();

            // Réassignation après rafraîchissement
            let headerImageUrl = refreshedUrls[0] || urlsToRefresh[0];
            let cardImageUrl = refreshedUrls[1] || urlsToRefresh[1];
            let logoUrl = refreshedUrls[2] || urlsToRefresh[2];
            return {
                CONTENT_TITLE: getTopicValue(topic, "contenttitle") || "Welcome to my site",
                CARD_TITLE: getTopicValue(topic, "cardtitle") || "card title",
                CARD_IMAGE: cardImageUrl,
                CARD_IMAGE_ALT: getTopicValue(topic, "cardimagealt") || "",
                CARD_DESCRIPTION: getTopicValue(topic, "carddescription").replace(/\\n/g, "<br>") || "",
                HEADER_IMAGE: headerImageUrl,
                CONTENT: msgs,
                PAGE_TITLE: guild.name,
                SOCIAL_LINKS: await sosialLink(guildSettings),
                LOGO: logoUrl,
                MENU_MESSAGE: getTopicValue(guildSettings, "menumessage") || "",
                MENU: menuCreator(guildSettings, tree, guild.id, discordMsgs.length > 0 ? discordMsgs[0][1].channel.id : "", pathParts),
            };
        },
        articlePage: async ({ guild, discordMsgs, topic, tree, guildSettings, pathParts }) => {

            const processedMsgs = await Promise.all(
                [...discordMsgs].map(async ([id, msg]) => await preProsessMessage(msg, tree, guild.id))
            );

            let msgs = "";
            let button = "";
            let i = 0;
            for (const msg of processedMsgs) {
                i++
                const [tags = "", content = msg.split("\n---\n")[1] || msg] = msg.split("\n---\n");
                msgs += renderTemplate(path.join(__dirname, "/paterne/articlePage.html"), {
                    CONTENT: marked.parse(content),
                    CONTENT_TITLE: getTopicValue(tags, "contenttitle") || "",
                    CONTENT_ID:i
                });
                button += renderTemplate(path.join(__dirname, "/paterne/navButton.html"), {
                    NAVIGATION_BUTTONS_NUMBER: i
                });
            }
            let headerImageUrl = getTopicValue(topic, "headerimage") || "";
            if (headerImageUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    headerImageUrl = (await refreshAttachmentUrls([headerImageUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', headerImageUrl);
                }
            }
            let cardImageUrl = getTopicValue(topic, "cardimage") || "";
            if (cardImageUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    cardImageUrl = (await refreshAttachmentUrls([cardImageUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', cardImageUrl);
                }
            }
            let logoUrl = getTopicValue(guildSettings, "logo") || "";
            if (logoUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    logoUrl = (await refreshAttachmentUrls([logoUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', logoUrl);
                }
            }
            return {
                CONTENT_TITLE: getTopicValue(topic, "contenttitle") || "Welcome to my site",
                HEADER_IMAGE: headerImageUrl,
                CONTENT: msgs,
                NAVIGATION_BUTTONS: button,
                PAGE_TITLE: guild.name,
                SOCIAL_LINKS: await sosialLink(guildSettings),
                LOGO: logoUrl,
                MENU_MESSAGE: getTopicValue(guildSettings, "menumessage") || "",
                MENU: menuCreator(guildSettings, tree, guild.id, discordMsgs.length > 0 ? discordMsgs[0][1].channel.id : "", pathParts),
            };
        },
        empty: async ({ guild, discordMsgs, topic, tree, guildSettings, pathParts }) => {

            const processedMsgs = await Promise.all(
                [...discordMsgs].map(async ([id, msg]) => await preProsessMessage(msg, tree, guild.id))
            );

            let msgs = "";
            for (const msg of processedMsgs) {
                const [tags = "", content = msg.split("\n---\n")[1] || msg] = msg.split("\n---\n");
                msgs += marked.parse(content);
            }
            let headerImageUrl = getTopicValue(topic, "headerimage") || "";
            if (headerImageUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    headerImageUrl = (await refreshAttachmentUrls([headerImageUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', headerImageUrl);
                }
            }
            let cardImageUrl = getTopicValue(topic, "cardimage") || "";
            if (cardImageUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    cardImageUrl = (await refreshAttachmentUrls([cardImageUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', cardImageUrl);
                }
            }
            let logoUrl = getTopicValue(guildSettings, "logo") || "";
            if (logoUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
                try {
                    logoUrl = (await refreshAttachmentUrls([logoUrl]))[0].refreshed;
                } catch (err) {
                    console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', logoUrl);
                }
            }
            return {
                CONTENT_TITLE: getTopicValue(topic, "contenttitle") || "Welcome to my site",
                HEADER_IMAGE: headerImageUrl,
                CONTENT: msgs,
                PAGE_TITLE: guild.name,
                SOCIAL_LINKS: await sosialLink(guildSettings),
                LOGO: logoUrl,
                MENU_MESSAGE: getTopicValue(guildSettings, "menumessage") || "",
                MENU: menuCreator(guildSettings, tree, guild.id, discordMsgs.length > 0 ? discordMsgs[0][1].channel.id : "", pathParts),
            };
        },   
    },

    /* ------------------------------ Help Syntax ---------------------------- */
    helpMessageSintax: {
        article: `description du channel (topic)(ou premier message si pas de topic):
- title: Titre de l'article (par défaut le nom du channel) [title: Mon super article]
- image: URL de l'image principale (optionnel) [image: https://exemple.com/image.jpg]
- imagealt: Texte alternatif pour l'image (optionnel) [imagealt: Description de l'image]

Le contenu de l'article sera constitué de tous les messages du channel, formatés en Markdown.
[(message 1)
    # Titre de niveau 1
    Paragraphe de texte avec **gras** et *italique*.
    ![Texte alternatif](https://exemple.com/image2.jpg)
  (message 2)
    ## Titre de niveau 2
    - Liste à puces
    - Deuxième élément
    1. Liste numérotée
  (...) ]`,

        home: `chaque message du channel sera un article sur la page d'accueil.
    [ (message x)
      -title: Titre de l'article
      -image: URL de l'image principale (optionnel)
      -imagealt: Texte alternatif pour l'image (optionnel)
      -imagepos: Position de l'image (left ou right, par défaut left)
      -description: Brève description ou extrait de l'article 
      -lien: URL vers l'article complet (vous pouvez utiliser <#channelId> pour un lien vers un channel du serveur)
    ]`,
    },

    /* ------------------------------- Assets -------------------------------- */
    assets: {
        css: ["style.css"],
        js: [],
        images: ["icon.png"],
    },

    /* ----------------------------- CSS Variables --------------------------- */
    cssVariables: {
        "--main-bg": {
            description: "Couleur de fond principale",
            default: "#f5f5f5",
            files: ["style.css"],
        },
        "--banner-bg": {
            description: "Couleur de fond de la bannière",
            default: "#2c3e50",
            files: ["style.css"],
        },
        "--banner-text": {
            description: "Couleur du texte de la bannière",
            default: "#ffffff",
            files: ["style.css"],
        },
        "--menu-bg": {
            description: "Couleur de fond du menu",
            default: "#34495e",
            files: ["style.css"],
        },
        "--menu-text": {
            description: "Couleur du texte du menu",
            default: "#ecf0f1",
            files: ["style.css"],
        },
        "--accent-color": {
            description: "Couleur d'accentuation",
            default: "#e67e22",
            files: ["style.css"],
        },
        "--font-main": {
            description: "Police principale",
            default: "Arial, sans-serif",
            files: ["style.css"],
        },
        "--max-width": {
            description: "Largeur maximale du contenu",
            default: "1000px",
            files: ["style.css"],
        },
        "--padding": {
            description: "Padding général",
            default: "1rem",
            files: ["style.css"],
        },
        "--border-radius": {
            description: "Rayon des bordures",
            default: "8px",
            files: ["style.css"],
        },
    },
};
