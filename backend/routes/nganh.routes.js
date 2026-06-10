const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

router.get("/", async (req, res) => {
    try {
        const pool = await connectDB();

        const result = await pool.request().query(`
            SELECT 
                n.nganh_id,
                n.tau_id,
                n.ten_nganh,
                n.mo_ta,
                t.ten_tau,
                t.ky_hieu_tau
            FROM Nganh n
            LEFT JOIN Tau t ON n.tau_id = t.tau_id
            ORDER BY n.nganh_id DESC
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
        const { tau_id, ten_nganh, mo_ta } = req.body;

        if (!tau_id || !ten_nganh) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập đầy đủ tàu và tên ngành"
            });
        }

        const pool = await connectDB();

        await pool.request()
            .input("tau_id", sql.Int, tau_id)
            .input("ten_nganh", sql.NVarChar, ten_nganh)
            .input("mo_ta", sql.NVarChar, mo_ta || "")
            .query(`
                INSERT INTO Nganh (tau_id, ten_nganh, mo_ta)
                VALUES (@tau_id, @ten_nganh, @mo_ta)
            `);

        res.json({
            success: true,
            message: "Thêm ngành thành công"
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
        const { tau_id, ten_nganh, mo_ta } = req.body;

        if (!tau_id || !ten_nganh) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập đầy đủ tàu và tên ngành"
            });
        }

        const pool = await connectDB();

        const result = await pool.request()
            .input("nganh_id", sql.Int, id)
            .input("tau_id", sql.Int, tau_id)
            .input("ten_nganh", sql.NVarChar, ten_nganh)
            .input("mo_ta", sql.NVarChar, mo_ta || "")
            .query(`
                UPDATE Nganh
                SET
                    tau_id = @tau_id,
                    ten_nganh = @ten_nganh,
                    mo_ta = @mo_ta
                WHERE nganh_id = @nganh_id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy ngành cần cập nhật"
            });
        }

        res.json({
            success: true,
            message: "Cập nhật ngành thành công"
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
            .input("nganh_id", sql.Int, id)
            .query(`
                SELECT
                    (SELECT COUNT(*) FROM NguoiDung WHERE nganh_id = @nganh_id) AS so_nguoi_dung,
                    (SELECT COUNT(*) FROM CongViecKeHoach WHERE nganh_id = @nganh_id) AS so_cong_viec
            `);

        const counts = related.recordset[0];
        const totalRelated = counts.so_nguoi_dung + counts.so_cong_viec;

        if (totalRelated > 0) {
            return res.status(400).json({
                success: false,
                error: "Không thể xóa vì ngành này đang có người dùng hoặc dữ liệu kế hoạch liên quan"
            });
        }

        const result = await pool.request()
            .input("nganh_id", sql.Int, id)
            .query(`
                DELETE FROM Nganh
                WHERE nganh_id = @nganh_id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy ngành cần xóa"
            });
        }

        res.json({
            success: true,
            message: "Xóa ngành thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
