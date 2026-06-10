const express = require("express");
const router = express.Router();

const { connectDB } = require("../config/db");

router.get("/", async (req, res) => {
    try {
        const pool = await connectDB();

        const result = await pool.request().query(`
            SELECT *
            FROM VaiTro
            ORDER BY vai_tro_id
        `);

        res.json(result.recordset);

    } catch (err) {
        res.status(500).json({
            error: err.message
        });
    }
});

module.exports = router;