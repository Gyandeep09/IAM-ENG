const jwt = require("jsonwebtoken");
const generateToken = require("../utils/generateToken");
const bcrypt = require("bcrypt");
const db = require("../config/db");

const registerUser = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res
      .status(400)
      .json({ message: "Email and password are required." });
  }

  try {
    const { rows: existingUser } = await db.query(
      "SELECT * FROM users WHERE email = $1",
      [email],
    );

    if (existingUser.length > 0) {
      return res.status(409).json({ message: "Email already in use" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const { rows: newUser } = await db.query(
      "INSERT INTO users (email, password) VALUES ($1, $2) RETURNING id, email, role, created_at",
      [email, hashedPassword],
    );

    res
      .status(201)
      .json({ message: "User registered successfully", user: newUser[0] });
  } catch (error) {
    res.status(500).json({
      message: "Server error during registration",
      details: error.message,
    });
  }
};

const loginUser = async (req, res) => {
  const { email, password } = req.body;

  const ipAddress = req.headers["x-forwarded-for"] || req.socket.remoteAddress;

  if (!email || !password) {
    return res
      .status(400)
      .json({ message: "Email and password are required." });
  }

  try {
    const { rows } = await db.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);

    if (rows.length === 0) {
      await db.query(
        "INSERT INTO login_history (email_attempted, ip_address, status) VALUES ($1, $2, $3)",
        [email, ipAddress, "FAILED_NO_USER"],
      );
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const user = rows[0];

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      await db.query(
        "INSERT INTO login_history (user_id, email_attempted, ip_address, status) VALUES ($1, $2, $3, $4)",
        [user.id, email, ipAddress, "LOCKED_OUT"],
      );
      return res.status(403).json({
        message:
          "Account temporarily locked due to too many failed attempts. Please try again later.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      const newAttemptCount = (user.failed_login_attempts || 0) + 1;

      if (newAttemptCount >= 5) {
        const lockTime = new Date(Date.now() + 15 * 60 * 1000);
        await db.query(
          "UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3",
          [newAttemptCount, lockTime, user.id],
        );

        await db.query(
          "INSERT INTO login_history (user_id, email_attempted, ip_address, status) VALUES ($1, $2, $3, $4)",
          [user.id, email, ipAddress, "LOCKED_OUT"],
        );

        return res.status(403).json({
          message:
            "Account locked due to 5 failed attempts. Please wait 15 minutes.",
        });
      } else {
        await db.query(
          "UPDATE users SET failed_login_attempts = $1 WHERE id = $2",
          [newAttemptCount, user.id],
        );

        await db.query(
          "INSERT INTO login_history (user_id, email_attempted, ip_address, status) VALUES ($1, $2, $3, $4)",
          [user.id, email, ipAddress, "FAILED"],
        );

        return res.status(401).json({
          message: `Invalid email or password. You have ${5 - newAttemptCount} attempts remaining.`,
        });
      }
    }

    await db.query(
      "UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1",
      [user.id],
    );

    await db.query(
      "INSERT INTO login_history (user_id, email_attempted, ip_address, status) VALUES ($1, $2, $3, $4)",
      [user.id, email, ipAddress, "SUCCESS"],
    );

    const accessToken = generateToken(user.id, user.role);
    const refreshToken = jwt.sign(
      { id: user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: "7d" },
    );

    await db.query("UPDATE users SET refresh_token = $1 WHERE id = $2", [
      refreshToken,
      user.id,
    ]);

    res.status(200).json({
      message: "Login successful",
      accessToken: accessToken,
      refreshToken: refreshToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Server error during login", details: error.message });
  }
};

const getMe = async (req, res) => {
  try {
    const { rows } = await db.query(
      "SELECT id, email, role, created_at FROM users WHERE id = $1",
      [req.user.id],
    );

    res.status(200).json(rows[0]);
  } catch (error) {
    res
      .status(500)
      .json({ error: "Server error fetching profile", details: error.message });
  }
};

const getAdminData = (req, res) => {
  res.status(200).json({
    message: "Welcome to the Admin Vault. You have maximum clearance.",
    adminInfo: req.user,
  });
};

const crypto = require("crypto");
const e = require("cors");

const forgotPassword = async (req, res) => {
  const { email } = req.body;
  const user = await db.query("SELECT * FROM users WHERE email = $1", [email]);

  if (user.rows.length === 0)
    return res.status(404).json({ error: "User not found" });

  const resetToken = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 15 * 60 * 1000);

  await db.query(
    "UPDATE users SET reset_password_token = $1, reset_password_expires = $2 WHERE email = $3",
    [resetToken, expires, email],
  );

  res.status(200).json({ message: "Reset token generated", resetToken });
};

const resetPassword = async (req, res) => {
  const { token, newPassword } = req.body;

  const user = await db.query(
    "SELECT * FROM users WHERE reset_password_token = $1 AND reset_password_expires > NOW()",
    [token],
  );

  if (user.rows.length === 0)
    return res.status(400).json({ error: "Token invalid or expired" });

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  await db.query(
    "UPDATE users SET password = $1, reset_password_token = NULL, reset_password_expires = NULL WHERE id = $2",
    [hashedPassword, user.rows[0].id],
  );

  res.status(200).json({ message: "Password updated successfully" });
};

const sendOtp = async (req, res) => {
  const { email, phone_number } = req.body;

  const user = await db.query("SELECT * FROM users WHERE email = $1", [email]);
  if (user.rows.length === 0)
    return res.status(404).json({ error: "User not found" });

  const otpCode = crypto.randomInt(100000, 999999).toString();
  const expires = new Date(Date.now() + 10 * 60 * 1000);

  await db.query(
    "UPDATE users SET phone_number = $1, otp_code = $2, otp_expires = $3 WHERE email = $4",
    [phone_number, otpCode, expires, email],
  );

  console.log(`\n [SMS MOCK] Sending OTP [${otpCode}] to ${phone_number}\n`);

  res.status(200).json({ message: "OTP sent successfully to " + phone_number });
};

const verifyOtp = async (req, res) => {
  const { email, otp_code } = req.body;

  const user = await db.query(
    "SELECT * FROM users WHERE email = $1 AND otp_code = $2 AND otp_expires > NOW()",
    [email, otp_code],
  );

  if (user.rows.length === 0) {
    return res.status(400).json({ error: "Invalid or expired OTP" });
  }

  await db.query(
    "UPDATE users SET otp_code = NULL, otp_expires = NULL WHERE email = $1",
    [email],
  );

  const token = generateToken(user.rows[0].id, user.rows[0].role);

  res.status(200).json({
    message: "Phone verified successfully",
    token: token,
  });
};

const refreshToken = async (req, res) => {
  const { token } = req.body;

  if (!token)
    return res.status(401).json({ message: "Refresh Token required" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const { rows } = await db.query(
      "SELECT * FROM users WHERE id = $1::int AND refresh_token = $2",
      [decoded.id, token],
    );

    if (rows.length === 0) {
      return res
        .status(403)
        .json({ message: "Invalid or expired refresh token" });
    }

    const newAccessToken = generateToken(decoded.id, rows[0].role);
    res.status(200).json({ accessToken: newAccessToken });
  } catch (error) {
    res
      .status(403)
      .json({ message: "Invalid refresh token", details: error.message });
  }
};

const logout = async (req, res) => {
  const { id } = req.user;

  await db.query("UPDATE users SET refresh_token = NULL WHERE id = $1", [id]);
  res
    .status(200)
    .json({ message: "Logged out successfully across all devices." });
};

module.exports = {
  registerUser,
  loginUser,
  getMe,
  getAdminData,
  forgotPassword,
  resetPassword,
  sendOtp,
  verifyOtp,
  refreshToken,
  logout,
};
