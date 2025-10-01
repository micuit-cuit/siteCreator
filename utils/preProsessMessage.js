/**
 * @file utils/preProsessMessage.js
 * @description Fonctions utilitaires pour le traitement des messages Discord
 * @author micuit-Cuit
 */
const fs = require("fs");
const path = require("path");
const console = require("./logger");


/**
 * Rafraîchit les URLs d'attachements Discord expirées via l'API Discord.
 * Note: Cette API n'est pas officiellement documentée par Discord.
 * @async
 * @param {string[]} urls - Liste des URLs d'attachements Discord à rafraîchir
 * @returns {Promise<Array<{original: string, refreshed: string}>>}
 * @throws {Error} Si la requête à l'API Discord échoue
 * @example
 * const refreshed = await refreshAttachmentUrls([
 *   "https://cdn.discordapp.com/attachments/123456789012345678/987654321098765432/file.png",
 *   "https://cdn.discordapp.com/attachments/123456789012345678/876543210987654321/image.jpg"
 * ]);
 * console.log(refreshed);
 * // [
 * //   { original: "https://cdn.discordapp.com/attachments/123456789012345678/987654321098765432/file.png", refreshed: "https://new.url/for/file.png" },
 * //   { original: "https://cdn.discordapp.com/attachments/123456789012345678/876543210987654321/image.jpg", refreshed: "https://new.url/for/image.jpg" }
 * // ]
 */
async function refreshAttachmentUrls(urls) { // cette api n'est pas documentée par discord, ni suportée par discord.js
    const res = await fetch("https://discord.com/api/v9/attachments/refresh-urls", {
        method: "POST",
        headers: {
            "Authorization": `Bot ${process.env.DISCORD}`,
            "Content-Type": "application/json",
            "User-Agent": "discord.js (14.x)"// aparemment discord a besoin de ça, mais d'après mes tests sa marche sans
        },
        body: JSON.stringify({
            attachment_urls: urls
        })
    });

    if (!res.ok) {
        throw new Error(`Erreur Discord API: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    return data.refreshed_urls;
}

/**
 * Récupère une valeur dans un topic Discord au format `clé: valeur`
 * @param {string} topic - Contenu du topic
 * @param {string} key - Clé à rechercher
 * @returns {string}
 * @example
 * getTopicValue("title: Mon titre\ndescription: Ma description", "title"); // "Mon titre"
 * getTopicValue("title: Mon titre\ndescription: Ma description", "description"); // "Ma description"
 * getTopicValue("title: Mon titre\ndescription: Ma description", "image"); // ""
 */
function getTopicValue(topic, key) {
    return (topic.split("\n").find((l) => l.trim().toLowerCase().startsWith(key.toLowerCase()))?.replace(new RegExp(`^${key}:?`, "i"), "")?.trim() || "");
}

/**
 * Rend un template en remplaçant les placeholders {{\$KEY}} par les valeurs fournies.
 *
 * Les placeholders doivent être au format `{{\$KEY}}` dans le fichier template.
 *
 * @param {string} filePath - Chemin vers le fichier template
 * @param {Object.<string, string>} data - Objet contenant les paires clé/valeur pour le remplacement
 * @returns {string} Contenu du template avec les valeurs remplacées
 *
 * @example
 * const rendered = renderTemplate("template.html", { TITLE: "Mon Titre", CONTENT: "Mon Contenu" });
 * console.log(rendered);
 * // Contenu de template.html avec {{\$TITLE}} remplacé par "Mon Titre" et {{\$CONTENT}} par "Mon Contenu"
 */
function renderTemplate(filePath, data) {
    // Résoudre le chemin à partir du fichier courant
    let template = fs.readFileSync(filePath, "utf-8");

    // Remplacer tous les placeholders
    for (const key in data) {
        const regex = new RegExp(`\\{\\{\\$${key}\\}\\}`, "g");
        template = template.replace(regex, data[key]);
    }

    return template;
}

/**
 * Trouve le chemin complet vers un nœud ayant l'ID donné dans une structure arborescente.
 *
 * Fonction récursive qui parcourt les enfants de chaque nœud jusqu'à trouver l'ID recherché.
 *
 * @param {Object} node - Nœud courant. Doit avoir la structure : { id, name, children }.
 * @param {string|number} targetId - ID du nœud à rechercher
 * @param {Array<string>} [path=[]] - Chemin accumulé (utilisé en interne lors de la récursion)
 * @returns {string|null} Chemin complet sous forme "racine/sous-noeud/..." ou null si non trouvé
 *
 * @example
 * const tree = {
 *   id: 1,
 *   name: "racine",
 *   children: [
 *     { id: 2, name: "enfant1", children: [] },
 *     { id: 3, name: "enfant2", children: [] }
 *   ]
 * };
 * console.log(findPathById(tree, 3)); // "racine/enfant2"
 */
function findPathById(node, targetId, path = []) {
    let currentPath = [...path, node.name];
    if (node.id === targetId) {
        return currentPath.join("/");
    }
    for (const child of node.children || []) {
        const result = findPathById(child, targetId, currentPath);
        if (result) return result;
    }

    return null; 
}


/**
 * Traite un lien d'article pour le convertir en chemin d'arbre ou en lien d'erreur.
 * Si le lien est une URL Discord, il est converti en <#ID> puis en chemin via l'arbre.
 * @param {string} link - Lien à traiter (URL Discord ou <#ID>)
 * @param {Object} tree - Arbre de structure pour retrouver le chemin du salon
 * @param {string} guildId - ID du serveur Discord (utilisé pour construire le chemin final)
 * @returns {path: string, name: string} Objet avec le chemin complet et le nom du salon, ou un lien d'erreur
 */
function processArticleLink(link, tree, guildId) {
    const discordUrlMatch = link.match(/https?:\/\/discord\.com\/channels\/\d+\/(\d{17,20})$/);
    if (discordUrlMatch) {
       link = `<#${discordUrlMatch[1]}>`;
    }

    const channelMatch = link.match(/^<#(\d+)>$/);
    if (channelMatch) {
        link = findPathById(tree, channelMatch[1]);
            if (!link) {
                link = "/error?message=invalide%20chanel";
            }
        } else if (link.length === 0) {
        link = "/error?message=invalide%20url";
    }
    return {path: "/"+ path.join(guildId , link), name: path.basename(link) };
}

/**
 * Pré-traite le contenu d'un message Discord pour convertir les liens Discord en chemins internes,
 * rafraîchir les URLs d'attachements expirées et ajouter les attachments au contenu.
 * @async
 * @param {Object} msg - Message Discord à traiter
 * @param {Object} tree - Arbre de structure pour retrouver les chemins des salons
 * @param {string} guildId - ID du serveur Discord
 * @returns {Promise<string>} Contenu du message pré-traité
 */
async function preProsessMessage(msg, tree, guildId) {
    let content = msg.content;

    // Regex pour détecter les liens Markdown, URLs Discord simples et mentions <#ID>
    const markdownLinkRegex = /\[([^\]]+)\]\((https?:\/\/discord\.com\/channels\/\d+\/\d{17,20})\)/g;
    const discordUrlRegex = /https?:\/\/discord\.com\/channels\/\d+\/(\d{17,20})/g;
    const discordIdRegex = /<#(\d{17,20})>/g;
    console.log("imageRegex", content);

    // Gestion des liens Markdown Discord
    content = content.replace(markdownLinkRegex, (fullMatch, text, url) => {
        const replacement = processArticleLink(url, tree, guildId);
        return replacement.path.startsWith("/error") ? fullMatch : `[${text}](${replacement.path})`;
    });
    console.log("imageRegex", content);

    // Gestion des URLs Discord simples
    content = content.replace(discordUrlRegex, (fullMatch) => {
        const replacement = processArticleLink(fullMatch, tree, guildId);
        return replacement.path.startsWith("/error")
            ? `<a href='${fullMatch}'>${fullMatch}</a>`
            : `<a href='${replacement.path}'>${replacement.name}</a>`;
    });
    console.log("imageRegex", content);

    // Gestion des mentions <#ID>
    content = content.replace(discordIdRegex, (fullMatch) => {
        const replacement = processArticleLink(fullMatch, tree, guildId);
        return replacement.path.startsWith("/error")
            ? `<a href='${fullMatch}'>${fullMatch}</a>`
            : `<a href='${replacement.path}'>${replacement.name}</a>`;
    });

    //gestion des lien d'images
    // Gestion des liens d'images Discord
    const imageRegex = /https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/g;
    const imageUrls = [...content.matchAll(imageRegex)].map(match => match[0]);

    if (imageUrls.length > 0) {
        try {
            const refreshedUrls = await refreshAttachmentUrls(imageUrls);
            for (const { original, refreshed } of refreshedUrls) {
                content = content.replace(new RegExp(original, 'g'), refreshed);
            }
        } catch (err) {
            console.error("Erreur lors du rafraîchissement des URLs d'attachements :", err);
        }
    }

    // Gestion des attachments du message
    if (msg.attachments && msg.attachments.size > 0) {
        for (const attachment of msg.attachments.values()) {
            content += `\n<img src="${attachment.url}" alt="${attachment.name}"\>`;
        }
    }

    return content;
}

        
    

module.exports = {
    refreshAttachmentUrls,
    getTopicValue,
    renderTemplate,
    findPathById,
    processArticleLink,
    preProsessMessage,
};