const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

/*
|--------------------------------------------------------------------------
| LẤY DANH SÁCH NGƯỜI DÙNG
|--------------------------------------------------------------------------
*/
router.get("/", async (req, res) => {
    try {
        const pool = await connectDB();

        const result = await pool.request().query(`
            SELECT 
                nd.user_id,
                nd.vai_tro_id,
                nd.lu_doan_id,
                nd.hai_doi_id,
                nd.tau_id,
                nd.nganh_id,
                nd.username,
                nd.password_hash,
                nd.ho_ten,
                nd.cap_bac,
                nd.chuc_vu,
                nd.trang_thai,

                vt.ten_vai_tro,
                ld.ten_lu_doan,
                hd.ten_hai_doi,
                t.ten_tau,
                n.ten_nganh

            FROM NguoiDung nd
            LEFT JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
            LEFT JOIN LuDoan ld ON nd.lu_doan_id = ld.lu_doan_id
            LEFT JOIN HaiDoi hd ON nd.hai_doi_id = hd.hai_doi_id
            LEFT JOIN Tau t ON nd.tau_id = t.tau_id
            LEFT JOIN Nganh n ON nd.nganh_id = n.nganh_id

            ORDER BY nd.user_id DESC
        `);

        res.json(result.recordset);

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

/*
|--------------------------------------------------------------------------
| THÊM NGƯỜI DÙNG
|--------------------------------------------------------------------------
*/
router.post("/", async (req, res) => {
    try {
        const {
            vai_tro_id,
            lu_doan_id,
            hai_doi_id,
            tau_id,
            nganh_id,
            username,
            password_hash,
            ho_ten,
            cap_bac,
            chuc_vu
        } = req.body;

        const pool = await connectDB();

        await pool.request()
            .input("vai_tro_id", sql.Int, vai_tro_id)
            .input("lu_doan_id", sql.Int, lu_doan_id || null)
            .input("hai_doi_id", sql.Int, hai_doi_id || null)
            .input("tau_id", sql.Int, tau_id || null)
            .input("nganh_id", sql.Int, nganh_id || null)
            .input("username", sql.VarChar, username)
            .input("password_hash", sql.VarChar, password_hash)
            .input("ho_ten", sql.NVarChar, ho_ten)
            .input("cap_bac", sql.NVarChar, cap_bac || "")
            .input("chuc_vu", sql.NVarChar, chuc_vu || "")
            .query(`
                INSERT INTO NguoiDung
                (
                    vai_tro_id,
                    lu_doan_id,
                    hai_doi_id,
                    tau_id,
                    nganh_id,
                    username,
                    password_hash,
                    ho_ten,
                    cap_bac,
                    chuc_vu,
                    trang_thai
                )
                VALUES
                (
                    @vai_tro_id,
                    @lu_doan_id,
                    @hai_doi_id,
                    @tau_id,
                    @nganh_id,
                    @username,
                    @password_hash,
                    @ho_ten,
                    @cap_bac,
                    @chuc_vu,
                    1
                )
            `);

        res.json({
            success: true,
            message: "Thêm người dùng thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

/*
|--------------------------------------------------------------------------
| CẬP NHẬT NGƯỜI DÙNG
|--------------------------------------------------------------------------
*/
router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const {
            vai_tro_id,
            lu_doan_id,
            hai_doi_id,
            tau_id,
            nganh_id,
            username,
            password_hash,
            ho_ten,
            cap_bac,
            chuc_vu,
            trang_thai
        } = req.body;

        const pool = await connectDB();

        await pool.request()
            .input("user_id", sql.Int, id)
            .input("vai_tro_id", sql.Int, vai_tro_id)
            .input("lu_doan_id", sql.Int, lu_doan_id || null)
            .input("hai_doi_id", sql.Int, hai_doi_id || null)
            .input("tau_id", sql.Int, tau_id || null)
            .input("nganh_id", sql.Int, nganh_id || null)
            .input("username", sql.VarChar, username)
            .input("password_hash", sql.VarChar, password_hash)
            .input("ho_ten", sql.NVarChar, ho_ten)
            .input("cap_bac", sql.NVarChar, cap_bac || "")
            .input("chuc_vu", sql.NVarChar, chuc_vu || "")
            .input("trang_thai", sql.Bit, trang_thai)
            .query(`
                UPDATE NguoiDung
                SET
                    vai_tro_id = @vai_tro_id,
                    lu_doan_id = @lu_doan_id,
                    hai_doi_id = @hai_doi_id,
                    tau_id = @tau_id,
                    nganh_id = @nganh_id,
                    username = @username,
                    password_hash = @password_hash,
                    ho_ten = @ho_ten,
                    cap_bac = @cap_bac,
                    chuc_vu = @chuc_vu,
                    trang_thai = @trang_thai
                WHERE user_id = @user_id
            `);

        res.json({
            success: true,
            message: "Cập nhật người dùng thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

/*
|--------------------------------------------------------------------------
| KHÓA TÀI KHOẢN
|--------------------------------------------------------------------------
*/
router.put("/khoa/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const pool = await connectDB();

        await pool.request()
            .input("user_id", sql.Int, id)
            .query(`
                UPDATE NguoiDung
                SET trang_thai = 0
                WHERE user_id = @user_id
            `);

        res.json({
            success: true,
            message: "Khóa tài khoản thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

/*
|--------------------------------------------------------------------------
| MỞ KHÓA TÀI KHOẢN
|--------------------------------------------------------------------------
*/
router.put("/mokhoa/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const pool = await connectDB();

        await pool.request()
            .input("user_id", sql.Int, id)
            .query(`
                UPDATE NguoiDung
                SET trang_thai = 1
                WHERE user_id = @user_id
            `);

        res.json({
            success: true,
            message: "Mở khóa tài khoản thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;