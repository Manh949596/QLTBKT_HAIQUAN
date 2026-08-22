const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { isThuyenTruong } = require("./trangbi-access");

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

async function ensureDeNghiSuaChuaTables(pool) {
    await pool.request().query(`
        IF OBJECT_ID('DeNghiSuaChua', 'U') IS NULL
        BEGIN
            CREATE TABLE DeNghiSuaChua
            (
                request_id INT IDENTITY(1,1) PRIMARY KEY,
                nguoi_de_nghi_id INT NOT NULL,
                tau_id INT NOT NULL,
                hai_doi_id INT NULL,
                nganh_id INT NULL,
                tieu_de NVARCHAR(255) NOT NULL,
                dia_diem NVARCHAR(100) NULL,
                ngay_de_nghi DATETIME NOT NULL DEFAULT GETDATE(),
                trang_thai NVARCHAR(100) NOT NULL,
                thuyen_truong_id INT NULL,
                ngay_thuyen_truong_duyet DATETIME NULL,
                hai_doi_phe_duyet_id INT NULL,
                ngay_hai_doi_duyet DATETIME NULL,
                lu_doan_phe_duyet_id INT NULL,
                ngay_lu_doan_duyet DATETIME NULL,
                nguoi_tu_choi_id INT NULL,
                ngay_tu_choi DATETIME NULL,
                ly_do_tu_choi NVARCHAR(MAX) NULL,
                nguoi_hoan_thanh_id INT NULL,
                ngay_hoan_thanh DATETIME NULL,
                ket_qua_sua_chua NVARCHAR(MAX) NULL,
                tinh_trang_sau_sua_chua NVARCHAR(100) NULL,
                ghi_chu NVARCHAR(MAX) NULL
            )
        END;

        IF COL_LENGTH('DeNghiSuaChua', 'nguoi_hoan_thanh_id') IS NULL
          ALTER TABLE DeNghiSuaChua ADD nguoi_hoan_thanh_id INT NULL;

        IF COL_LENGTH('DeNghiSuaChua', 'ngay_hoan_thanh') IS NULL
          ALTER TABLE DeNghiSuaChua ADD ngay_hoan_thanh DATETIME NULL;

        IF COL_LENGTH('DeNghiSuaChua', 'ket_qua_sua_chua') IS NULL
          ALTER TABLE DeNghiSuaChua ADD ket_qua_sua_chua NVARCHAR(MAX) NULL;

        IF COL_LENGTH('DeNghiSuaChua', 'tinh_trang_sau_sua_chua') IS NULL
          ALTER TABLE DeNghiSuaChua ADD tinh_trang_sau_sua_chua NVARCHAR(100) NULL;

        IF OBJECT_ID('ChiTietDeNghiSuaChua', 'U') IS NULL
        BEGIN
            CREATE TABLE ChiTietDeNghiSuaChua
            (
                detail_id INT IDENTITY(1,1) PRIMARY KEY,
                request_id INT NOT NULL,
                trang_bi_id INT NULL,
                stt INT NOT NULL,
                ten_trang_bi NVARCHAR(255) NOT NULL,
                tinh_trang_ky_thuat NVARCHAR(MAX) NULL,
                noi_dung_kiem_tra NVARCHAR(MAX) NULL,
                yeu_cau_sau_sua_chua NVARCHAR(MAX) NULL,
                FOREIGN KEY (request_id) REFERENCES DeNghiSuaChua(request_id)
            )
        END;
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
        nd.ho_ten AS nguoi_phu_trach,
        dnsc.request_id AS de_nghi_sua_chua_id,
        dnsc.trang_thai AS trang_thai_de_nghi_sua_chua
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
    LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
    LEFT JOIN NguoiDung nd ON tb.nguoi_phu_trach_id = nd.user_id
    OUTER APPLY
    (
        SELECT TOP 1
            dn.request_id,
            dn.trang_thai
        FROM DeNghiSuaChua dn
        INNER JOIN ChiTietDeNghiSuaChua ct ON dn.request_id = ct.request_id
        WHERE ct.trang_bi_id = tb.trang_bi_id
        ORDER BY
            CASE
                WHEN dn.trang_thai NOT IN (N'Đã phê duyệt', N'Đã sửa chữa xong', N'Từ chối') THEN 0
                ELSE 1
            END,
            dn.request_id DESC
    ) dnsc
`;

async function syncBrokenEquipmentStatuses(pool) {
    await pool.request().query(`
        IF OBJECT_ID('NhatKyMoMay', 'U') IS NOT NULL
        BEGIN
            UPDATE tb
            SET tb.tinh_trang = N'Hỏng'
            FROM TrangBiKyThuat tb
            WHERE ISNULL(tb.tinh_trang, N'') <> N'Hỏng'
              AND ISNULL(tb.tinh_trang, N'') NOT IN (N'Chờ sửa chữa', N'Đang sửa chữa')
              AND EXISTS
              (
                SELECT 1
                FROM NhatKyMoMay nk
                CROSS APPLY
                (
                    SELECT
                        LOWER(LTRIM(RTRIM(ISNULL(nk.hong_hoc_phat_hien, N'')))) AS hong_hoc,
                        LOWER(LTRIM(RTRIM(ISNULL(nk.tinh_trang_ky_thuat, N'')))) AS tinh_trang_ky_thuat
                ) normalized
                WHERE nk.trang_bi_id = tb.trang_bi_id
                  AND NOT EXISTS
                  (
                    SELECT 1
                    FROM DeNghiSuaChua dn
                    INNER JOIN ChiTietDeNghiSuaChua ct
                      ON dn.request_id = ct.request_id
                    WHERE ct.trang_bi_id = tb.trang_bi_id
                      AND dn.trang_thai = N'Đã sửa chữa xong'
                      AND dn.ngay_hoan_thanh >= nk.ngay_mo_may
                  )
                  AND
                  (
                    (
                        normalized.hong_hoc <> N''
                        AND normalized.hong_hoc NOT IN
                        (
                            N'không',
                            N'không có',
                            N'không hỏng',
                            N'không có hỏng hóc',
                            N'không phát hiện',
                            N'không phát hiện được',
                            N'chưa có',
                            N'chưa phát hiện',
                            N'chưa phát hiện được',
                            N'bình thường',
                            N'tốt',
                            N'ổn định',
                            N'na',
                            N'n/a'
                        )
                        AND normalized.hong_hoc NOT LIKE N'không có %'
                        AND normalized.hong_hoc NOT LIKE N'không phát hiện%'
                        AND normalized.hong_hoc NOT LIKE N'chưa phát hiện%'
                    )
                    OR
                    (
                        normalized.tinh_trang_ky_thuat LIKE N'%hỏng%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%lỗi%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%không hoạt động%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%không phát%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%không đạt%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%mất điện%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%mất nguồn%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%mất tín hiệu%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%kém%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%bất thường%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%quá nhiệt%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%rò rỉ%'
                        OR normalized.tinh_trang_ky_thuat LIKE N'%chập%'
                    )
                  )
              )
        END
    `);
}

async function syncApprovedRepairEquipmentStatuses(pool) {
    await pool.request().query(`
        IF OBJECT_ID('DeNghiSuaChua', 'U') IS NOT NULL
           AND OBJECT_ID('ChiTietDeNghiSuaChua', 'U') IS NOT NULL
        BEGIN
            UPDATE tb
            SET tb.tinh_trang = N'Chờ sửa chữa'
            FROM TrangBiKyThuat tb
            INNER JOIN ChiTietDeNghiSuaChua ct ON tb.trang_bi_id = ct.trang_bi_id
            INNER JOIN DeNghiSuaChua dn ON ct.request_id = dn.request_id
            WHERE dn.trang_thai = N'Đã phê duyệt'
              AND ISNULL(tb.tinh_trang, N'') NOT IN (N'Chờ sửa chữa', N'Đang sửa chữa')
        END
    `);
}

router.get("/", async (req, res) => {
    try {
        const { user_id, ten_vai_tro, nganh_id, tau_id, hai_doi_id } = req.query;
        const normalizedRole = String(ten_vai_tro || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d");
        const pool = await connectDB();
        await ensureDeNghiSuaChuaTables(pool);
        await syncApprovedRepairEquipmentStatuses(pool);
        await syncBrokenEquipmentStatuses(pool);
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
        } else if (tau_id && isThuyenTruong(ten_vai_tro)) {
            request.input("tau_id", sql.Int, tau_id);
            query += " WHERE tb.tau_id = @tau_id";
        } else if (hai_doi_id && normalizedRole.includes("hai doi")) {
            request.input("hai_doi_id", sql.Int, hai_doi_id);
            query += " WHERE t.hai_doi_id = @hai_doi_id";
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
        await ensureDeNghiSuaChuaTables(pool);
        await syncApprovedRepairEquipmentStatuses(pool);
        await syncBrokenEquipmentStatuses(pool);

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

        const productionYear = parseOptionalPositiveInteger(nam_san_xuat);
        if (!productionYear.valid) {
            return res.status(400).json({
                success: false,
                error: "Năm sản xuất phải là số nguyên lớn hơn 0."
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
            .input("nam_san_xuat", sql.Int, productionYear.value)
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

        const productionYear = parseOptionalPositiveInteger(nam_san_xuat);
        if (!productionYear.valid) {
            return res.status(400).json({
                success: false,
                error: "Năm sản xuất phải là số nguyên lớn hơn 0."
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
            .input("nam_san_xuat", sql.Int, productionYear.value)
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
