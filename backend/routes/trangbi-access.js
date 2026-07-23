const { sql } = require("../config/db");

function normalizeRole(roleName = "") {
    return String(roleName || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Ä‘/g, "d")
        .replace(/Ã„â€˜/g, "d")
        .replace(/\s+/g, " ")
        .trim();
}

function isTruongNganh(roleName = "") {
    return normalizeRole(roleName).includes("truong nganh");
}

function isNhanVienKyThuat(roleName = "") {
    return normalizeRole(roleName).includes("nhan vien ky thuat");
}

function isThuyenTruong(roleName = "") {
    return normalizeRole(roleName).includes("thuyen truong");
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

async function getTrangBiAccess(pool, userId, trangBiId, options = {}) {
    const mode = options.mode || "write";

    if (!userId || !trangBiId) {
        return {
            allowed: false,
            status: 400,
            error: "Thiếu thông tin người dùng hoặc trang bị"
        };
    }

    const userResult = await pool.request()
        .input("user_id", sql.Int, userId)
        .query(`
            SELECT
                nd.user_id,
                nd.tau_id,
                nd.nganh_id,
                vt.ten_vai_tro
            FROM NguoiDung nd
            LEFT JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
            WHERE nd.user_id = @user_id
            AND nd.trang_thai = 1
        `);

    if (userResult.recordset.length === 0) {
        return {
            allowed: false,
            status: 403,
            error: "Không tìm thấy người dùng hợp lệ"
        };
    }

    const trangBiResult = await pool.request()
        .input("trang_bi_id", sql.Int, trangBiId)
        .query(`
            SELECT trang_bi_id, tau_id, nganh_id
            FROM TrangBiKyThuat
            WHERE trang_bi_id = @trang_bi_id
        `);

    if (trangBiResult.recordset.length === 0) {
        return {
            allowed: false,
            status: 404,
            error: "Không tìm thấy trang bị"
        };
    }

    const user = userResult.recordset[0];
    const trangBi = trangBiResult.recordset[0];

    if (isTruongNganh(user.ten_vai_tro) && Number(user.nganh_id) === Number(trangBi.nganh_id)) {
        return { allowed: true, user, trangBi };
    }

    if (
        mode === "read" &&
        isThuyenTruong(user.ten_vai_tro) &&
        Number(user.tau_id) === Number(trangBi.tau_id)
    ) {
        return {
            allowed: true,
            readOnly: true,
            user,
            trangBi
        };
    }

    if (isNhanVienKyThuat(user.ten_vai_tro)) {
        await ensurePhanCongTable(pool);

        const phanCongResult = await pool.request()
            .input("trang_bi_id", sql.Int, trangBiId)
            .input("nhan_vien_id", sql.Int, userId)
            .query(`
                SELECT phan_cong_id
                FROM PhanCongTrangBi
                WHERE trang_bi_id = @trang_bi_id
                AND nhan_vien_id = @nhan_vien_id
                AND trang_thai = 1
            `);

        if (phanCongResult.recordset.length > 0) {
            return { allowed: true, user, trangBi };
        }
    }

    return {
        allowed: false,
        status: 403,
        error: "Bạn không có quyền thao tác trên trang bị này"
    };
}

function getRequestUserId(req) {
    return req.body?.user_id || req.query?.user_id;
}

module.exports = {
    getTrangBiAccess,
    getRequestUserId,
    isNhanVienKyThuat,
    isThuyenTruong,
    isTruongNganh
};
