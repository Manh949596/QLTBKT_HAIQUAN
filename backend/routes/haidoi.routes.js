const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

// Lấy danh sách hải đội
router.get("/", async (req, res) => {
    try {
        const pool = await connectDB();

        const result = await pool.request().query(`
            SELECT 
                hd.hai_doi_id,
                hd.lu_doan_id,
                hd.ten_hai_doi,
                hd.mo_ta,
                ld.ten_lu_doan
            FROM HaiDoi hd
            LEFT JOIN LuDoan ld ON hd.lu_doan_id = ld.lu_doan_id
            ORDER BY hd.hai_doi_id DESC
        `);

        res.json(result.recordset);

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// Thêm hải đội
router.post("/", async (req, res) => {
    try {
        const { lu_doan_id, ten_hai_doi, mo_ta } = req.body;

        const pool = await connectDB();

        await pool.request()
            .input("lu_doan_id", sql.Int, lu_doan_id)
            .input("ten_hai_doi", sql.NVarChar, ten_hai_doi)
            .input("mo_ta", sql.NVarChar, mo_ta || "")
            .query(`
                INSERT INTO HaiDoi (lu_doan_id, ten_hai_doi, mo_ta)
                VALUES (@lu_doan_id, @ten_hai_doi, @mo_ta)
            `);

        res.json({
            success: true,
            message: "Thêm hải đội thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// Sửa hải đội
router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { lu_doan_id, ten_hai_doi, mo_ta } = req.body;

        const pool = await connectDB();

        await pool.request()
            .input("hai_doi_id", sql.Int, id)
            .input("lu_doan_id", sql.Int, lu_doan_id)
            .input("ten_hai_doi", sql.NVarChar, ten_hai_doi)
            .input("mo_ta", sql.NVarChar, mo_ta || "")
            .query(`
                UPDATE HaiDoi
                SET 
                    lu_doan_id = @lu_doan_id,
                    ten_hai_doi = @ten_hai_doi,
                    mo_ta = @mo_ta
                WHERE hai_doi_id = @hai_doi_id
            `);

        res.json({
            success: true,
            message: "Cập nhật hải đội thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// Xóa hải đội
router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const pool = await connectDB();

        await pool.request()
            .input("hai_doi_id", sql.Int, id)
            .query(`
                DELETE FROM HaiDoi
                WHERE hai_doi_id = @hai_doi_id
            `);

        res.json({
            success: true,
            message: "Xóa hải đội thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;