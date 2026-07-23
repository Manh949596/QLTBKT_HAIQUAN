const express = require("express");
const router = express.Router();

const { connectDB } = require("../config/db");
const { createSessionToken, requireSession } = require("../middleware/auth-session");

router.post("/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        const pool = await connectDB();

        const result = await pool.request()
            .input("username", username)
            .input("password_hash", password)
            .query(`
                SELECT 
                    nd.user_id,
                    nd.vai_tro_id,
                    nd.lu_doan_id,
                    nd.hai_doi_id,
                    nd.tau_id,
                    nd.nganh_id,
                    nd.username,
                    nd.ho_ten,
                    nd.cap_bac,
                    nd.chuc_vu,
                    nd.trang_thai,
                    CONVERT(varchar(10), GETDATE(), 23) AS ngay_dang_nhap,
                    vt.ten_vai_tro,
                    hd.ten_hai_doi,
                    t.ten_tau,
                    n.ten_nganh
                FROM NguoiDung nd
                INNER JOIN VaiTro vt 
                    ON nd.vai_tro_id = vt.vai_tro_id
                LEFT JOIN HaiDoi hd ON nd.hai_doi_id = hd.hai_doi_id
                LEFT JOIN Tau t ON nd.tau_id = t.tau_id
                LEFT JOIN Nganh n ON nd.nganh_id = n.nganh_id
                WHERE nd.username = @username
                AND nd.password_hash = @password_hash
                AND nd.trang_thai = 1
            `);

        if (result.recordset.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Sai tài khoản hoặc mật khẩu"
            });
        }

        const user = result.recordset[0];

        res.json({
            success: true,
            message: "Đăng nhập thành công",
            token: createSessionToken(user.user_id),
            user
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.get("/me", requireSession, (req, res) => {
    res.json({
        success: true,
        user: req.user
    });
});

module.exports = router;
