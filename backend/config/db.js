const sql = require("mssql");

const config = {
    user: "sa",
    password: "123456",
    server: "MSI",
    database: "QL_TRANG_BI_KY_THUAT",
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