const { Pool } = require('pg');
require('dotenv').config();

const db = new Pool({
    connectionString: process.env.DATABASE_URL,
});

const initializeDatabase = async () => {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                role VARCHAR(50) DEFAULT 'user',
                is_active BOOLEAN DEFAULT true,
                reset_password_token VARCHAR(255),
                reset_password_expires TIMESTAMP,
                last_login TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await db.query(`
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS reset_password_token VARCHAR(255),
            ADD COLUMN IF NOT EXISTS reset_password_expires TIMESTAMP;
        `);

        await db.query(`
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20) UNIQUE,
            ADD COLUMN IF NOT EXISTS otp_code VARCHAR(10),
            ADD COLUMN IF NOT EXISTS otp_expires TIMESTAMP;
        `);

        await db.query(`
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS google_id VARCHAR(255) UNIQUE;
            
            ALTER TABLE users ALTER COLUMN password DROP NOT NULL;
            `)


        console.log("IAM Database: 'users' table verified successfully.");
    } catch (error) {
        console.error("Failed to create IAM database tables:", error.message);
    }
};

initializeDatabase();

module.exports = db;