const marked = require("marked");
const fs = require("fs");
const { refreshAttachmentUrls, renderTemplate, preProsessMessage, getTopicValue, processArticleLink } = require("../../utils/preProsessMessage");
const console = require("../../utils/logger");
const path = require("path");
String.prototype.regex = function (pattern, replace) {
    const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern);

    const match = this.match(regex);
    if (!match) return undefined;

    if (replace) {
        // si replace est une string genre "$1", on fait manuellement la substitution
        return replace.replace(/\$(\d+)/g, (_, i) => match[i] ?? "");
    }

    return true; // équivalent de regex.test(this)
};


module.exports = {
  "name": "n01",
  "description": "site de test 01",
  "icon": "icon.png",

  "templates": {
    "default": "article",
    "pages": {
      "article": "./article.html",
      "home": "./home.html"
    },
    "partials": {
      "menu": "./paterne/menu.html",
      "articleBody": "./paterne/article.html",
      "header": "./paterne/header.html",
      "footer": "./paterne/footer.html"
    }
  },
  "convertToHtml":{
    "article": async ({guild, channel, discordMsgs, topic, tree}) => {
      //recupere tous les messages
      if (!topic && discordMsgs.length > 0) {
        topic = discordMsgs[discordMsgs.length-1].content;
      }
      const processedMsgs = await Promise.all(
          [...discordMsgs].map(([id, msg]) => preProsessMessage(msg, tree, guild.id))
      );

      let msgs = processedMsgs.join("\n\n");
      if (!topic) topic = "";
      let articleImage = getTopicValue(topic,"image") || "";
      if (articleImage.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
          try {
              articleImage = (await refreshAttachmentUrls([articleImage]))[0].refreshed;
          } catch (err) {
              console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', articleImage);
          }
      }
      //transforme les messages en html
      msgs = marked.parse(msgs);
      return {
        ARTICLE_IMAGE: articleImage,
        ARTICLE_IMAGE_ALT: getTopicValue(topic,"imagealt") || "",
        ARTICLE_TITLE: getTopicValue(topic,"title") || channel.name,
        PAGE_TITLE: getTopicValue(topic,"title") || channel.name,
        ARTICLE_CONTENT: msgs,
      }
    },
    "home": async ({guild, chanel, discordMsgs, topic, tree}) => {
      const articlesTemplateHtml = fs.readFileSync(__dirname + "/paterne/article.html", "utf-8");
      let articlesHtml = "";
      let i = 0;
      for (const [id, msg] of discordMsgs) {
        if (!msg.content || msg.content.trim().length == 0) continue; //si message vide, on ignore
        if (!getTopicValue(msg.content,"title")) continue; //si pas de title, on ignore
      if (!getTopicValue(msg.content,"lien")  ) continue; //si pas de lien, on ignore
        let articleLink = getTopicValue(msg.content,"lien");

        articleLink = processArticleLink(articleLink, tree, guild.id).path;
        //refresh les urls des images si image de discord
        let refreshedImageUrl = getTopicValue(msg.content,"image") || "";
        if (refreshedImageUrl.match(/https?:\/\/cdn\.discordapp\.com\/attachments\/\d+\/\d+\/[^\s]+/)) {
          try {
            refreshedImageUrl = (await refreshAttachmentUrls([refreshedImageUrl]))[0].refreshed;
          } catch (err) {
            console.error("Erreur lors du rafraîchissement de l'URL d'attachement :", err, 'url:', refreshedImageUrl);
          }
        }
        let article = {
          ARTICLE_TITLE: getTopicValue(msg.content,"title") || `Article ${++i}`,
          IMG_URL: refreshedImageUrl,
          IMG_ALT: getTopicValue(msg.content,"imagealt") || "",
          IMG_POS: getTopicValue(msg.content,"imagepos") === "right" ? "right" : "left",
          ARTICLE_TEXT: getTopicValue(msg.content,"description") || "",
          ARTICLE_LINK: articleLink
        }
        articlesHtml += renderTemplate(path.join(__dirname, "/paterne/article.html"), article);
      }
      return {
        ARTICLES: articlesHtml,
        PAGE_TITLE: guild.name
      }
    }

  },
  "helpMessageSintax": {
    "article": `description du channel (topic)(ou premier message si pas de topic):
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
    "home": `chaque message du channel sera un article sur la page d'accueil.
    [ (message x)
      -title: Titre de l'article
      -image: URL de l'image principale (optionnel)
      -imagealt: Texte alternatif pour l'image (optionnel)
      -imagepos: Position de l'image (left ou right, par défaut left)
      -description: Brève description ou extrait de l'article 
      -lien: URL vers l'article complet (vous pouvez utiliser <#channelId> pour un lien vers un channel du serveur)
    ]`
  },

  "assets": {
    "css": ["style.css"],
    "js": [],
    "images": ["icon.png"]
  },

  "placeholders": {
    "TITLE": {
      "description": "Le titre du site",
      "option": "string",
      "default": "Mon super site",
    },
    "DESCRIPTION": {
      "description": "La description du site",
      "option": "string",
      "default": "",
    },
    "IMG_POS": {
      "description": "Position de l'image dans les articles",
      "option": "select",
      "values": ["left", "right"],
      "default": "left",
    }
  },

  "cssVariables": {
    "--main-bg": {
      "description": "Couleur de fond principale",
      "default": "#f5f5f5",
      "files": ["style.css"]
    },
    "--banner-bg": {
      "description": "Couleur de fond de la bannière",
      "default": "#2c3e50",
      "files": ["style.css"]
    },
    "--banner-text": {
      "description": "Couleur du texte de la bannière",
      "default": "#ffffff",
      "files": ["style.css"]
    },
    "--menu-bg": {
      "description": "Couleur de fond du menu",
      "default": "#34495e",
      "files": ["style.css"]
    },
    "--menu-text": {
      "description": "Couleur du texte du menu",
      "default": "#ecf0f1",
      "files": ["style.css"]
    },
    "--accent-color": {
      "description": "Couleur d'accentuation",
      "default": "#e67e22",
      "files": ["style.css"]
    },
    "--font-main": {
      "description": "Police principale",
      "default": "Arial, sans-serif",
      "files": ["style.css"]
    },
    "--max-width": {
      "description": "Largeur maximale du contenu",
      "default": "1000px",
      "files": ["style.css"]
    },
    "--padding": {
      "description": "Padding général",
      "default": "1rem",
      "files": ["style.css"]
    },
    "--border-radius": {
      "description": "Rayon des bordures",
      "default": "8px",
      "files": ["style.css"]
    }
  },

  // "i18n": {
  //   "defaultLang": "fr",
  //   "supported": ["fr"]
  // }
}
