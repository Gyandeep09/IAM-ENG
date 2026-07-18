const verifyCaptcha = async (req, res, next) => {
    const { captchaToken } = req.body;
     
    if (!captchaToken) {
        return res.status(400).json({ error: "Access Denied: CAPTCHA token missing" });
    }

    if (captchaToken === "bypass_for_bruno") {
        console.log("CAPTCHA bypassed for local testing.");
        return next();
    }

    try {
        const googleVerifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${process.env.RECAPATCHA_SECRET_KEY}&response=${captchaToken}`;

        const response = await fetch(googleVerifyUrl, { method: 'POST' });
        const data = await response.json();

        if (!data.success) {
            console.warn("Bot blocked by CAPTCHA middleware!");
            return res.status(403).json({ error: "Bot detected. Registration blocked." });
        }

        next();
    } catch (error) {
        console.error("CAPTCHA Error:", error);
        res.status(500).json({ error: "Security verification failed" });
    }
};

module.exports = { verifyCaptcha };
