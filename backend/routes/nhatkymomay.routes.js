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

async function requireAccess(pool, req, res, trangBiId, mode = "write") {
    const access = await getTrangBiAccess(pool, getRequestUserId(req), trangBiId, { mode });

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
            SELECT operation_id, trang_bi_id, tinh_trang_ky_thuat, hong_hoc_phat_hien
            FROM NhatKyMoMay
            WHERE operation_id = @operation_id
        `);

    return result.recordset[0];
}

function normalizeText(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/[^\w\s/]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeRole(value) {
    return normalizeText(value);
}

function isTruongNganhRole(value) {
    return normalizeRole(value).includes("truong nganh");
}

function isThuyenTruongRole(value) {
    return normalizeRole(value).includes("thuyen truong");
}

function isNoDamageText(value) {
    const text = normalizeText(value);

    if (!text) return true;

    const exactNoDamageValues = new Set([
        "khong",
        "khong co",
        "khong hong",
        "khong co hong hoc",
        "khong phat hien",
        "khong phat hien duoc",
        "chua co",
        "chua phat hien",
        "chua phat hien duoc",
        "binh thuong",
        "tot",
        "on dinh",
        "na",
        "n/a"
    ]);
    const startsWithNegative = text.startsWith("khong ") || text.startsWith("chua ");
    const saysNormal =
        !startsWithNegative &&
        (
            text.includes("binh thuong") ||
            text.includes("hoat dong tot") ||
            text.includes("hoat dong on dinh") ||
            text.includes("on dinh")
        );

    return (
        exactNoDamageValues.has(text) ||
        saysNormal ||
        text.startsWith("khong co ") ||
        text.startsWith("khong phat hien") ||
        text.startsWith("chua phat hien")
    );
}

function hasDamageDetected(value) {
    return !isNoDamageText(value);
}

function hasTechnicalIssue(value) {
    const text = normalizeText(value);

    if (!text || isNoDamageText(text)) return false;

    const issueKeywords = [
        "hong",
        "loi",
        "khong hoat dong",
        "khong phat",
        "khong dat",
        "mat dien",
        "mat nguon",
        "mat tin hieu",
        "kem",
        "bat thuong",
        "qua nhiet",
        "ro ri",
        "chap",
        "tieng keu",
        "keu la",
        "rung bat thuong",
        "sut ap",
        "giam ap"
    ];

    return issueKeywords.some((keyword) => text.includes(keyword));
}

function getDetectedIssue({ tinhTrangKyThuat, hongHocPhatHien }) {
    if (hasDamageDetected(hongHocPhatHien)) {
        return {
            detected: true,
            label: "hỏng hóc",
            content: String(hongHocPhatHien || "").trim()
        };
    }

    if (hasTechnicalIssue(tinhTrangKyThuat)) {
        return {
            detected: true,
            label: "tình trạng kỹ thuật bất thường",
            content: String(tinhTrangKyThuat || "").trim()
        };
    }

    return {
        detected: false,
        label: "",
        content: ""
    };
}

async function markTrangBiBroken(pool, trangBiId) {
    await pool.request()
        .input("trang_bi_id", sql.Int, trangBiId)
        .input("tinh_trang", sql.NVarChar, "Hỏng")
        .query(`
            UPDATE TrangBiKyThuat
            SET tinh_trang = @tinh_trang
            WHERE trang_bi_id = @trang_bi_id
              AND ISNULL(tinh_trang, N'') <> @tinh_trang
        `);
}

function formatDateVN(value) {
    if (!value) return "";

    const rawValue = String(value);
    const dateParts = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (dateParts) {
        const [, year, month, day] = dateParts;
        return `${day}/${month}/${year}`;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return rawValue;
    }

    return date.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
}

async function getDamageNotificationContext(pool, trangBiId, userId) {
    const [trangBiResult, userResult] = await Promise.all([
        pool.request()
            .input("trang_bi_id", sql.Int, trangBiId)
            .query(`
                SELECT
                    tb.trang_bi_id,
                    tb.tau_id,
                    tb.nganh_id,
                    tb.nguoi_phu_trach_id,
                    tb.ma_trang_bi,
                    tb.ten_trang_bi,
                    t.ten_tau,
                    t.ky_hieu_tau,
                    n.ten_nganh
                FROM TrangBiKyThuat tb
                LEFT JOIN Tau t ON tb.tau_id = t.tau_id
                LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
                WHERE tb.trang_bi_id = @trang_bi_id
            `),
        pool.request()
            .input("user_id", sql.Int, userId)
            .query(`
                SELECT user_id, ho_ten
                FROM NguoiDung
                WHERE user_id = @user_id
            `)
    ]);

    return {
        trangBi: trangBiResult.recordset[0] || null,
        nguoiBao: userResult.recordset[0] || null
    };
}

async function findDamageNotificationRecipients(pool, trangBi) {
    if (!trangBi?.tau_id) return [];

    const result = await pool.request()
        .input("tau_id", sql.Int, trangBi.tau_id)
        .input("nganh_id", sql.Int, trangBi.nganh_id || null)
        .input("nguoi_phu_trach_id", sql.Int, trangBi.nguoi_phu_trach_id || null)
        .query(`
            SELECT
                nd.user_id,
                nd.tau_id,
                nd.nganh_id,
                vt.ten_vai_tro
            FROM NguoiDung nd
            LEFT JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
            WHERE nd.trang_thai = 1
              AND (
                nd.tau_id = @tau_id
                OR nd.user_id = @nguoi_phu_trach_id
              )
        `);

    const recipientIds = result.recordset
        .filter((item) => {
            const isAssignedManager =
                trangBi.nguoi_phu_trach_id &&
                Number(item.user_id) === Number(trangBi.nguoi_phu_trach_id);
            const isMatchingBranchHead =
                Number(item.tau_id) === Number(trangBi.tau_id) &&
                Number(item.nganh_id) === Number(trangBi.nganh_id) &&
                isTruongNganhRole(item.ten_vai_tro);
            const isMatchingCaptain =
                Number(item.tau_id) === Number(trangBi.tau_id) &&
                isThuyenTruongRole(item.ten_vai_tro);

            return isAssignedManager || isMatchingBranchHead || isMatchingCaptain;
        })
        .map((item) => Number(item.user_id))
        .filter(Boolean);

    return [...new Set(recipientIds)];
}

async function insertDamageNotification(pool, userId, payload) {
    await pool.request()
        .input("nguoi_nhan_id", sql.Int, userId)
        .input("loai_thong_bao", sql.NVarChar, "HONG_HOC_TRANG_BI")
        .input("tieu_de", sql.NVarChar, "Trang bị phát hiện hỏng hóc")
        .input("noi_dung", sql.NVarChar, payload.noiDung)
        .input("doi_tuong_id", sql.Int, payload.operationId)
        .input("doi_tuong_loai", sql.NVarChar, "NhatKyMoMay")
        .query(`
            INSERT INTO ThongBao
            (
                nguoi_nhan_id,
                loai_thong_bao,
                tieu_de,
                noi_dung,
                doi_tuong_id,
                doi_tuong_loai,
                da_xem
            )
            VALUES
            (
                @nguoi_nhan_id,
                @loai_thong_bao,
                @tieu_de,
                @noi_dung,
                @doi_tuong_id,
                @doi_tuong_loai,
                0
            )
        `);
}

async function notifyDamageDetected(pool, {
    operationId,
    trangBiId,
    userId,
    ngayMoMay,
    tinhTrangKyThuat,
    hongHocPhatHien
}) {
    const detectedIssue = getDetectedIssue({
        tinhTrangKyThuat,
        hongHocPhatHien
    });

    if (!detectedIssue.detected) return 0;

    const { trangBi, nguoiBao } = await getDamageNotificationContext(pool, trangBiId, userId);

    if (!trangBi) return 0;

    const recipientIds = await findDamageNotificationRecipients(pool, trangBi);

    if (recipientIds.length === 0) return 0;

    const tauName = trangBi.ten_tau || trangBi.ky_hieu_tau || `Tàu ${trangBi.tau_id}`;
    const equipmentName = `${trangBi.ma_trang_bi || ""} - ${trangBi.ten_trang_bi || ""}`.trim();
    const reporterName = nguoiBao?.ho_ten || `Người dùng ${userId}`;
    const reportedDate = formatDateVN(ngayMoMay);
    const noiDung = `${equipmentName} thuộc ${tauName} phát hiện ${detectedIssue.label}: ${detectedIssue.content}. Người báo: ${reporterName}${reportedDate ? `. Ngày: ${reportedDate}` : ""}.`;

    for (const recipientId of recipientIds) {
        await insertDamageNotification(pool, recipientId, {
            operationId,
            noiDung
        });
    }

    return recipientIds.length;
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

        if (!(await requireAccess(pool, req, res, trangBiId, "read"))) return;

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

router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();
        await ensureNhatKyMoMayTable(pool);

        const result = await pool.request()
            .input("operation_id", sql.Int, id)
            .query(`
                SELECT
                    nk.operation_id,
                    nk.trang_bi_id,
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
                    tb.ghi_chu AS trang_bi_ghi_chu,
                    t.hai_doi_id,
                    t.ten_tau,
                    t.ky_hieu_tau,
                    hd.ten_hai_doi,
                    n.ten_nganh,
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
                LEFT JOIN Tau t ON tb.tau_id = t.tau_id
                LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
                LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
                LEFT JOIN NguoiDung nd ON nk.nguoi_thuc_hien_id = nd.user_id
                WHERE nk.operation_id = @operation_id
            `);

        const operation = result.recordset[0];

        if (!operation) {
            return res.status(404).json({
                success: false,
                error: "Không tìm thấy nhật ký mở máy"
            });
        }

        if (!(await requireAccess(pool, req, res, operation.trang_bi_id, "read"))) return;

        res.json(operation);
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

        const insertResult = await pool.request()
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
                OUTPUT INSERTED.operation_id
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

        const detectedIssue = getDetectedIssue({
            tinhTrangKyThuat: tinh_trang_ky_thuat,
            hongHocPhatHien: hong_hoc_phat_hien
        });

        if (detectedIssue.detected) {
            await markTrangBiBroken(pool, trang_bi_id);
        }

        try {
            await notifyDamageDetected(pool, {
                operationId: insertResult.recordset[0]?.operation_id,
                trangBiId: trang_bi_id,
                userId,
                ngayMoMay: ngay_mo_may,
                tinhTrangKyThuat: tinh_trang_ky_thuat,
                hongHocPhatHien: hong_hoc_phat_hien
            });
        } catch (notifyErr) {
            console.error("Không thể gửi thông báo hỏng hóc trang bị:", notifyErr.message);
        }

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

        const previousIssue = getDetectedIssue({
            tinhTrangKyThuat: operation.tinh_trang_ky_thuat,
            hongHocPhatHien: operation.hong_hoc_phat_hien
        });
        const nextIssue = getDetectedIssue({
            tinhTrangKyThuat: tinh_trang_ky_thuat,
            hongHocPhatHien: hong_hoc_phat_hien
        });

        if (nextIssue.detected) {
            await markTrangBiBroken(pool, operation.trang_bi_id);
        }

        if (!previousIssue.detected && nextIssue.detected) {
            try {
                await notifyDamageDetected(pool, {
                    operationId: id,
                    trangBiId: operation.trang_bi_id,
                    userId,
                    ngayMoMay: ngay_mo_may,
                    tinhTrangKyThuat: tinh_trang_ky_thuat,
                    hongHocPhatHien: hong_hoc_phat_hien
                });
            } catch (notifyErr) {
                console.error("Không thể gửi thông báo hỏng hóc trang bị:", notifyErr.message);
            }
        }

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
