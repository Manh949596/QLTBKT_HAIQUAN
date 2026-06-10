const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

router.get("/", async (req, res) => {
    try {
        const pool = await connectDB();

        const result = await pool.request().query(`
            SELECT 
                t.tau_id,
                t.hai_doi_id,
                t.ten_tau,
                t.ky_hieu_tau,
                t.mo_ta,
                hd.ten_hai_doi
            FROM Tau t
            LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
            ORDER BY t.tau_id DESC
        `);

        res.json(result.recordset);

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.post("/", async (req, res) => {
    try {
        const { hai_doi_id, ten_tau, ky_hieu_tau, mo_ta } = req.body;

        if (!hai_doi_id || !ten_tau || !ky_hieu_tau) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập đầy đủ hải đội, tên tàu và ký hiệu tàu"
            });
        }

        const pool = await connectDB();

        await pool.request()
            .input("hai_doi_id", sql.Int, hai_doi_id)
            .input("ten_tau", sql.NVarChar, ten_tau)
            .input("ky_hieu_tau", sql.NVarChar, ky_hieu_tau)
            .input("mo_ta", sql.NVarChar, mo_ta || "")
            .query(`
                INSERT INTO Tau (hai_doi_id, ten_tau, ky_hieu_tau, mo_ta)
                VALUES (@hai_doi_id, @ten_tau, @ky_hieu_tau, @mo_ta)
            `);

        res.json({
            success: true,
            message: "Thêm tàu thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { hai_doi_id, ten_tau, ky_hieu_tau, mo_ta } = req.body;

        if (!hai_doi_id || !ten_tau || !ky_hieu_tau) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập đầy đủ hải đội, tên tàu và ký hiệu tàu"
            });
        }

        const pool = await connectDB();

        const result = await pool.request()
            .input("tau_id", sql.Int, id)
            .input("hai_doi_id", sql.Int, hai_doi_id)
            .input("ten_tau", sql.NVarChar, ten_tau)
            .input("ky_hieu_tau", sql.NVarChar, ky_hieu_tau)
            .input("mo_ta", sql.NVarChar, mo_ta || "")
            .query(`
                UPDATE Tau
                SET
                    hai_doi_id = @hai_doi_id,
                    ten_tau = @ten_tau,
                    ky_hieu_tau = @ky_hieu_tau,
                    mo_ta = @mo_ta
                WHERE tau_id = @tau_id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy tàu cần cập nhật"
            });
        }

        res.json({
            success: true,
            message: "Cập nhật tàu thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const related = await pool.request()
            .input("tau_id", sql.Int, id)
            .query(`
                SELECT
                    (SELECT COUNT(*) FROM Nganh WHERE tau_id = @tau_id) AS so_nganh,
                    (SELECT COUNT(*) FROM NguoiDung WHERE tau_id = @tau_id) AS so_nguoi_dung,
                    (SELECT COUNT(*) FROM CongViecKeHoach WHERE tau_id = @tau_id) AS so_cong_viec
            `);

        const counts = related.recordset[0];
        const totalRelated =
            counts.so_nganh + counts.so_nguoi_dung + counts.so_cong_viec;

        if (totalRelated > 0) {
            return res.status(400).json({
                success: false,
                error: "Không thể xóa vì tàu này đang có ngành hoặc dữ liệu liên quan"
            });
        }

        const result = await pool.request()
            .input("tau_id", sql.Int, id)
            .query(`
                DELETE FROM Tau
                WHERE tau_id = @tau_id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy tàu cần xóa"
            });
        }

        res.json({
            success: true,
            message: "Xóa tàu thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
