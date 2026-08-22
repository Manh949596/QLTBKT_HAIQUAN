const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { getRequestUserId, getTrangBiAccess } = require("./trangbi-access");

function parseOptionalPositiveInteger(value) {
    const normalized = String(value ?? "").trim();

    if (!normalized) {
        return { valid: true, value: null };
    }

    if (!/^\d+$/.test(normalized)) {
        return { valid: false, value: null };
    }

    const parsed = Number(normalized);
    const valid = Number.isSafeInteger(parsed)
        && parsed > 0
        && parsed <= 2147483647;

    return { valid, value: valid ? parsed : null };
}

async function ensureKhoiMayTable(pool) {
    await pool.request().query(`
        IF OBJECT_ID('KhoiMay', 'U') IS NULL
        BEGIN
            CREATE TABLE KhoiMay
            (
                khoi_may_id INT IDENTITY(1,1) PRIMARY KEY,
                trang_bi_id INT NOT NULL,
                ten_khoi NVARCHAR(200) NOT NULL,
                ma_so NVARCHAR(100),
                don_vi_tinh NVARCHAR(100),
                so_luong INT,
                so_may NVARCHAR(100),
                nam_san_xuat INT,
                ghi_chu NVARCHAR(500),
                FOREIGN KEY (trang_bi_id)
                    REFERENCES TrangBiKyThuat(trang_bi_id)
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

async function getItemTrangBiId(pool, khoiMayId) {
    const result = await pool.request()
        .input("khoi_may_id", sql.Int, khoiMayId)
        .query(`
            SELECT trang_bi_id
            FROM KhoiMay
            WHERE khoi_may_id = @khoi_may_id
        `);

    return result.recordset[0]?.trang_bi_id;
}

router.get("/trangbi/:trangBiId", async (req, res) => {
    try {
        const { trangBiId } = req.params;
        const pool = await connectDB();
        await ensureKhoiMayTable(pool);

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        const result = await pool.request()
            .input("trang_bi_id", sql.Int, trangBiId)
            .query(`
                SELECT
                    khoi_may_id,
                    trang_bi_id,
                    ten_khoi,
                    ma_so,
                    don_vi_tinh,
                    so_luong,
                    so_may,
                    nam_san_xuat,
                    ghi_chu
                FROM KhoiMay
                WHERE trang_bi_id = @trang_bi_id
                ORDER BY khoi_may_id DESC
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
        const {
            trang_bi_id,
            ten_khoi,
            ma_so,
            don_vi_tinh,
            so_luong,
            so_may,
            nam_san_xuat,
            ghi_chu
        } = req.body;

        if (!trang_bi_id || !ten_khoi) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập trang bị và tên khối máy"
            });
        }

        const quantity = parseOptionalPositiveInteger(so_luong);
        if (!quantity.valid) {
            return res.status(400).json({
                success: false,
                error: "Số lượng phải là số nguyên lớn hơn 0."
            });
        }

        const productionYear = parseOptionalPositiveInteger(nam_san_xuat);
        if (!productionYear.valid) {
            return res.status(400).json({
                success: false,
                error: "Năm sản xuất phải là số nguyên lớn hơn 0."
            });
        }

        const pool = await connectDB();
        await ensureKhoiMayTable(pool);

        if (!(await requireAccess(pool, req, res, trang_bi_id))) return;

        await pool.request()
            .input("trang_bi_id", sql.Int, trang_bi_id)
            .input("ten_khoi", sql.NVarChar, ten_khoi)
            .input("ma_so", sql.NVarChar, ma_so || "")
            .input("don_vi_tinh", sql.NVarChar, don_vi_tinh || "")
            .input("so_luong", sql.Int, quantity.value)
            .input("so_may", sql.NVarChar, so_may || "")
            .input("nam_san_xuat", sql.Int, productionYear.value)
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                INSERT INTO KhoiMay
                (
                    trang_bi_id,
                    ten_khoi,
                    ma_so,
                    don_vi_tinh,
                    so_luong,
                    so_may,
                    nam_san_xuat,
                    ghi_chu
                )
                VALUES
                (
                    @trang_bi_id,
                    @ten_khoi,
                    @ma_so,
                    @don_vi_tinh,
                    @so_luong,
                    @so_may,
                    @nam_san_xuat,
                    @ghi_chu
                )
            `);

        res.json({
            success: true,
            message: "Thêm khối máy thành công"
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
            ten_khoi,
            ma_so,
            don_vi_tinh,
            so_luong,
            so_may,
            nam_san_xuat,
            ghi_chu
        } = req.body;

        if (!ten_khoi) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập tên khối máy"
            });
        }

        const quantity = parseOptionalPositiveInteger(so_luong);
        if (!quantity.valid) {
            return res.status(400).json({
                success: false,
                error: "Số lượng phải là số nguyên lớn hơn 0."
            });
        }

        const productionYear = parseOptionalPositiveInteger(nam_san_xuat);
        if (!productionYear.valid) {
            return res.status(400).json({
                success: false,
                error: "Năm sản xuất phải là số nguyên lớn hơn 0."
            });
        }

        const pool = await connectDB();
        await ensureKhoiMayTable(pool);

        const trangBiId = await getItemTrangBiId(pool, id);
        if (!trangBiId) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy khối máy cần cập nhật"
            });
        }

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        await pool.request()
            .input("khoi_may_id", sql.Int, id)
            .input("ten_khoi", sql.NVarChar, ten_khoi)
            .input("ma_so", sql.NVarChar, ma_so || "")
            .input("don_vi_tinh", sql.NVarChar, don_vi_tinh || "")
            .input("so_luong", sql.Int, quantity.value)
            .input("so_may", sql.NVarChar, so_may || "")
            .input("nam_san_xuat", sql.Int, productionYear.value)
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                UPDATE KhoiMay
                SET
                    ten_khoi = @ten_khoi,
                    ma_so = @ma_so,
                    don_vi_tinh = @don_vi_tinh,
                    so_luong = @so_luong,
                    so_may = @so_may,
                    nam_san_xuat = @nam_san_xuat,
                    ghi_chu = @ghi_chu
                WHERE khoi_may_id = @khoi_may_id
            `);

        res.json({
            success: true,
            message: "Cập nhật khối máy thành công"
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
        await ensureKhoiMayTable(pool);

        const trangBiId = await getItemTrangBiId(pool, id);
        if (!trangBiId) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy khối máy cần xóa"
            });
        }

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        await pool.request()
            .input("khoi_may_id", sql.Int, id)
            .query(`
                DELETE FROM KhoiMay
                WHERE khoi_may_id = @khoi_may_id
            `);

        res.json({
            success: true,
            message: "Xóa khối máy thành công"
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
