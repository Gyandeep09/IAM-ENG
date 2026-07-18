const generateToken = require('../utils/generateToken');
const bcrypt = require('bcrypt');
const db = require('../config/db');

const registerUser = async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    try {
        const { rows: existingUser } = await db.query('SELECT * FROM users WHERE email = $1', [email]);

        if (existingUser.length > 0) {
            return res.status(409).json({ message: "Email already in use" });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const { rows: newUser } = await db.query(
            "INSERT INTO users (email, password) VALUES ($1, $2) RETURNING id, email, role, created_at", [email, hashedPassword]
        );
        
        res.status(201).json({ message: "User registered successfully", user: newUser[0] 
        });

    } catch (error) {
        res.status(500).json({ message: "Server error during registration", details: error.message });
    }
};

const loginUser = async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    try {
        const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);

        if (rows.length === 0) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        const user = rows[0];
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        const token = generateToken(user.id, user.role);
        res.status(200).json({ 
            message: "Login successful", 
            token: token,
            user: {
                id: user.id,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        res.status(500).json({ message: "Server error during login", details: error.message });
    }
};

const getMe = async (req, res) => {
    try {
        
        const { rows } = await db.query(
            "SELECT id, email, role, created_at FROM users WHERE id = $1", 
            [req.user.id]
        );
        
        res.status(200).json(rows[0]);
    } catch (error) {
        res.status(500).json({ error: "Server error fetching profile", details: error.message });
    }
};

const getAdminData = (req, res) => {
    res.status(200).json({ message: "Welcome to the Admin Vault. You have maximum clearance.",
        adminInfo: req.user
     });
    };

const crypto = require('crypto'); 

const forgotPassword = async (req, res) => {
    const { email } = req.body;
    const user = await db.query("SELECT * FROM users WHERE email = $1", [email]);
    
    if (user.rows.length === 0) return res.status(404).json({ error: "User not found" });

    const resetToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 15 * 60 * 1000); 

    await db.query(
        "UPDATE users SET reset_password_token = $1, reset_password_expires = $2 WHERE email = $3",
        [resetToken, expires, email]
    );

    res.status(200).json({ message: "Reset token generated", resetToken }); 
};

const resetPassword = async (req, res) => {
    const { token, newPassword } = req.body;
    
    const user = await db.query(
        "SELECT * FROM users WHERE reset_password_token = $1 AND reset_password_expires > NOW()", 
        [token]
    );

    if (user.rows.length === 0) return res.status(400).json({ error: "Token invalid or expired" });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    await db.query(
        "UPDATE users SET password = $1, reset_password_token = NULL, reset_password_expires = NULL WHERE id = $2",
        [hashedPassword, user.rows[0].id]
    );

    res.status(200).json({ message: "Password updated successfully" });
};

const sendOtp = async (req, res) => {
    const { email, phone_number } = req.body;
    
    const user = await db.query("SELECT * FROM users WHERE email = $1", [email]);
    if (user.rows.length === 0) return res.status(404).json({ error: "User not found" });

    const otpCode = crypto.randomInt(100000, 999999).toString();
    const expires = new Date(Date.now() + 10 * 60 * 1000); 

    await db.query(
        "UPDATE users SET phone_number = $1, otp_code = $2, otp_expires = $3 WHERE email = $4",
        [phone_number, otpCode, expires, email]
    );

    console.log(`\n [SMS MOCK] Sending OTP [${otpCode}] to ${phone_number}\n`);

    res.status(200).json({ message: "OTP sent successfully to " + phone_number });
};

const verifyOtp = async (req, res) => {
    const { email, otp_code } = req.body;

    const user = await db.query(
        "SELECT * FROM users WHERE email = $1 AND otp_code = $2 AND otp_expires > NOW()",
        [email, otp_code]
    );

    if (user.rows.length === 0) {
        return res.status(400).json({ error: "Invalid or expired OTP" });
    }

    await db.query(
        "UPDATE users SET otp_code = NULL, otp_expires = NULL WHERE email = $1",
        [email]
    );

    const token = generateToken(user.rows[0].id, user.rows[0].role);

    res.status(200).json({ 
        message: "Phone verified successfully", 
        token: token 
    });
};



module.exports = { registerUser, loginUser, getMe, getAdminData, forgotPassword, resetPassword, sendOtp, verifyOtp };