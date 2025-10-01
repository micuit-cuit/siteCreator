/**
 * @file utils/processChannels.js
 * @fileoverview Transforme une liste plate de channels en une structure arborescente
 * @author micuit-Cuit
 */
const console = new (require("mi-log/miniLog"))();
/**
 * Transforme une liste plate de channels en une structure arborescente
 * en tenant compte des channels virtuels basés sur les noms commençant par "/"
 * et des channels sans parent.
 * @param {Array<{id: string, name: string, parentId: string|null, type: number}>} channels - Liste des channels Discord
 * @returns {Object} Arbre des channels
 */
function processChannels(channels) {
    const nodeById = new Map();
    channels.forEach((ch) => nodeById.set(ch.id, { ...ch, children: [] }));

    // Racine unique
    const root = nodeById.get(
        channels.find((ch) => ch.name === "/" && ch.parentId === null).id
    );

    // Fonction pour créer ou récupérer un parent à partir d'un chemin
    function ensurePath(path) {
    const parts = path.split("/").filter((p) => p);
    let currentParent = root;

    for (let i = 0; i < parts.length; i++) {
        const partName = "/" + parts[i];
        // Cherche un channel réel existant avec ce nom et parentId correct
        let node = Array.from(nodeById.values()).find(
        (n) =>
            n.name === partName &&
            (n.parentId === null || n.parentId === currentParent.id)
        );
        if (!node) {
            //recherche si un channel avec ce nom existe déjà (mais avec un parentId différent)
            const existingNode = Array.from(nodeById.values()).find(
            (n) => n.name === "/" + parts.slice(0, i + 1).join("/")
            );
            if (existingNode) {
                //si oui, on le clone avec un nouvel id et le bon parentId
                node = {
                    id: existingNode.id,
                    name: partName,
                    type: existingNode.type,
                    parentId: currentParent.id,
                    children: [],
                };
            }
            else {
                node = {
                    id: `tmp_${parts.slice(0, i + 1).join("_")}`,
                    name: partName,
                    parentId: currentParent.id,
                    children: [],
                };
            }
            nodeById.set(node.id, node);
        }
        if (!currentParent.children.includes(node))
        currentParent.children.push(node);
        currentParent = node;
    }
    return currentParent;
    }
    for (const ch of nodeById.values()) {
    if (!ch.parentId && ch.name.startsWith("/") && ch.name !== "/") {
        ensurePath(ch.name);
    }
    }
    for (const ch of nodeById.values()) {
        if (ch.name === "/") continue;
        if (ch.type === 15) continue; // ignorer les catégories
        if (ch.parentId) {
            let parent = nodeById.get(ch.parentId);
            // remonter jusqu'à un parent réel ou root
            while (parent && parent.name !== "/" && !parent.name.startsWith("/")) {
                parent = nodeById.get(parent.parentId);
            }
            if (!parent) continue;
            if (!parent.children.includes(ch)) parent.children.push(ch);
        } else if (ch.name.startsWith("/") && ch.name !== "/") {
        } else {
            // Si channel sans parent et ne commence pas par /, on peut ignorer ou attacher à root
        }
    }
    return root;
}
module.exports.default = processChannels;
module.exports = processChannels;
