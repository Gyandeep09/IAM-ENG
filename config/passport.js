const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const db = require('./db');

passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,         
    clientSecret: process.env.GOOGLE_CLIENT_SECRET, 
    callbackURL: "http://localhost:5001/api/auth/google/callback"
},
async (accessToken, refreshToken, Profiler, done) => {
    try {
        const existingUser = await db.query("SELECT * FROM users WHERE google_id = $1", [Profiler.id]);

        if (existingUser.rows.length > 0) {
            return done(null, existingUser.rows[0]);
        }

        const emailUser = await db.query("SELECT * FROM users WHERE email = $1", [Profiler.emails[0].value]);

        if (emailUser.rows.length > 0) {
            const updatedUser = await db.query(
                "UPDATE users SET google_id = $1 WHERE email = $2 RETURNING *", 
                [Profiler.id, Profiler.emails[0].value] 
            );
            return done(null, updatedUser.rows[0]);
        }

        const newUser = await db.query(
            "INSERT INTO users (email, google_id) VALUES ($1, $2) RETURNING *", 
            [Profiler.emails[0].value, Profiler.id]
        );

        done(null, newUser.rows[0]);
    } catch (error) {
        done(error, null);
    }
}));

module.exports = passport;