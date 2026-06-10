const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { getRequestUserId, getTrangBiAccess } = require("./trangbi-access");

async function ensureThongSoKyThuatTable(pool) {
    await pool.request().query(`
        IF OBJECT_ID('ThongSoKyThuat', 'U') IS NULL
        BEGIN
            CREATE TABLE ThongSoKyThuat
            (
                thong_so_id INT IDENTITY(1,1) PRIMARY KEY,
                trang_bi_id INT NOT NULL,
                ten_tham_so NVARCHAR(200) NOT NULL,
                don_vi_do NVARCHAR(100),
                gia_tri_tieu_chuan NVARCHAR(200),
                gioi_han_min DECIMAL(18, 4),
                gioi_han_max DECIMAL(18, 4),
                ghi_chu NVARCHAR(500),
                FOREIGN KEY (trang_bi_id)
                    REFERENCES TrangBiKyThuat(trang_bi_id)
            )
        END
    `);
}

function decimalOrNull(value) {
    if (value === "" || value === null || value === undefined) return null;
    return Number(value);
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

async function getItemTrangBiId(pool, thongSoId) {
    const result = await pool.request()
        .input("thong_so_id", sql.Int, thongSoId)
        .query(`
            SELECT trang_bi_id
            FROM ThongSoKyThuat
            WHERE thong_so_id = @thong_so_id
        `);

    return result.recordset[0]?.trang_bi_id;
}

router.get("/trangbi/:trangBiId", async (req, res) => {
    try {
        const { trangBiId } = req.params;
        const pool = await connectDB();
        await ensureThongSoKyThuatTable(pool);

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        const result = await pool.request()
            .input("trang_bi_id", sql.Int, trangBiId)
            .query(`
                SELECT
                    thong_so_id,
                    trang_bi_id,
                    ten_tham_so,
                    don_vi_do,
                    gia_tri_tieu_chuan,
                    gioi_han_min,
                    gioi_han_max,
                    ghi_chu
                FROM ThongSoKyThuat
                WHERE trang_bi_id = @trang_bi_id
                ORDER BY thong_so_id DESC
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
            ten_tham_so,
            don_vi_do,
            gia_tri_tieu_chuan,
            gioi_han_min,
            gioi_han_max,
            ghi_chu
        } = req.body;

        if (!trang_bi_id || !ten_tham_so) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập trang bị và tên tham số"
            });
        }

        const pool = await connectDB();
        await ensureThongSoKyThuatTable(pool);

        if (!(await requireAccess(pool, req, res, trang_bi_id))) return;

        await pool.request()
            .input("trang_bi_id", sql.Int, trang_bi_id)
            .input("ten_tham_so", sql.NVarChar, ten_tham_so)
            .input("don_vi_do", sql.NVarChar, don_vi_do || "")
            .input("gia_tri_tieu_chuan", sql.NVarChar, gia_tri_tieu_chuan || "")
            .input("gioi_han_min", sql.Decimal(18, 4), decimalOrNull(gioi_han_min))
            .input("gioi_han_max", sql.Decimal(18, 4), decimalOrNull(gioi_han_max))
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                INSERT INTO ThongSoKyThuat
                (
                    trang_bi_id,
                    ten_tham_so,
                    don_vi_do,
                    gia_tri_tieu_chuan,
                    gioi_han_min,
                    gioi_han_max,
                    ghi_chu
                )
                VALUES
                (
                    @trang_bi_id,
                    @ten_tham_so,
                    @don_vi_do,
                    @gia_tri_tieu_chuan,
                    @gioi_han_min,
                    @gioi_han_max,
                    @ghi_chu
                )
            `);

        res.json({
            success: true,
            message: "Thêm thông số kỹ thuật thành công"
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
            ten_tham_so,
            don_vi_do,
            gia_tri_tieu_chuan,
            gioi_han_min,
            gioi_han_max,
            ghi_chu
        } = req.body;

        if (!ten_tham_so) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập tên tham số"
            });
        }

        const pool = await connectDB();
        await ensureThongSoKyThuatTable(pool);

        const trangBiId = await getItemTrangBiId(pool, id);
        if (!trangBiId) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy thông số cần cập nhật"
            });
        }

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        await pool.request()
            .input("thong_so_id", sql.Int, id)
            .input("ten_tham_so", sql.NVarChar, ten_tham_so)
            .input("don_vi_do", sql.NVarChar, don_vi_do || "")
            .input("gia_tri_tieu_chuan", sql.NVarChar, gia_tri_tieu_chuan || "")
            .input("gioi_han_min", sql.Decimal(18, 4), decimalOrNull(gioi_han_min))
            .input("gioi_han_max", sql.Decimal(18, 4), decimalOrNull(gioi_han_max))
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                UPDATE ThongSoKyThuat
                SET
                    ten_tham_so = @ten_tham_so,
                    don_vi_do = @don_vi_do,
                    gia_tri_tieu_chuan = @gia_tri_tieu_chuan,
                    gioi_han_min = @gioi_han_min,
                    gioi_han_max = @gioi_han_max,
                    ghi_chu = @ghi_chu
                WHERE thong_so_id = @thong_so_id
            `);

        res.json({
            success: true,
            message: "Cập nhật thông số kỹ thuật thành công"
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
        await ensureThongSoKyThuatTable(pool);

        const trangBiId = await getItemTrangBiId(pool, id);
        if (!trangBiId) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy thông số cần xóa"
            });
        }

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        await pool.request()
            .input("thong_so_id", sql.Int, id)
            .query(`
                DELETE FROM ThongSoKyThuat
                WHERE thong_so_id = @thong_so_id
            `);

        res.json({
            success: true,
            message: "Xóa thông số kỹ thuật thành công"
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
