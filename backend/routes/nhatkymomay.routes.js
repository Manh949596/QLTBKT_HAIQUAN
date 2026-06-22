const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { getRequestUserId, getTrangBiAccess } = require("./trangbi-access");

async function ensureNhatKyMoMayTable(pool) {
    await pool.request().query(`
        IF OBJECT_ID('NhatKyMoMay', 'U') IS NULL
        BEGIN
            CREATE TABLE NhatKyMoMay
            (
                operation_id INT IDENTITY(1,1) PRIMARY KEY,
                trang_bi_id INT NOT NULL,
                nguoi_thuc_hien_id INT NOT NULL,
                ngay_mo_may DATETIME NOT NULL,
                ly_do_mo_may NVARCHAR(500),
                che_do_lam_viec NVARCHAR(200),
                so_gio_hoat_dong DECIMAL(10,2),
                tinh_trang_ky_thuat NVARCHAR(200),
                hong_hoc_phat_hien NVARCHAR(MAX),
                ghi_chu NVARCHAR(MAX),
                FOREIGN KEY (trang_bi_id)
                    REFERENCES TrangBiKyThuat(trang_bi_id),
                FOREIGN KEY (nguoi_thuc_hien_id)
                    REFERENCES NguoiDung(user_id)
            )
        END
    `);
}

async function requireAccess(pool, req, res, trangBiId) {
    const access = await getTrangBiAccess(pool, getRequestUserId(req), trangBiId);

    if (!access.allowed) {
        res.status(access.status).json({
            success: false,
            error: access.error
        });
        return false;
    }

    return true;
}

async function getOperation(pool, operationId) {
    const result = await pool.request()
        .input("operation_id", sql.Int, operationId)
        .query(`
            SELECT operation_id, trang_bi_id
            FROM NhatKyMoMay
            WHERE operation_id = @operation_id
        `);

    return result.recordset[0];
}

router.get("/trangbi/:trangBiId", async (req, res) => {
    try {
        const { trangBiId } = req.params;
        const keyword = String(req.query.keyword || "").trim();
        const ngayMoMay = req.query.ngay_mo_may || "";
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 5, 1), 50);
        const offset = (page - 1) * limit;

        const pool = await connectDB();
        await ensureNhatKyMoMayTable(pool);

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        const request = pool.request()
            .input("trang_bi_id", sql.Int, trangBiId)
            .input("keyword", sql.NVarChar, `%${keyword}%`)
            .input("ngay_mo_may", sql.Date, ngayMoMay || null)
            .input("offset", sql.Int, offset)
            .input("limit", sql.Int, limit);

        const result = await request.query(`
            SELECT
                COUNT(*) OVER() AS total_count,
                nk.operation_id,
                nk.trang_bi_id,
                tb.ma_trang_bi,
                tb.ten_trang_bi,
                nk.nguoi_thuc_hien_id,
                nd.ho_ten AS nguoi_thuc_hien,
                nk.ngay_mo_may,
                nk.ly_do_mo_may,
                nk.che_do_lam_viec,
                nk.so_gio_hoat_dong,
                nk.tinh_trang_ky_thuat,
                nk.hong_hoc_phat_hien,
                nk.ghi_chu
            FROM NhatKyMoMay nk
            INNER JOIN TrangBiKyThuat tb ON nk.trang_bi_id = tb.trang_bi_id
            LEFT JOIN NguoiDung nd ON nk.nguoi_thuc_hien_id = nd.user_id
            WHERE nk.trang_bi_id = @trang_bi_id
              AND (
                @keyword = N'%%'
                OR tb.ma_trang_bi LIKE @keyword
                OR tb.ten_trang_bi LIKE @keyword
              )
              AND (
                @ngay_mo_may IS NULL
                OR CAST(nk.ngay_mo_may AS DATE) = @ngay_mo_may
              )
            ORDER BY nk.ngay_mo_may DESC, nk.operation_id DESC
            OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
        `);

        const total = result.recordset[0]?.total_count || 0;

        res.json({
            data: result.recordset.map(({ total_count, ...item }) => item),
            total,
            page,
            limit
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.post("/", async (req, res) => {
    try {
        const {
            trang_bi_id,
            ngay_mo_may,
            ly_do_mo_may,
            che_do_lam_viec,
            so_gio_hoat_dong,
            tinh_trang_ky_thuat,
            hong_hoc_phat_hien,
            ghi_chu
        } = req.body;
        const userId = getRequestUserId(req);

        if (!trang_bi_id || !userId || !ngay_mo_may) {
            return res.status(400).json({
                success: false,
                error: "Vui lÃ²ng chá»n trang bá»‹, ngÆ°á»i thá»±c hiá»‡n vÃ  ngÃ y má»Ÿ mÃ¡y"
            });
        }

        const pool = await connectDB();
        await ensureNhatKyMoMayTable(pool);

        if (!(await requireAccess(pool, req, res, trang_bi_id))) return;

        await pool.request()
            .input("trang_bi_id", sql.Int, trang_bi_id)
            .input("nguoi_thuc_hien_id", sql.Int, userId)
            .input("ngay_mo_may", sql.DateTime, ngay_mo_may)
            .input("ly_do_mo_may", sql.NVarChar, ly_do_mo_may || "")
            .input("che_do_lam_viec", sql.NVarChar, che_do_lam_viec || "")
            .input("so_gio_hoat_dong", sql.Decimal(10, 2), so_gio_hoat_dong || null)
            .input("tinh_trang_ky_thuat", sql.NVarChar, tinh_trang_ky_thuat || "")
            .input("hong_hoc_phat_hien", sql.NVarChar, hong_hoc_phat_hien || "")
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                INSERT INTO NhatKyMoMay
                (
                    trang_bi_id,
                    nguoi_thuc_hien_id,
                    ngay_mo_may,
                    ly_do_mo_may,
                    che_do_lam_viec,
                    so_gio_hoat_dong,
                    tinh_trang_ky_thuat,
                    hong_hoc_phat_hien,
                    ghi_chu
                )
                VALUES
                (
                    @trang_bi_id,
                    @nguoi_thuc_hien_id,
                    @ngay_mo_may,
                    @ly_do_mo_may,
                    @che_do_lam_viec,
                    @so_gio_hoat_dong,
                    @tinh_trang_ky_thuat,
                    @hong_hoc_phat_hien,
                    @ghi_chu
                )
            `);

        res.json({
            success: true,
            message: "ThÃªm nháº­t kÃ½ má»Ÿ mÃ¡y thÃ nh cÃ´ng"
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
        const {
            ngay_mo_may,
            ly_do_mo_may,
            che_do_lam_viec,
            so_gio_hoat_dong,
            tinh_trang_ky_thuat,
            hong_hoc_phat_hien,
            ghi_chu
        } = req.body;
        const userId = getRequestUserId(req);

        if (!userId || !ngay_mo_may) {
            return res.status(400).json({
                success: false,
                error: "Vui lÃ²ng nháº­p ngÃ y má»Ÿ mÃ¡y"
            });
        }

        const pool = await connectDB();
        await ensureNhatKyMoMayTable(pool);

        const operation = await getOperation(pool, id);
        if (!operation) {
            return res.status(404).json({
                success: false,
                error: "KhÃ´ng tÃ¬m tháº¥y nháº­t kÃ½ má»Ÿ mÃ¡y cáº§n cáº­p nháº­t"
            });
        }

        if (!(await requireAccess(pool, req, res, operation.trang_bi_id))) return;

        await pool.request()
            .input("operation_id", sql.Int, id)
            .input("ngay_mo_may", sql.DateTime, ngay_mo_may)
            .input("ly_do_mo_may", sql.NVarChar, ly_do_mo_may || "")
            .input("che_do_lam_viec", sql.NVarChar, che_do_lam_viec || "")
            .input("so_gio_hoat_dong", sql.Decimal(10, 2), so_gio_hoat_dong || null)
            .input("tinh_trang_ky_thuat", sql.NVarChar, tinh_trang_ky_thuat || "")
            .input("hong_hoc_phat_hien", sql.NVarChar, hong_hoc_phat_hien || "")
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                UPDATE NhatKyMoMay
                SET
                    ngay_mo_may = @ngay_mo_may,
                    ly_do_mo_may = @ly_do_mo_may,
                    che_do_lam_viec = @che_do_lam_viec,
                    so_gio_hoat_dong = @so_gio_hoat_dong,
                    tinh_trang_ky_thuat = @tinh_trang_ky_thuat,
                    hong_hoc_phat_hien = @hong_hoc_phat_hien,
                    ghi_chu = @ghi_chu
                WHERE operation_id = @operation_id
            `);

        res.json({
            success: true,
            message: "Cáº­p nháº­t nháº­t kÃ½ má»Ÿ mÃ¡y thÃ nh cÃ´ng"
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
        await ensureNhatKyMoMayTable(pool);

        const operation = await getOperation(pool, id);
        if (!operation) {
            return res.status(404).json({
                success: false,
                error: "KhÃ´ng tÃ¬m tháº¥y nháº­t kÃ½ má»Ÿ mÃ¡y cáº§n xÃ³a"
            });
        }

        if (!(await requireAccess(pool, req, res, operation.trang_bi_id))) return;

        await pool.request()
            .input("operation_id", sql.Int, id)
            .query(`
                DELETE FROM NhatKyMoMay
                WHERE operation_id = @operation_id
            `);

        res.json({
            success: true,
            message: "XÃ³a nháº­t kÃ½ má»Ÿ mÃ¡y thÃ nh cÃ´ng"
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
