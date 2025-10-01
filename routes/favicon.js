const express = require('express');
const path = require('path');
const router = express.Router();
const console = require('../utils/logger');

console.debug("(3) Favicon route loaded");
router.get('/favicon.ico', (req, res, next) => {
    const referrer = req.get('referer');
    if (referrer) {
        const match = referrer.match(/\/([0-9]{17,19})(\/|$)/);
        if (match) {
            const discordId = match[1];
            console.log(`Redirecting to favicon of guild ${discordId}`);
            req.url = `/${discordId}/favicon.ico`;
            next();
            return;
        }
    }
    res.sendFile(path.join(__dirname, '..', 'defaultIcon.webp'));
});

module.exports = router;
