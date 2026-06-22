const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { getRequestUserId, getTrangBiAccess } = require("./trangbi-access");

async function ensureLanDoThongSoTable(pool) {
    await pool.request().query(`
        IF OBJECT_ID('LanDoThongSo', 'U') IS NULL
        BEGIN
            CREATE TABLE LanDoThongSo
            (
                measure_id INT IDENTITY(1,1) PRIMARY KEY,
                thong_so_id INT NOT NULL,
                nguoi_do_id INT NOT NULL,
                ngay_do DATE NOT NULL,
                gia_tri_do NVARCHAR(100) NOT NULL,
                ghi_chu NVARCHAR(MAX),
                ngay_tao DATETIME DEFAULT GETDATE(),
                FOREIGN KEY (thong_so_id)
                    REFERENCES ThongSoKyThuat(thong_so_id),
                FOREIGN KEY (nguoi_do_id)
                    REFERENCES NguoiDung(user_id)
            )
        END
    `);
}

async function getTrangBiIdByThongSo(pool, thongSoId) {
    const result = await pool.request()
        .input("thong_so_id", sql.Int, thongSoId)
        .query(`
            SELECT trang_bi_id
            FROM ThongSoKyThuat
            WHERE thong_so_id = @thong_so_id
        `);

    return result.recordset[0]?.trang_bi_id;
}

async function getMeasure(pool, measureId) {
    const result = await pool.request()
        .input("measure_id", sql.Int, measureId)
        .query(`
            SELECT
                ld.measure_id,
                ld.thong_so_id,
                ts.trang_bi_id
            FROM LanDoThongSo ld
            INNER JOIN ThongSoKyThuat ts ON ld.thong_so_id = ts.thong_so_id
            WHERE ld.measure_id = @measure_id
        `);

    return result.recordset[0];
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

router.get("/trangbi/:trangBiId", async (req, res) => {
    try {
        const { trangBiId } = req.params;
        const pool = await connectDB();
        await ensureLanDoThongSoTable(pool);

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        const result = await pool.request()
            .input("trang_bi_id", sql.Int, trangBiId)
            .query(`
                SELECT
                    ld.measure_id,
                    ld.thong_so_id,
                    ts.trang_bi_id,
                    ts.ten_tham_so,
                    ts.don_vi_do,
                    ts.gia_tri_theo_tinh_nang,
                    ld.nguoi_do_id,
                    nd.ho_ten AS nguoi_do,
                    ld.ngay_do,
                    ld.gia_tri_do,
                    ld.ghi_chu,
                    ld.ngay_tao
                FROM LanDoThongSo ld
                INNER JOIN ThongSoKyThuat ts ON ld.thong_so_id = ts.thong_so_id
                LEFT JOIN NguoiDung nd ON ld.nguoi_do_id = nd.user_id
                WHERE ts.trang_bi_id = @trang_bi_id
                ORDER BY ld.ngay_do DESC, ld.measure_id DESC
            `);

        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.post("/today", async (req, res) => {
    try {
        const {
            thong_so_id,
            ngay_do,
            gia_tri_do,
            ghi_chu
        } = req.body;
        const userId = getRequestUserId(req);

        if (!thong_so_id || !userId || !ngay_do || !String(gia_tri_do ?? "").trim()) {
            return res.status(400).json({
                success: false,
                error: "Vui lÃ²ng nháº­p giÃ¡ trá»‹ Ä‘o cho thÃ´ng sá»‘ trong ngÃ y hiá»‡n táº¡i"
            });
        }

        const pool = await connectDB();
        await ensureLanDoThongSoTable(pool);

        const trangBiId = await getTrangBiIdByThongSo(pool, thong_so_id);
        if (!trangBiId) {
            return res.status(404).json({
                success: false,
                error: "KhÃ´ng tÃ¬m tháº¥y thÃ´ng sá»‘ ká»¹ thuáº­t"
            });
        }

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        const result = await pool.request()
            .input("thong_so_id", sql.Int, thong_so_id)
            .input("nguoi_do_id", sql.Int, userId)
            .input("ngay_do", sql.Date, ngay_do)
            .input("gia_tri_do", sql.NVarChar, String(gia_tri_do).trim())
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                DECLARE @measure_id INT;

                SELECT TOP 1 @measure_id = measure_id
                FROM LanDoThongSo
                WHERE thong_so_id = @thong_so_id
                  AND ngay_do = @ngay_do
                ORDER BY measure_id DESC;

                IF @measure_id IS NULL
                BEGIN
                    INSERT INTO LanDoThongSo
                    (
                        thong_so_id,
                        nguoi_do_id,
                        ngay_do,
                        gia_tri_do,
                        ghi_chu
                    )
                    OUTPUT inserted.measure_id
                    VALUES
                    (
                        @thong_so_id,
                        @nguoi_do_id,
                        @ngay_do,
                        @gia_tri_do,
                        @ghi_chu
                    );
                END
                ELSE
                BEGIN
                    UPDATE LanDoThongSo
                    SET
                        nguoi_do_id = @nguoi_do_id,
                        gia_tri_do = @gia_tri_do,
                        ghi_chu = @ghi_chu
                    OUTPUT inserted.measure_id
                    WHERE measure_id = @measure_id;
                END
            `);

        res.json({
            success: true,
            measure_id: result.recordset[0]?.measure_id,
            message: "LÆ°u giÃ¡ trá»‹ Ä‘o trong ngÃ y thÃ nh cÃ´ng"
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
            thong_so_id,
            ngay_do,
            gia_tri_do,
            ghi_chu
        } = req.body;
        const userId = getRequestUserId(req);

        if (!thong_so_id || !userId || !ngay_do || !gia_tri_do) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng chọn thông số, ngày đo và nhập giá trị đo"
            });
        }

        const pool = await connectDB();
        await ensureLanDoThongSoTable(pool);

        const trangBiId = await getTrangBiIdByThongSo(pool, thong_so_id);
        if (!trangBiId) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy thông số kỹ thuật"
            });
        }

        if (!(await requireAccess(pool, req, res, trangBiId))) return;

        await pool.request()
            .input("thong_so_id", sql.Int, thong_so_id)
            .input("nguoi_do_id", sql.Int, userId)
            .input("ngay_do", sql.Date, ngay_do)
            .input("gia_tri_do", sql.NVarChar, gia_tri_do)
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                INSERT INTO LanDoThongSo
                (
                    thong_so_id,
                    nguoi_do_id,
                    ngay_do,
                    gia_tri_do,
                    ghi_chu
                )
                VALUES
                (
                    @thong_so_id,
                    @nguoi_do_id,
                    @ngay_do,
                    @gia_tri_do,
                    @ghi_chu
                )
            `);

        res.json({
            success: true,
            message: "Thêm kết quả đo thông số thành công"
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
            thong_so_id,
            ngay_do,
            gia_tri_do,
            ghi_chu
        } = req.body;
        const userId = getRequestUserId(req);

        if (!thong_so_id || !userId || !ngay_do || !gia_tri_do) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng chọn thông số, ngày đo và nhập giá trị đo"
            });
        }

        const pool = await connectDB();
        await ensureLanDoThongSoTable(pool);

        const measure = await getMeasure(pool, id);
        if (!measure) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy kết quả đo cần cập nhật"
            });
        }

        const nextTrangBiId = await getTrangBiIdByThongSo(pool, thong_so_id);
        if (!nextTrangBiId || Number(nextTrangBiId) !== Number(measure.trang_bi_id)) {
            return res.status(400).json({
                success: false,
                error: "Thông số không thuộc trang bị đang thao tác"
            });
        }

        if (!(await requireAccess(pool, req, res, measure.trang_bi_id))) return;

        await pool.request()
            .input("measure_id", sql.Int, id)
            .input("thong_so_id", sql.Int, thong_so_id)
            .input("ngay_do", sql.Date, ngay_do)
            .input("gia_tri_do", sql.NVarChar, gia_tri_do)
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                UPDATE LanDoThongSo
                SET
                    thong_so_id = @thong_so_id,
                    ngay_do = @ngay_do,
                    gia_tri_do = @gia_tri_do,
                    ghi_chu = @ghi_chu
                WHERE measure_id = @measure_id
            `);

        res.json({
            success: true,
            message: "Cập nhật kết quả đo thông số thành công"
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
        await ensureLanDoThongSoTable(pool);

        const measure = await getMeasure(pool, id);
        if (!measure) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy kết quả đo cần xóa"
            });
        }

        if (!(await requireAccess(pool, req, res, measure.trang_bi_id))) return;

        await pool.request()
            .input("measure_id", sql.Int, id)
            .query(`
                DELETE FROM LanDoThongSo
                WHERE measure_id = @measure_id
            `);

        res.json({
            success: true,
            message: "Xóa kết quả đo thông số thành công"
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
