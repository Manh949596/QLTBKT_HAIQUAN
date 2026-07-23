const crypto = require("crypto");

const { connectDB, sql } = require("../config/db");

const SESSION_TTL_SECONDS = Number(process.env.AUTH_SESSION_TTL_SECONDS || 12 * 60 * 60);
const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET ||
  crypto.randomBytes(48).toString("base64url");

if (!process.env.AUTH_SESSION_SECRET) {
  console.warn(
    "AUTH_SESSION_SECRET chưa được cấu hình; phiên đăng nhập sẽ hết hiệu lực khi backend khởi động lại."
  );
}

function encode(value) {
  return Buffer.from(value).toString("base64url");
}

function sign(value) {
  return crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(value)
    .digest("base64url");
}

function createSessionToken(userId) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = encode(JSON.stringify({
    sub: Number(userId),
    iat: issuedAt,
    exp: issuedAt + SESSION_TTL_SECONDS
  }));

  return `${payload}.${sign(payload)}`;
}

function verifySessionToken(token) {
  const [payload, signature] = String(token || "").split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);

    if (!Number.isInteger(parsed.sub) || parsed.sub <= 0 || parsed.exp <= now) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function getBearerToken(req) {
  const authorization = String(req.headers.authorization || "");
  const [scheme, token] = authorization.split(" ");

  return scheme?.toLowerCase() === "bearer" && token ? token : null;
}

async function loadActiveUser(userId) {
  const pool = await connectDB();
  const result = await pool.request()
    .input("user_id", sql.Int, userId)
    .query(`
      SELECT
        nd.user_id,
        nd.vai_tro_id,
        nd.lu_doan_id,
        nd.hai_doi_id,
        nd.tau_id,
        nd.nganh_id,
        nd.username,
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
      INNER JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
      LEFT JOIN LuDoan ld ON nd.lu_doan_id = ld.lu_doan_id
      LEFT JOIN HaiDoi hd ON nd.hai_doi_id = hd.hai_doi_id
      LEFT JOIN Tau t ON nd.tau_id = t.tau_id
      LEFT JOIN Nganh n ON nd.nganh_id = n.nganh_id
      WHERE nd.user_id = @user_id
        AND nd.trang_thai = 1
    `);

  return result.recordset[0] || null;
}

async function requireSession(req, res, next) {
  try {
    const session = verifySessionToken(getBearerToken(req));

    if (!session) {
      return res.status(401).json({
        success: false,
        error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."
      });
    }

    const user = await loadActiveUser(session.sub);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: "Tài khoản không còn hoạt động."
      });
    }

    req.session = session;
    req.user = user;
    return next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
}

module.exports = {
  createSessionToken,
  requireSession,
  verifySessionToken
};
