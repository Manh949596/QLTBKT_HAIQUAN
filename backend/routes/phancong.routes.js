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

router.get("/trangbi/:trangBiId", async (req, res) => {
    try {
        const { trangBiId } = req.params;
        const pool = await connectDB();
        await ensurePhanCongTable(pool);

        const result = await pool.request()
            .input("trang_bi_id", sql.Int, trangBiId)
            .query(`
                SELECT
                    pc.phan_cong_id,
                    pc.trang_bi_id,
                    pc.nhan_vien_id,
                    pc.nguoi_phan_cong_id,
                    pc.nhiem_vu,
                    pc.ngay_phan_cong,
                    pc.trang_thai,
                    nv.ho_ten AS ten_nhan_vien,
                    nv.cap_bac,
                    nv.chuc_vu,
                    npc.ho_ten AS nguoi_phan_cong
                FROM PhanCongTrangBi pc
                LEFT JOIN NguoiDung nv ON pc.nhan_vien_id = nv.user_id
                LEFT JOIN NguoiDung npc ON pc.nguoi_phan_cong_id = npc.user_id
                WHERE pc.trang_bi_id = @trang_bi_id
                AND pc.trang_thai = 1
                ORDER BY pc.phan_cong_id DESC
            `);

        res.json(result.recordset);

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

router.get("/nhanvien/nganh/:nganhId", async (req, res) => {
    try {
        const { nganhId } = req.params;
        const pool = await connectDB();

        const result = await pool.request()
            .input("nganh_id", sql.Int, nganhId)
            .query(`
                SELECT
                    nd.user_id,
                    nd.ho_ten,
                    nd.cap_bac,
                    nd.chuc_vu,
                    nd.nganh_id,
                    vt.ten_vai_tro
                FROM NguoiDung nd
                LEFT JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
                WHERE nd.nganh_id = @nganh_id
                AND nd.trang_thai = 1
                AND vt.ten_vai_tro = N'Nhân viên kỹ thuật'
                ORDER BY nd.ho_ten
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
            nhan_vien_id,
            nguoi_phan_cong_id,
            nhiem_vu
        } = req.body;

        if (!trang_bi_id || !nhan_vien_id || !nguoi_phan_cong_id) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng chọn trang bị, nhân viên kỹ thuật và người phân công"
            });
        }

        const pool = await connectDB();
        await ensurePhanCongTable(pool);

        const existed = await pool.request()
            .input("trang_bi_id", sql.Int, trang_bi_id)
            .input("nhan_vien_id", sql.Int, nhan_vien_id)
            .query(`
                SELECT phan_cong_id
                FROM PhanCongTrangBi
                WHERE trang_bi_id = @trang_bi_id
                AND nhan_vien_id = @nhan_vien_id
                AND trang_thai = 1
            `);

        if (existed.recordset.length > 0) {
            return res.status(400).json({
                success: false,
                error: "Nhân viên này đã được phân công cho trang bị"
            });
        }

        await pool.request()
            .input("trang_bi_id", sql.Int, trang_bi_id)
            .input("nhan_vien_id", sql.Int, nhan_vien_id)
            .input("nguoi_phan_cong_id", sql.Int, nguoi_phan_cong_id)
            .input("nhiem_vu", sql.NVarChar, nhiem_vu || "")
            .query(`
                INSERT INTO PhanCongTrangBi
                (
                    trang_bi_id,
                    nhan_vien_id,
                    nguoi_phan_cong_id,
                    nhiem_vu
                )
                VALUES
                (
                    @trang_bi_id,
                    @nhan_vien_id,
                    @nguoi_phan_cong_id,
                    @nhiem_vu
                )
            `);

        res.json({
            success: true,
            message: "Phân công trang bị thành công"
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

        const result = await pool.request()
            .input("phan_cong_id", sql.Int, id)
            .query(`
                DELETE FROM PhanCongTrangBi
                WHERE phan_cong_id = @phan_cong_id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy phân công cần xóa"
            });
        }

        res.json({
            success: true,
            message: "Xóa phân công thành công"
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
