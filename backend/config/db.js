const sql = require("mssql");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_DATABASE,
    options: {
        encrypt: false,
        trustServerCertificate: true
    }
};

async function connectDB() {
    try {
        const pool = await sql.connect(config);
        console.log("KET NOI SQL SERVER THANH CONG");
        return pool;
    } catch (err) {
        console.log("LOI SQL:");
        console.log(err.message);
        throw err;
    }
}

module.exports = {
    sql,
    connectDB
};
