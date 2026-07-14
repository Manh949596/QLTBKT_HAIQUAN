const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

async function ensurePhanCongTable(pool) {
    await pool.request().query(`
        IF OBJECT_ID('PhanCongTrangBi', 'U') IS NULL
        BEGIN
            CREATE TABLE PhanCongTrangBi
            (
                phan_cong_id INT IDENTITY(1,1) PRIMARY KEY,
                trang_bi_id INT NOT NULL,
                nhan_vien_id INT NOT NULL,
                nguoi_phan_cong_id INT NOT NULL,
                nhiem_vu NVARCHAR(200),
                ngay_phan_cong DATETIME DEFAULT GETDATE(),
                trang_thai BIT DEFAULT 1,
                FOREIGN KEY (trang_bi_id)
                    REFERENCES TrangBiKyThuat(trang_bi_id),
                FOREIGN KEY (nhan_vien_id)
                    REFERENCES NguoiDung(user_id),
                FOREIGN KEY (nguoi_phan_cong_id)
                    REFERENCES NguoiDung(user_id)
            )
        END
    `);
}

const selectTrangBiSql = `
    SELECT
        tb.trang_bi_id,
        tb.tau_id,
        tb.nganh_id,
        tb.nguoi_phu_trach_id,
        tb.ma_trang_bi,
        tb.ten_trang_bi,
        tb.loai_trang_bi,
        tb.vi_tri_lap_dat,
        tb.nuoc_san_xuat,
        tb.nam_san_xuat,
        tb.tinh_trang,
        tb.ghi_chu,
        t.hai_doi_id,
        t.ten_tau,
        t.ky_hieu_tau,
        hd.ten_hai_doi,
        n.ten_nganh,
        nd.ho_ten AS nguoi_phu_trach
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
    LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
    LEFT JOIN NguoiDung nd ON tb.nguoi_phu_trach_id = nd.user_id
`;

router.get("/", async (req, res) => {
    try {
        const { user_id, ten_vai_tro, nganh_id } = req.query;
        const pool = await connectDB();
        const request = pool.request();

        let query = selectTrangBiSql;

        if (ten_vai_tro === "Nhân viên kỹ thuật" && user_id) {
            await ensurePhanCongTable(pool);
            request.input("user_id", sql.Int, user_id);
            query += `
                INNER JOIN PhanCongTrangBi pc
                    ON tb.trang_bi_id = pc.trang_bi_id
                    AND pc.trang_thai = 1
                    AND pc.nhan_vien_id = @user_id
            `;
        } else if (nganh_id) {
            request.input("nganh_id", sql.Int, nganh_id);
            query += " WHERE tb.nganh_id = @nganh_id";
        }

        query += " ORDER BY tb.trang_bi_id DESC";

        const result = await request.query(query);
        res.json(result.recordset);

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.get("/nganh/:nganhId", async (req, res) => {
    try {
        const { nganhId } = req.params;
        const pool = await connectDB();

        const result = await pool.request()
            .input("nganh_id", sql.Int, nganhId)
            .query(`
                ${selectTrangBiSql}
                WHERE tb.nganh_id = @nganh_id
                ORDER BY tb.trang_bi_id DESC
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
            tau_id,
            nganh_id,
            nguoi_phu_trach_id,
            ma_trang_bi,
            ten_trang_bi,
            loai_trang_bi,
            vi_tri_lap_dat,
            nuoc_san_xuat,
            nam_san_xuat,
            tinh_trang,
            ghi_chu
        } = req.body;

        if (!tau_id || !nganh_id || !ma_trang_bi || !ten_trang_bi) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập đầy đủ tàu, ngành, mã trang bị và tên trang bị"
            });
        }

        const pool = await connectDB();

        await pool.request()
            .input("tau_id", sql.Int, tau_id)
            .input("nganh_id", sql.Int, nganh_id)
            .input("nguoi_phu_trach_id", sql.Int, nguoi_phu_trach_id || null)
            .input("ma_trang_bi", sql.NVarChar, ma_trang_bi)
            .input("ten_trang_bi", sql.NVarChar, ten_trang_bi)
            .input("loai_trang_bi", sql.NVarChar, loai_trang_bi || "")
            .input("vi_tri_lap_dat", sql.NVarChar, vi_tri_lap_dat || "")
            .input("nuoc_san_xuat", sql.NVarChar, nuoc_san_xuat || "")
            .input("nam_san_xuat", sql.Int, nam_san_xuat || null)
            .input("tinh_trang", sql.NVarChar, tinh_trang || "")
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                INSERT INTO TrangBiKyThuat
                (
                    tau_id,
                    nganh_id,
                    nguoi_phu_trach_id,
                    ma_trang_bi,
                    ten_trang_bi,
                    loai_trang_bi,
                    vi_tri_lap_dat,
                    nuoc_san_xuat,
                    nam_san_xuat,
                    tinh_trang,
                    ghi_chu
                )
                VALUES
                (
                    @tau_id,
                    @nganh_id,
                    @nguoi_phu_trach_id,
                    @ma_trang_bi,
                    @ten_trang_bi,
                    @loai_trang_bi,
                    @vi_tri_lap_dat,
                    @nuoc_san_xuat,
                    @nam_san_xuat,
                    @tinh_trang,
                    @ghi_chu
                )
            `);

        res.json({
            success: true,
            message: "Thêm trang bị kỹ thuật thành công"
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
            tau_id,
            nganh_id,
            nguoi_phu_trach_id,
            ma_trang_bi,
            ten_trang_bi,
            loai_trang_bi,
            vi_tri_lap_dat,
            nuoc_san_xuat,
            nam_san_xuat,
            tinh_trang,
            ghi_chu
        } = req.body;

        if (!tau_id || !nganh_id || !ma_trang_bi || !ten_trang_bi) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập đầy đủ tàu, ngành, mã trang bị và tên trang bị"
            });
        }

        const pool = await connectDB();

        const result = await pool.request()
            .input("trang_bi_id", sql.Int, id)
            .input("tau_id", sql.Int, tau_id)
            .input("nganh_id", sql.Int, nganh_id)
            .input("nguoi_phu_trach_id", sql.Int, nguoi_phu_trach_id || null)
            .input("ma_trang_bi", sql.NVarChar, ma_trang_bi)
            .input("ten_trang_bi", sql.NVarChar, ten_trang_bi)
            .input("loai_trang_bi", sql.NVarChar, loai_trang_bi || "")
            .input("vi_tri_lap_dat", sql.NVarChar, vi_tri_lap_dat || "")
            .input("nuoc_san_xuat", sql.NVarChar, nuoc_san_xuat || "")
            .input("nam_san_xuat", sql.Int, nam_san_xuat || null)
            .input("tinh_trang", sql.NVarChar, tinh_trang || "")
            .input("ghi_chu", sql.NVarChar, ghi_chu || "")
            .query(`
                UPDATE TrangBiKyThuat
                SET
                    tau_id = @tau_id,
                    nganh_id = @nganh_id,
                    nguoi_phu_trach_id = @nguoi_phu_trach_id,
                    ma_trang_bi = @ma_trang_bi,
                    ten_trang_bi = @ten_trang_bi,
                    loai_trang_bi = @loai_trang_bi,
                    vi_tri_lap_dat = @vi_tri_lap_dat,
                    nuoc_san_xuat = @nuoc_san_xuat,
                    nam_san_xuat = @nam_san_xuat,
                    tinh_trang = @tinh_trang,
                    ghi_chu = @ghi_chu
                WHERE trang_bi_id = @trang_bi_id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy trang bị cần cập nhật"
            });
        }

        res.json({
            success: true,
            message: "Cập nhật trang bị kỹ thuật thành công"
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
        await ensurePhanCongTable(pool);

        await pool.request()
            .input("trang_bi_id", sql.Int, id)
            .query(`
                IF OBJECT_ID('PhanCongTrangBi', 'U') IS NOT NULL
                BEGIN
                    DELETE FROM PhanCongTrangBi
                    WHERE trang_bi_id = @trang_bi_id
                END
            `);

        const result = await pool.request()
            .input("trang_bi_id", sql.Int, id)
            .query(`
                DELETE FROM TrangBiKyThuat
                WHERE trang_bi_id = @trang_bi_id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy trang bị cần xóa"
            });
        }

        res.json({
            success: true,
            message: "Xóa trang bị kỹ thuật thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
