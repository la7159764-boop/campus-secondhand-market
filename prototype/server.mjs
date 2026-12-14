import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { CATEGORIES, CONDITIONS, CAMPUS_LOCATIONS, REVIEW_TAGS, createSeedData } from './seed-data.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STUDENT_PEPPER = 'campus-market-edu-salt-v2-2026';
const MAX_JSON_BODY = 8 * 1024 * 1024; // 8MB to allow base64 image upload <= 5MB raw
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;

function nowIso() {
  return new Date().toISOString();
}

function genId(prefix) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.pbkdf2Sync(String(password), salt, 31000, 32, 'sha256').toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expected] = stored.split(':');
  const actual = crypto.pbkdf2Sync(String(password), salt, 31000, 32, 'sha256').toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

function hashStudentId(studentId) {
  return crypto.createHash('sha256').update(`${STUDENT_PEPPER}:${studentId.trim()}`).digest('hex');
}

function maskStudentId(studentId) {
  const s = String(studentId || '').trim();
  if (s.length <= 4) return '****';
  return `${s.slice(0, 4)}****${s.slice(-2)}`;
}

function detectImageType(buf) {
  if (!buf || buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_JSON_BODY) {
        reject(Object.assign(new Error('请求体超出大小限制'), { statusCode: 413, code: 'PAYLOAD_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text.trim()) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(Object.assign(new Error('无效的 JSON 请求格式'), { statusCode: 400, code: 'INVALID_JSON' }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function initDatabase(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      nickname TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      student_hash TEXT UNIQUE,
      student_masked TEXT,
      department TEXT NOT NULL DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
      account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'restricted')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      original_price_cents INTEGER NOT NULL DEFAULT 0 CHECK (original_price_cents >= 0),
      condition TEXT NOT NULL,
      campus_location TEXT NOT NULL,
      description TEXT NOT NULL,
      visual_key TEXT NOT NULL DEFAULT 'box',
      images_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reserved', 'sold', 'hidden')),
      views INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS products_search_idx ON products(status, category, price_cents, created_at DESC);

    CREATE TABLE IF NOT EXISTS favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS wants (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      budget_cents INTEGER NOT NULL CHECK (budget_cents >= 0),
      campus_location TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id),
      buyer_id TEXT NOT NULL REFERENCES users(id),
      seller_id TEXT NOT NULL REFERENCES users(id),
      title_snapshot TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      meetup_location TEXT NOT NULL,
      buyer_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('pending', 'delivery', 'completed', 'cancelled')),
      cancel_requested INTEGER NOT NULL DEFAULT 0 CHECK (cancel_requested IN (0, 1)),
      cancel_request_reason TEXT,
      cancel_reason TEXT,
      created_at TEXT NOT NULL,
      confirmed_at TEXT,
      completed_at TEXT,
      cancelled_at TEXT,
      CHECK (buyer_id <> seller_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_order_per_product
      ON orders(product_id) WHERE status IN ('pending', 'delivery');

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      reviewer_id TEXT NOT NULL REFERENCES users(id),
      target_id TEXT NOT NULL REFERENCES users(id),
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      tags_json TEXT NOT NULL DEFAULT '[]',
      body TEXT NOT NULL,
      hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
      created_at TEXT NOT NULL,
      UNIQUE (order_id, reviewer_id),
      CHECK (reviewer_id <> target_id)
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_a TEXT NOT NULL REFERENCES users(id),
      user_b TEXT NOT NULL REFERENCES users(id),
      context_type TEXT NOT NULL CHECK (context_type IN ('product', 'want')),
      context_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK (user_a < user_b),
      UNIQUE (user_a, user_b, context_type, context_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      attached_product_id TEXT,
      read_by_recipient INTEGER NOT NULL DEFAULT 0 CHECK (read_by_recipient IN (0, 1)),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS messages_cursor_idx ON messages(conversation_id, id);

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id),
      object_type TEXT NOT NULL CHECK (object_type IN ('product', 'order', 'want', 'review')),
      object_id TEXT NOT NULL,
      object_title TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dismissed', 'resolved')),
      action_taken TEXT,
      resolution TEXT,
      handled_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id TEXT REFERENCES users(id),
      actor_name TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      object_type TEXT NOT NULL DEFAULT '',
      object_id TEXT NOT NULL DEFAULT '',
      before_state TEXT,
      after_state TEXT,
      request_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      user_id TEXT NOT NULL REFERENCES users(id),
      idem_key TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, idem_key)
    );
  `);
}

function seedDatabase(db, forceReset = false) {
  if (forceReset) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DELETE FROM idempotency_keys;
      DELETE FROM audit_logs;
      DELETE FROM reports;
      DELETE FROM messages;
      DELETE FROM conversations;
      DELETE FROM reviews;
      DELETE FROM orders;
      DELETE FROM favorites;
      DELETE FROM wants;
      DELETE FROM products;
      DELETE FROM sessions;
      DELETE FROM users;
      PRAGMA foreign_keys = ON;
    `);
  }

  const count = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (count > 0) return;

  const data = createSeedData();
  db.exec('BEGIN IMMEDIATE');
  try {
    const insertUser = db.prepare(`
      INSERT INTO users (id, username, nickname, password_hash, student_hash, student_masked, department, verified, role, account_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const u of data.users) {
      insertUser.run(
        u.id,
        u.username,
        u.nickname,
        hashPassword(u.password),
        u.studentId ? hashStudentId(u.studentId) : null,
        u.studentMasked,
        u.department,
        u.verified ? 1 : 0,
        u.role,
        u.accountStatus,
        u.createdAt
      );
    }

    const insertProduct = db.prepare(`
      INSERT INTO products (id, seller_id, title, category, price_cents, original_price_cents, condition, campus_location, description, visual_key, images_json, status, views, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of data.products) {
      insertProduct.run(
        p.id,
        p.sellerId,
        p.title,
        p.category,
        p.priceCents,
        p.originalPriceCents || 0,
        p.condition,
        p.campusLocation,
        p.description,
        p.visualKey,
        JSON.stringify(p.images || []),
        p.status,
        p.views || 0,
        p.createdAt,
        p.updatedAt
      );
    }

    const insertWant = db.prepare(`
      INSERT INTO wants (id, owner_id, title, category, budget_cents, campus_location, description, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const w of data.wants) {
      insertWant.run(w.id, w.ownerId, w.title, w.category, w.budgetCents, w.campusLocation, w.description, w.status, w.createdAt);
    }

    const insertOrder = db.prepare(`
      INSERT INTO orders (id, product_id, buyer_id, seller_id, title_snapshot, price_cents, meetup_location, buyer_note, status, cancel_requested, cancel_request_reason, cancel_reason, created_at, confirmed_at, completed_at, cancelled_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const o of data.orders) {
      insertOrder.run(
        o.id, o.productId, o.buyerId, o.sellerId, o.titleSnapshot, o.priceCents,
        o.meetupLocation, o.buyerNote, o.status, o.cancelRequested ? 1 : 0,
        o.cancelRequestReason, o.cancelReason, o.createdAt, o.confirmedAt, o.completedAt, o.cancelledAt
      );
    }

    const insertReview = db.prepare(`
      INSERT INTO reviews (id, order_id, reviewer_id, target_id, rating, tags_json, body, hidden, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of data.reviews) {
      insertReview.run(r.id, r.orderId, r.reviewerId, r.targetId, r.rating, JSON.stringify(r.tags || []), r.body, r.hidden ? 1 : 0, r.createdAt);
    }

    const insertConv = db.prepare(`
      INSERT INTO conversations (id, user_a, user_b, context_type, context_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of data.conversations) {
      insertConv.run(c.id, c.userA, c.userB, c.contextType, c.contextId, c.createdAt, c.updatedAt);
    }

    const insertMsg = db.prepare(`
      INSERT INTO messages (conversation_id, sender_id, body, attached_product_id, read_by_recipient, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const m of data.messages) {
      insertMsg.run(m.conversationId, m.senderId, m.body, m.attachedProductId, m.readByRecipient ? 1 : 0, m.createdAt);
    }

    const insertReport = db.prepare(`
      INSERT INTO reports (id, reporter_id, object_type, object_id, object_title, reason, status, action_taken, resolution, handled_by, created_at, resolved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const rep of data.reports) {
      insertReport.run(
        rep.id, rep.reporterId, rep.objectType, rep.objectId, rep.objectTitle,
        rep.reason, rep.status, rep.actionTaken, rep.resolution, rep.handledBy, rep.createdAt, rep.resolvedAt
      );
    }

    db.prepare(`
      INSERT INTO audit_logs (actor_id, actor_name, action, object_type, object_id, before_state, after_state, request_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('u_admin', '校园管理员', 'system.seed', 'system', 'v3.0', null, JSON.stringify({ products: data.products.length, users: data.users.length }), 'req_seed_init', nowIso());

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function createAppServer(options = {}) {
  const dataDir = options.dataDir || path.join(__dirname, 'data');
  const uploadDir = options.uploadDir || path.join(__dirname, 'uploads');
  const dbPath = options.dbPath || path.join(dataDir, 'campus_market.db');

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  fs.mkdirSync(uploadDir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  initDatabase(db);
  seedDatabase(db, false);

  function writeAudit(actor, action, objectType, objectId, beforeState, afterState, requestId) {
    db.prepare(`
      INSERT INTO audit_logs (actor_id, actor_name, action, object_type, object_id, before_state, after_state, request_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      actor?.id || null,
      actor?.nickname || '系统',
      action,
      objectType || '',
      objectId || '',
      beforeState == null ? null : JSON.stringify(beforeState),
      afterState == null ? null : JSON.stringify(afterState),
      requestId,
      nowIso()
    );
  }

  function getUserCredit(userId) {
    const rows = db.prepare(`
      SELECT rating FROM reviews WHERE target_id = ? AND hidden = 0
    `).all(userId);
    const count = rows.length;
    if (count === 0) {
      return { avgRating: null, reviewCount: 0, label: '暂无评价', breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };
    }
    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    for (const r of rows) {
      sum += r.rating;
      breakdown[r.rating] = (breakdown[r.rating] || 0) + 1;
    }
    const avg = Number((sum / count).toFixed(1));
    return { avgRating: avg, reviewCount: count, label: `${avg.toFixed(1)}分 · ${count}条评价`, breakdown };
  }

  function serializeUser(row, includePrivate = false) {
    if (!row) return null;
    const credit = getUserCredit(row.id);
    const out = {
      id: row.id,
      username: row.username,
      nickname: row.nickname,
      studentMasked: row.student_masked || null,
      department: row.department || '',
      verified: Boolean(row.verified),
      role: row.role,
      accountStatus: row.account_status,
      credit,
      createdAt: row.created_at
    };
    if (includePrivate) {
      const unreadCount = db.prepare(`
        SELECT COUNT(*) AS cnt
        FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        WHERE (c.user_a = ? OR c.user_b = ?) AND m.sender_id <> ? AND m.read_by_recipient = 0
      `).get(row.id, row.id, row.id).cnt;
      const activeOrders = db.prepare(`
        SELECT COUNT(*) AS cnt FROM orders
        WHERE (buyer_id = ? OR seller_id = ?) AND status IN ('pending', 'delivery')
      `).get(row.id, row.id).cnt;
      out.unreadMessages = unreadCount;
      out.activeOrders = activeOrders;
    }
    return out;
  }

  function serializeProduct(row, currentUserId = null) {
    if (!row) return null;
    const seller = db.prepare('SELECT * FROM users WHERE id = ?').get(row.seller_id);
    const favCount = db.prepare('SELECT COUNT(*) AS cnt FROM favorites WHERE product_id = ?').get(row.id).cnt;
    const favorited = currentUserId
      ? Boolean(db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND product_id = ?').get(currentUserId, row.id))
      : false;
    let images = [];
    try { images = JSON.parse(row.images_json || '[]'); } catch { images = []; }
    return {
      id: row.id,
      sellerId: row.seller_id,
      seller: serializeUser(seller),
      title: row.title,
      category: row.category,
      priceCents: row.price_cents,
      originalPriceCents: row.original_price_cents || 0,
      condition: row.condition,
      campusLocation: row.campus_location,
      description: row.description,
      visualKey: row.visual_key,
      images,
      status: row.status,
      views: row.views,
      favoriteCount: favCount,
      favorited,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  function serializeWant(row) {
    const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(row.owner_id);
    return {
      id: row.id,
      ownerId: row.owner_id,
      owner: serializeUser(owner),
      title: row.title,
      category: row.category,
      budgetCents: row.budget_cents,
      campusLocation: row.campus_location,
      description: row.description,
      status: row.status,
      createdAt: row.created_at
    };
  }

  function serializeOrder(row, currentUserId) {
    const buyer = db.prepare('SELECT * FROM users WHERE id = ?').get(row.buyer_id);
    const seller = db.prepare('SELECT * FROM users WHERE id = ?').get(row.seller_id);
    const product = db.prepare('SELECT id, visual_key, images_json, category, condition, status FROM products WHERE id = ?').get(row.product_id);
    let images = [];
    try { images = JSON.parse(product?.images_json || '[]'); } catch { images = []; }
    const myReview = currentUserId
      ? db.prepare('SELECT id, rating, body, created_at FROM reviews WHERE order_id = ? AND reviewer_id = ?').get(row.id, currentUserId)
      : null;
    const otherId = row.buyer_id === currentUserId ? row.seller_id : row.buyer_id;
    const otherReview = otherId
      ? db.prepare('SELECT id, rating, body, hidden, created_at FROM reviews WHERE order_id = ? AND reviewer_id = ?').get(row.id, otherId)
      : null;
    return {
      id: row.id,
      productId: row.product_id,
      productVisualKey: product?.visual_key || 'box',
      productImages: images,
      productCategory: product?.category || '',
      productCondition: product?.condition || '',
      productStatus: product?.status || '',
      buyerId: row.buyer_id,
      sellerId: row.seller_id,
      buyer: serializeUser(buyer),
      seller: serializeUser(seller),
      titleSnapshot: row.title_snapshot,
      priceCents: row.price_cents,
      meetupLocation: row.meetup_location,
      buyerNote: row.buyer_note,
      status: row.status,
      cancelRequested: Boolean(row.cancel_requested),
      cancelRequestReason: row.cancel_request_reason,
      cancelReason: row.cancel_reason,
      createdAt: row.created_at,
      confirmedAt: row.confirmed_at,
      completedAt: row.completed_at,
      cancelledAt: row.cancelled_at,
      myReview: myReview || null,
      otherReview: otherReview && !otherReview.hidden ? otherReview : null
    };
  }

  function createSessionCookie(userId) {
    const token = crypto.randomBytes(24).toString('hex');
    const createdAt = nowIso();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, userId, createdAt, expiresAt);
    return `cm_sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
  }

  function getSessionUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies.cm_sid;
    if (!token) return null;
    const sess = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
    if (!sess) return null;
    if (new Date(sess.expires_at).getTime() < Date.now()) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
    return db.prepare('SELECT * FROM users WHERE id = ?').get(sess.user_id) || null;
  }

  function sendJson(res, statusCode, payload, extraHeaders = {}) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Cache-Control': 'no-store',
      ...extraHeaders
    });
    res.end(body);
  }

  function ok(res, data, requestId, statusCode = 200, extraHeaders = {}) {
    sendJson(res, statusCode, { data, requestId }, extraHeaders);
  }

  function fail(res, statusCode, code, message, requestId) {
    sendJson(res, statusCode, { error: { code, message, requestId } });
  }

  function requireAuth(user, res, requestId) {
    if (!user) {
      fail(res, 401, 'UNAUTHORIZED', '请先登录账号', requestId);
      return false;
    }
    return true;
  }

  function requireActiveAndVerified(user, res, requestId) {
    if (!requireAuth(user, res, requestId)) return false;
    if (user.account_status === 'restricted') {
      fail(res, 403, 'ACCOUNT_RESTRICTED', '您的账号当前处于受限状态，暂不允许执行此操作，请联系校园管理员', requestId);
      return false;
    }
    if (!user.verified) {
      fail(res, 403, 'CAMPUS_UNVERIFIED', '请先在个人中心完成校园学号实名认证后再继续', requestId);
      return false;
    }
    return true;
  }

  function requireAdmin(user, res, requestId) {
    if (!requireAuth(user, res, requestId)) return false;
    if (user.role !== 'admin') {
      fail(res, 403, 'ADMIN_REQUIRED', '仅限校园管理员访问治理台接口', requestId);
      return false;
    }
    return true;
  }

  const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon'
  };

  function serveStatic(res, filePath) {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    fs.createReadStream(filePath).pipe(res);
  }

  async function handleRequest(req, res) {
    const requestId = genId('req');
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;
    const method = req.method.toUpperCase();

    try {
      // Static uploads
      if (method === 'GET' && pathname.startsWith('/uploads/')) {
        const safeName = path.basename(pathname.slice('/uploads/'.length));
        if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
          res.writeHead(400);
          res.end('Bad filename');
          return;
        }
        return serveStatic(res, path.join(uploadDir, safeName));
      }

      // Static frontend files & dedicated multi-platform entry pages
      if (method === 'GET' && !pathname.startsWith('/api/')) {
        const entryAliases = {
          '/': 'index.html',
          '/index.html': 'index.html',
          '/ios': 'client-ios.html',
          '/client-ios.html': 'client-ios.html',
          '/android': 'client-android.html',
          '/client-android.html': 'client-android.html',
          '/ipad': 'client-ipad.html',
          '/client-ipad.html': 'client-ipad.html',
          '/imac': 'client-imac.html',
          '/client-imac.html': 'client-imac.html',
          '/windows': 'client-windows.html',
          '/client-windows.html': 'client-windows.html',
          '/admin': 'admin.html',
          '/admin.html': 'admin.html'
        };
        if (entryAliases[pathname]) {
          return serveStatic(res, path.join(__dirname, entryAliases[pathname]));
        }
        const allowedStatic = new Set(['/styles.css', '/app.js', '/liquid-glass.js', '/seed-data.mjs']);
        if (allowedStatic.has(pathname)) {
          return serveStatic(res, path.join(__dirname, pathname.slice(1)));
        }
        return serveStatic(res, path.join(__dirname, 'index.html'));
      }

      const currentUser = getSessionUser(req);

      // ===== Health & Meta =====
      if (method === 'GET' && pathname === '/api/health') {
        const dbCheck = db.prepare('SELECT 1 AS ok').get();
        return ok(res, {
          status: 'ok',
          database: dbCheck.ok === 1 ? 'sqlite-ready' : 'error',
          mode: 'fullstack-server',
          version: '3.0.0',
          time: nowIso()
        }, requestId);
      }

      if (method === 'GET' && pathname === '/api/meta') {
        const demoUsers = db.prepare(`
          SELECT id, username, nickname, department, verified, role, account_status, student_masked
          FROM users WHERE id IN ('u1', 'u2', 'u4', 'u3', 'u_admin')
          ORDER BY CASE id WHEN 'u1' THEN 1 WHEN 'u2' THEN 2 WHEN 'u4' THEN 3 WHEN 'u3' THEN 4 ELSE 5 END
        `).all().map((u) => ({
          id: u.id,
          username: u.username,
          nickname: u.nickname,
          department: u.department,
          verified: Boolean(u.verified),
          role: u.role,
          accountStatus: u.account_status,
          studentMasked: u.student_masked
        }));

        const stats = {
          activeProducts: db.prepare("SELECT COUNT(*) AS cnt FROM products WHERE status = 'active'").get().cnt,
          verifiedUsers: db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE verified = 1').get().cnt,
          completedOrders: db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'completed'").get().cnt,
          activeWants: db.prepare("SELECT COUNT(*) AS cnt FROM wants WHERE status = 'active'").get().cnt
        };

        const locationCounts = {};
        for (const loc of CAMPUS_LOCATIONS) {
          locationCounts[loc.name] = db.prepare(
            "SELECT COUNT(*) AS cnt FROM products WHERE status = 'active' AND campus_location = ?"
          ).get(loc.name).cnt;
        }

        return ok(res, {
          categories: CATEGORIES,
          conditions: CONDITIONS,
          campusLocations: CAMPUS_LOCATIONS.map((l) => ({ ...l, activeCount: locationCounts[l.name] || 0 })),
          reviewTags: REVIEW_TAGS,
          demoUsers,
          stats,
          currentUser: serializeUser(currentUser, true)
        }, requestId);
      }

      // ===== Auth & Identity (FR01) =====
      if (method === 'GET' && pathname === '/api/auth/me') {
        return ok(res, { user: serializeUser(currentUser, true) }, requestId);
      }

      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim().toLowerCase();
        const nickname = String(body.nickname || '').trim();
        const password = String(body.password || '');
        const department = String(body.department || '').trim().slice(0, 40);

        if (!/^[a-z0-9_]{3,24}$/.test(username)) {
          return fail(res, 400, 'INVALID_USERNAME', '登录账号须为 3-24 位字母、数字或下划线', requestId);
        }
        if (nickname.length < 2 || nickname.length > 24) {
          return fail(res, 400, 'INVALID_NICKNAME', '昵称长度需为 2-24 个字符', requestId);
        }
        if (password.length < 6 || password.length > 64) {
          return fail(res, 400, 'INVALID_PASSWORD', '密码长度需为 6-64 位', requestId);
        }
        const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
        if (exists) {
          return fail(res, 409, 'USERNAME_TAKEN', '该登录账号已被注册', requestId);
        }

        const id = genId('u');
        const createdAt = nowIso();
        db.prepare(`
          INSERT INTO users (id, username, nickname, password_hash, student_hash, student_masked, department, verified, role, account_status, created_at)
          VALUES (?, ?, ?, ?, NULL, NULL, ?, 0, 'student', 'active', ?)
        `).run(id, username, nickname, hashPassword(password), department || '本校在校生', createdAt);

        const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        writeAudit(newUser, 'auth.register', 'user', id, null, { username, nickname }, requestId);
        const cookie = createSessionCookie(id);
        return ok(res, { user: serializeUser(newUser, true) }, requestId, 201, { 'Set-Cookie': cookie });
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim().toLowerCase();
        const password = String(body.password || '');
        const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
        if (!user || !verifyPassword(password, user.password_hash)) {
          return fail(res, 401, 'INVALID_CREDENTIALS', '账号或密码不正确', requestId);
        }
        const cookie = createSessionCookie(user.id);
        writeAudit(user, 'auth.login', 'user', user.id, null, { username }, requestId);
        return ok(res, { user: serializeUser(user, true) }, requestId, 200, { 'Set-Cookie': cookie });
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        const cookies = parseCookies(req.headers.cookie);
        if (cookies.cm_sid) {
          db.prepare('DELETE FROM sessions WHERE token = ?').run(cookies.cm_sid);
        }
        return ok(res, { loggedOut: true }, requestId, 200, {
          'Set-Cookie': 'cm_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
        });
      }

      // Classroom presentation convenience switcher (creates a real server session cookie)
      if (method === 'POST' && pathname === '/api/auth/demo-switch') {
        const body = await readJsonBody(req);
        const targetId = String(body.userId || '');
        const allowedDemo = new Set(['u1', 'u2', 'u4', 'u3', 'u_admin']);
        if (!allowedDemo.has(targetId)) {
          return fail(res, 400, 'INVALID_DEMO_USER', '不支持切换至该演示账号', requestId);
        }
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
        if (!user) return fail(res, 404, 'USER_NOT_FOUND', '演示账号不存在', requestId);
        const cookie = createSessionCookie(user.id);
        return ok(res, { user: serializeUser(user, true) }, requestId, 200, { 'Set-Cookie': cookie });
      }

      // Campus Student ID binding (FR01)
      if (method === 'POST' && pathname === '/api/auth/campus') {
        if (!requireAuth(currentUser, res, requestId)) return;
        const body = await readJsonBody(req);
        const studentId = String(body.studentId || '').trim();
        const department = String(body.department || '').trim().slice(0, 40);

        if (!/^\d{8,12}$/.test(studentId)) {
          return fail(res, 400, 'INVALID_STUDENT_ID', '请输入 8-12 位纯数字校园学号（如 20251499）', requestId);
        }
        if (currentUser.verified) {
          return fail(res, 409, 'ALREADY_VERIFIED', '当前账号已完成校园学号绑定', requestId);
        }

        const hashed = hashStudentId(studentId);
        const masked = maskStudentId(studentId);
        const duplicate = db.prepare('SELECT id FROM users WHERE student_hash = ?').get(hashed);
        if (duplicate) {
          return fail(res, 409, 'STUDENT_ID_BOUND', '该学号已被其他有效账户绑定（每学号仅限绑定一个账户）', requestId);
        }

        const before = { verified: Boolean(currentUser.verified), studentMasked: currentUser.student_masked };
        db.prepare(`
          UPDATE users SET student_hash = ?, student_masked = ?, department = ?, verified = 1 WHERE id = ?
        `).run(hashed, masked, department || currentUser.department || '本校认证师生', currentUser.id);

        const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(currentUser.id);
        writeAudit(updated, 'auth.campus_bind', 'user', updated.id, before, { verified: true, studentMasked: masked }, requestId);
        return ok(res, { user: serializeUser(updated, true) }, requestId);
      }

      // ===== Image Uploads (UC02) =====
      if (method === 'POST' && pathname === '/api/uploads') {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const body = await readJsonBody(req);
        const rawBase64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
        if (!rawBase64) {
          return fail(res, 400, 'EMPTY_IMAGE', '请提供有效的图片内容', requestId);
        }
        const buf = Buffer.from(rawBase64, 'base64');
        if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
          return fail(res, 400, 'IMAGE_TOO_LARGE', '单张图片大小不可超过 5MB', requestId);
        }
        const detected = detectImageType(buf);
        if (!detected) {
          return fail(res, 400, 'INVALID_IMAGE_TYPE', '服务端文件头校验未通过：仅支持 PNG / JPEG / WebP / GIF 图片', requestId);
        }
        const filename = `${genId('img')}.${detected.ext}`;
        fs.writeFileSync(path.join(uploadDir, filename), buf);
        writeAudit(currentUser, 'upload.image', 'image', filename, null, { mime: detected.mime, bytes: buf.length }, requestId);
        return ok(res, { url: `/uploads/${filename}`, mime: detected.mime, bytes: buf.length }, requestId, 201);
      }

      // ===== Products (FR02, FR03) =====
      if (method === 'GET' && pathname === '/api/products') {
        const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
        const category = (urlObj.searchParams.get('category') || '').trim();
        const condition = (urlObj.searchParams.get('condition') || '').trim();
        const campusLocation = (urlObj.searchParams.get('campusLocation') || '').trim();
        const statusFilter = (urlObj.searchParams.get('status') || '').trim();
        const sellerId = (urlObj.searchParams.get('sellerId') || '').trim();
        const favoritesOnly = urlObj.searchParams.get('favoritesOnly') === '1';
        const sort = (urlObj.searchParams.get('sort') || 'newest').trim();
        const minStr = urlObj.searchParams.get('minPrice');
        const maxStr = urlObj.searchParams.get('maxPrice');
        const limit = Math.min(Math.max(parseInt(urlObj.searchParams.get('limit') || '50', 10) || 50, 1), 50);

        const minCents = minStr !== null && minStr !== '' ? Math.round(Number(minStr) * 100) : null;
        const maxCents = maxStr !== null && maxStr !== '' ? Math.round(Number(maxStr) * 100) : null;
        if ((minCents !== null && (!Number.isFinite(minCents) || minCents < 0)) ||
            (maxCents !== null && (!Number.isFinite(maxCents) || maxCents < 0))) {
          return fail(res, 400, 'INVALID_PRICE_FILTER', '价格筛选参数必须为非负数字', requestId);
        }
        if (minCents !== null && maxCents !== null && minCents > maxCents) {
          return fail(res, 400, 'INVALID_PRICE_RANGE', '最低价不能高于最高价', requestId);
        }

        const where = [];
        const params = [];

        if (sellerId) {
          where.push('p.seller_id = ?');
          params.push(sellerId);
          // Hide 'hidden' items from non-owner non-admin
          if (!currentUser || (currentUser.id !== sellerId && currentUser.role !== 'admin')) {
            where.push("p.status <> 'hidden'");
          }
        } else {
          where.push("p.status <> 'hidden'");
        }

        if (statusFilter && ['active', 'reserved', 'sold', 'hidden'].includes(statusFilter)) {
          where.push('p.status = ?');
          params.push(statusFilter);
        }
        if (category) {
          where.push('p.category = ?');
          params.push(category);
        }
        if (condition) {
          where.push('p.condition = ?');
          params.push(condition);
        }
        if (campusLocation) {
          where.push('p.campus_location = ?');
          params.push(campusLocation);
        }
        if (minCents !== null) {
          where.push('p.price_cents >= ?');
          params.push(minCents);
        }
        if (maxCents !== null) {
          where.push('p.price_cents <= ?');
          params.push(maxCents);
        }
        if (q) {
          where.push('(LOWER(p.title) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.campus_location) LIKE ?)');
          const pattern = `%${q}%`;
          params.push(pattern, pattern, pattern);
        }

        let joinClause = '';
        if (favoritesOnly) {
          if (!requireAuth(currentUser, res, requestId)) return;
          joinClause = 'JOIN favorites f ON f.product_id = p.id AND f.user_id = ?';
          params.unshift(currentUser.id);
        }

        let orderBy = "CASE p.status WHEN 'active' THEN 0 WHEN 'reserved' THEN 1 ELSE 2 END, p.created_at DESC";
        if (sort === 'price_asc') orderBy = 'p.price_cents ASC, p.created_at DESC';
        else if (sort === 'price_desc') orderBy = 'p.price_cents DESC, p.created_at DESC';
        else if (sort === 'popular') orderBy = 'p.views DESC, p.created_at DESC';

        const sql = `
          SELECT p.* FROM products p
          ${joinClause}
          ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
          ORDER BY ${orderBy}
          LIMIT ?
        `;
        params.push(limit);

        const rows = db.prepare(sql).all(...params);
        return ok(res, {
          items: rows.map((r) => serializeProduct(r, currentUser?.id)),
          total: rows.length
        }, requestId);
      }

      const productDetailMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
      if (method === 'GET' && productDetailMatch) {
        const id = decodeURIComponent(productDetailMatch[1]);
        const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        if (!row) return fail(res, 404, 'PRODUCT_NOT_FOUND', '商品不存在', requestId);
        if (row.status === 'hidden' && (!currentUser || (currentUser.id !== row.seller_id && currentUser.role !== 'admin'))) {
          return fail(res, 404, 'PRODUCT_HIDDEN', '该商品已下架', requestId);
        }
        db.prepare('UPDATE products SET views = views + 1 WHERE id = ?').run(id);
        const refreshed = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        return ok(res, { product: serializeProduct(refreshed, currentUser?.id) }, requestId);
      }

      if (method === 'POST' && pathname === '/api/products') {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        const category = String(body.category || '').trim();
        const condition = String(body.condition || '').trim();
        const campusLocation = String(body.campusLocation || CAMPUS_LOCATIONS[0].name).trim();
        const description = String(body.description || '').trim();
        const priceNum = Number(body.price);
        const origNum = body.originalPrice !== undefined && body.originalPrice !== '' ? Number(body.originalPrice) : 0;
        const visualKey = String(body.visualKey || 'box').trim().slice(0, 32);
        const images = Array.isArray(body.images) ? body.images.slice(0, 6).filter((x) => typeof x === 'string' && (x.startsWith('/uploads/') || x.startsWith('data:image/'))) : [];

        if (title.length < 2 || title.length > 50) {
          return fail(res, 400, 'INVALID_TITLE', '商品标题长度须在 2 至 50 字之间', requestId);
        }
        if (!CATEGORIES.includes(category)) {
          return fail(res, 400, 'INVALID_CATEGORY', '请选择合法的商品分类', requestId);
        }
        if (!CONDITIONS.includes(condition)) {
          return fail(res, 400, 'INVALID_CONDITION', '请选择合法的商品成色', requestId);
        }
        if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 99999) {
          return fail(res, 400, 'INVALID_PRICE', '价格须为大于等于 0 的有效金额', requestId);
        }
        if (description.length < 10 || description.length > 1000) {
          return fail(res, 400, 'INVALID_DESC', '商品说明长度须在 10 至 1000 字之间', requestId);
        }

        const priceCents = Math.round(priceNum * 100);
        const originalPriceCents = Number.isFinite(origNum) && origNum > 0 ? Math.round(origNum * 100) : 0;
        const id = genId('p');
        const ts = nowIso();
        db.prepare(`
          INSERT INTO products (id, seller_id, title, category, price_cents, original_price_cents, condition, campus_location, description, visual_key, images_json, status, views, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)
        `).run(id, currentUser.id, title, category, priceCents, originalPriceCents, condition, campusLocation, description, visualKey, JSON.stringify(images), ts, ts);

        const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        writeAudit(currentUser, 'product.create', 'product', id, null, { title, priceCents, category }, requestId);
        return ok(res, { product: serializeProduct(row, currentUser.id) }, requestId, 201);
      }

      if (method === 'PATCH' && productDetailMatch) {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const id = decodeURIComponent(productDetailMatch[1]);
        const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        if (!row) return fail(res, 404, 'PRODUCT_NOT_FOUND', '商品不存在', requestId);
        if (row.seller_id !== currentUser.id) {
          return fail(res, 403, 'NOT_PRODUCT_OWNER', '仅商品发布者可编辑或下架该商品', requestId);
        }
        if (row.status === 'reserved' || row.status === 'sold') {
          return fail(res, 409, 'PRODUCT_LOCKED', '已预订或已售出的商品不可编辑或下架，以保护订单成交快照', requestId);
        }

        const body = await readJsonBody(req);
        const before = { title: row.title, priceCents: row.price_cents, status: row.status };

        if (body.status === 'hidden' || body.status === 'active') {
          const nextStatus = body.status;
          db.prepare('UPDATE products SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, nowIso(), id);
          const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
          writeAudit(currentUser, nextStatus === 'hidden' ? 'product.hide' : 'product.relist', 'product', id, before, { status: nextStatus }, requestId);
          return ok(res, { product: serializeProduct(updated, currentUser.id) }, requestId);
        }

        const title = body.title !== undefined ? String(body.title).trim() : row.title;
        const category = body.category !== undefined ? String(body.category).trim() : row.category;
        const condition = body.condition !== undefined ? String(body.condition).trim() : row.condition;
        const campusLocation = body.campusLocation !== undefined ? String(body.campusLocation).trim() : row.campus_location;
        const description = body.description !== undefined ? String(body.description).trim() : row.description;
        const priceCents = body.price !== undefined ? Math.round(Number(body.price) * 100) : row.price_cents;
        const originalPriceCents = body.originalPrice !== undefined && body.originalPrice !== ''
          ? Math.round(Number(body.originalPrice) * 100)
          : row.original_price_cents;
        const visualKey = body.visualKey !== undefined ? String(body.visualKey).trim().slice(0, 32) : row.visual_key;
        const imagesJson = Array.isArray(body.images)
          ? JSON.stringify(body.images.slice(0, 6).filter((x) => typeof x === 'string' && (x.startsWith('/uploads/') || x.startsWith('data:image/'))))
          : row.images_json;

        if (title.length < 2 || title.length > 50) return fail(res, 400, 'INVALID_TITLE', '标题长度须为 2-50 字', requestId);
        if (!CATEGORIES.includes(category)) return fail(res, 400, 'INVALID_CATEGORY', '分类非法', requestId);
        if (!CONDITIONS.includes(condition)) return fail(res, 400, 'INVALID_CONDITION', '成色非法', requestId);
        if (!Number.isFinite(priceCents) || priceCents < 0) return fail(res, 400, 'INVALID_PRICE', '价格须大于等于 0', requestId);
        if (description.length < 10 || description.length > 1000) return fail(res, 400, 'INVALID_DESC', '说明长度须为 10-1000 字', requestId);

        db.prepare(`
          UPDATE products
          SET title = ?, category = ?, price_cents = ?, original_price_cents = ?, condition = ?, campus_location = ?, description = ?, visual_key = ?, images_json = ?, updated_at = ?
          WHERE id = ?
        `).run(title, category, priceCents, originalPriceCents, condition, campusLocation, description, visualKey, imagesJson, nowIso(), id);

        const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        writeAudit(currentUser, 'product.update', 'product', id, before, { title, priceCents, status: updated.status }, requestId);
        return ok(res, { product: serializeProduct(updated, currentUser.id) }, requestId);
      }

      const favMatch = pathname.match(/^\/api\/products\/([^/]+)\/favorite$/);
      if (method === 'POST' && favMatch) {
        if (!requireAuth(currentUser, res, requestId)) return;
        const productId = decodeURIComponent(favMatch[1]);
        const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
        if (!product) return fail(res, 404, 'PRODUCT_NOT_FOUND', '商品不存在', requestId);
        const existing = db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND product_id = ?').get(currentUser.id, productId);
        if (existing) {
          db.prepare('DELETE FROM favorites WHERE user_id = ? AND product_id = ?').run(currentUser.id, productId);
          return ok(res, { favorited: false }, requestId);
        }
        db.prepare('INSERT INTO favorites (user_id, product_id, created_at) VALUES (?, ?, ?)').run(currentUser.id, productId, nowIso());
        return ok(res, { favorited: true }, requestId);
      }

      // ===== Orders (FR05, FR06, FR07, NFR05) =====
      if (method === 'GET' && pathname === '/api/orders') {
        if (!requireAuth(currentUser, res, requestId)) return;
        const roleFilter = (urlObj.searchParams.get('role') || 'all').trim();
        let sql = 'SELECT * FROM orders WHERE (buyer_id = ? OR seller_id = ?) ORDER BY created_at DESC';
        let params = [currentUser.id, currentUser.id];
        if (roleFilter === 'buyer') {
          sql = 'SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC';
          params = [currentUser.id];
        } else if (roleFilter === 'seller') {
          sql = 'SELECT * FROM orders WHERE seller_id = ? ORDER BY created_at DESC';
          params = [currentUser.id];
        }
        const rows = db.prepare(sql).all(...params);
        return ok(res, { orders: rows.map((r) => serializeOrder(r, currentUser.id)) }, requestId);
      }

      if (method === 'POST' && pathname === '/api/orders') {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const body = await readJsonBody(req);
        const productId = String(body.productId || '').trim();
        const meetupLocation = String(body.meetupLocation || '').trim();
        const buyerNote = String(body.buyerNote || '').trim().slice(0, 200);
        const idemKey = String(req.headers['idempotency-key'] || '').trim();

        if (!productId) {
          return fail(res, 400, 'MISSING_PRODUCT_ID', '请指定要下单的商品', requestId);
        }

        const requestHash = crypto.createHash('sha256').update(JSON.stringify({ productId, meetupLocation, buyerNote })).digest('hex');

        db.exec('BEGIN IMMEDIATE');
        try {
          if (idemKey) {
            const cached = db.prepare('SELECT * FROM idempotency_keys WHERE user_id = ? AND idem_key = ?').get(currentUser.id, idemKey);
            if (cached) {
              if (cached.request_hash !== requestHash) {
                db.exec('ROLLBACK');
                return fail(res, 409, 'IDEMPOTENCY_CONFLICT', '相同的 Idempotency-Key 不能用于不同的下单请求内容', requestId);
              }
              db.exec('COMMIT');
              const parsed = JSON.parse(cached.response_json);
              return ok(res, { ...parsed, idempotentReplay: true }, requestId, cached.status_code);
            }
          }

          const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
          if (!product) {
            db.exec('ROLLBACK');
            return fail(res, 404, 'PRODUCT_NOT_FOUND', '商品不存在', requestId);
          }
          if (product.seller_id === currentUser.id) {
            db.exec('ROLLBACK');
            return fail(res, 400, 'SELF_PURCHASE_FORBIDDEN', '不能购买自己发布的闲置商品', requestId);
          }
          if (product.status !== 'active') {
            db.exec('ROLLBACK');
            return fail(res, 409, 'PRODUCT_UNAVAILABLE', `该商品当前状态为「${product.status === 'reserved' ? '已被预订' : product.status === 'sold' ? '已售出' : '已下架'}」，无法重复下单`, requestId);
          }

          const activeExisting = db.prepare("SELECT id FROM orders WHERE product_id = ? AND status IN ('pending', 'delivery')").get(productId);
          if (activeExisting) {
            db.exec('ROLLBACK');
            return fail(res, 409, 'PRODUCT_ALREADY_LOCKED', '该商品已被其他同学抢先锁定', requestId);
          }

          const orderId = genId('ord');
          const ts = nowIso();
          const finalMeetup = meetupLocation || product.campus_location;

          db.prepare(`
            INSERT INTO orders (id, product_id, buyer_id, seller_id, title_snapshot, price_cents, meetup_location, buyer_note, status, cancel_requested, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)
          `).run(orderId, product.id, currentUser.id, product.seller_id, product.title, product.price_cents, finalMeetup, buyerNote, ts);

          db.prepare("UPDATE products SET status = 'reserved', updated_at = ? WHERE id = ?").run(ts, product.id);

          const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
          const responsePayload = { order: serializeOrder(orderRow, currentUser.id) };

          if (idemKey) {
            db.prepare(`
              INSERT INTO idempotency_keys (user_id, idem_key, request_hash, status_code, response_json, created_at)
              VALUES (?, ?, ?, 201, ?, ?)
            `).run(currentUser.id, idemKey, requestHash, JSON.stringify(responsePayload), ts);
          }

          writeAudit(currentUser, 'order.create', 'order', orderId, { productStatus: 'active' }, { productStatus: 'reserved', orderStatus: 'pending', priceCents: product.price_cents }, requestId);
          db.exec('COMMIT');
          return ok(res, responsePayload, requestId, 201);
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch { /* ignore */ }
          if (String(err.message || '').includes('UNIQUE constraint failed')) {
            return fail(res, 409, 'CONCURRENT_ORDER_CONFLICT', '商品已被其他买家抢先下单锁定', requestId);
          }
          throw err;
        }
      }

      const orderActionMatch = pathname.match(/^\/api\/orders\/([^/]+)\/(confirm|complete|cancel|cancel-request|cancel-reject)$/);
      if (method === 'POST' && orderActionMatch) {
        if (!requireAuth(currentUser, res, requestId)) return;
        const orderId = decodeURIComponent(orderActionMatch[1]);
        const action = orderActionMatch[2];
        const body = await readJsonBody(req);

        db.exec('BEGIN IMMEDIATE');
        try {
          const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
          if (!order) {
            db.exec('ROLLBACK');
            return fail(res, 404, 'ORDER_NOT_FOUND', '订单不存在', requestId);
          }
          const isBuyer = order.buyer_id === currentUser.id;
          const isSeller = order.seller_id === currentUser.id;
          if (!isBuyer && !isSeller) {
            db.exec('ROLLBACK');
            return fail(res, 403, 'NOT_ORDER_PARTICIPANT', '您不是该订单的交易参与方', requestId);
          }

          const product = db.prepare('SELECT * FROM products WHERE id = ?').get(order.product_id);
          const before = { orderStatus: order.status, cancelRequested: Boolean(order.cancel_requested), productStatus: product?.status };
          const ts = nowIso();

          if (action === 'confirm') {
            if (!isSeller || order.status !== 'pending') {
              db.exec('ROLLBACK');
              return fail(res, 409, 'INVALID_TRANSITION', '仅卖家可在「待卖家确认」状态确认交易', requestId);
            }
            db.prepare("UPDATE orders SET status = 'delivery', confirmed_at = ? WHERE id = ?").run(ts, orderId);
          } else if (action === 'complete') {
            if (!isBuyer || order.status !== 'delivery') {
              db.exec('ROLLBACK');
              return fail(res, 409, 'INVALID_TRANSITION', '仅买家可在「待交付」状态确认收货完成交易', requestId);
            }
            db.prepare("UPDATE orders SET status = 'completed', cancel_requested = 0, completed_at = ? WHERE id = ?").run(ts, orderId);
            db.prepare("UPDATE products SET status = 'sold', updated_at = ? WHERE id = ?").run(ts, order.product_id);
          } else if (action === 'cancel-request') {
            if (!isBuyer || order.status !== 'delivery') {
              db.exec('ROLLBACK');
              return fail(res, 409, 'INVALID_TRANSITION', '仅买家可在「待交付」状态发起取消申请', requestId);
            }
            if (order.cancel_requested) {
              db.exec('ROLLBACK');
              return fail(res, 409, 'ALREADY_REQUESTED', '已发起取消申请，请等待卖家处理', requestId);
            }
            const reqReason = String(body.reason || '协商取消本次面交').trim().slice(0, 300);
            db.prepare('UPDATE orders SET cancel_requested = 1, cancel_request_reason = ? WHERE id = ?').run(reqReason, orderId);
          } else if (action === 'cancel-reject') {
            if (!isSeller || order.status !== 'delivery' || !order.cancel_requested) {
              db.exec('ROLLBACK');
              return fail(res, 409, 'INVALID_TRANSITION', '当前无需拒绝取消申请', requestId);
            }
            db.prepare('UPDATE orders SET cancel_requested = 0, cancel_request_reason = NULL WHERE id = ?').run(orderId);
          } else if (action === 'cancel') {
            const canCancel = (order.status === 'pending' && (isBuyer || isSeller)) || (order.status === 'delivery' && isSeller);
            if (!canCancel) {
              db.exec('ROLLBACK');
              return fail(res, 409, 'INVALID_TRANSITION', '待交付状态买家不可单方面取消，请发起取消请求由卖家确认', requestId);
            }
            const reason = String(body.reason || '').trim();
            if (reason.length < 2 || reason.length > 300) {
              db.exec('ROLLBACK');
              return fail(res, 400, 'REASON_REQUIRED', '取消订单须填写至少 2 字的原因说明', requestId);
            }
            db.prepare("UPDATE orders SET status = 'cancelled', cancel_requested = 0, cancel_reason = ?, cancelled_at = ? WHERE id = ?")
              .run(reason, ts, orderId);
            if (product && product.status === 'reserved') {
              db.prepare("UPDATE products SET status = 'active', updated_at = ? WHERE id = ?").run(ts, order.product_id);
            }
          }

          const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
          const updatedProduct = db.prepare('SELECT status FROM products WHERE id = ?').get(order.product_id);
          writeAudit(currentUser, `order.${action}`, 'order', orderId, before, {
            orderStatus: updatedOrder.status,
            cancelRequested: Boolean(updatedOrder.cancel_requested),
            productStatus: updatedProduct?.status
          }, requestId);
          db.exec('COMMIT');
          return ok(res, { order: serializeOrder(updatedOrder, currentUser.id) }, requestId);
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch { /* ignore */ }
          throw err;
        }
      }

      // ===== Reviews (FR08) =====
      const orderReviewMatch = pathname.match(/^\/api\/orders\/([^/]+)\/reviews$/);
      if (method === 'POST' && orderReviewMatch) {
        if (!requireAuth(currentUser, res, requestId)) return;
        const orderId = decodeURIComponent(orderReviewMatch[1]);
        const body = await readJsonBody(req);
        const rating = Number(body.rating);
        const reviewText = String(body.body || '').trim();
        const tags = Array.isArray(body.tags) ? body.tags.filter((t) => REVIEW_TAGS.includes(t)).slice(0, 4) : [];

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return fail(res, 400, 'INVALID_RATING', '评分须为 1 至 5 的整数', requestId);
        }
        if (reviewText.length < 1 || reviewText.length > 300) {
          return fail(res, 400, 'INVALID_REVIEW_BODY', '评价内容长度须在 1 至 300 字之间', requestId);
        }

        const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
        if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', '订单不存在', requestId);
        if (order.status !== 'completed') {
          return fail(res, 409, 'ORDER_NOT_COMPLETED', '仅已完成订单允许提交信用互评', requestId);
        }
        if (order.buyer_id !== currentUser.id && order.seller_id !== currentUser.id) {
          return fail(res, 403, 'NOT_ORDER_PARTICIPANT', '您无权评价此订单', requestId);
        }
        const targetId = order.buyer_id === currentUser.id ? order.seller_id : order.buyer_id;
        const dup = db.prepare('SELECT id FROM reviews WHERE order_id = ? AND reviewer_id = ?').get(orderId, currentUser.id);
        if (dup) {
          return fail(res, 409, 'ALREADY_REVIEWED', '您已对本笔订单提交过评价，不能重复评价', requestId);
        }

        const revId = genId('rev');
        db.prepare(`
          INSERT INTO reviews (id, order_id, reviewer_id, target_id, rating, tags_json, body, hidden, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
        `).run(revId, orderId, currentUser.id, targetId, rating, JSON.stringify(tags), reviewText, nowIso());

        writeAudit(currentUser, 'review.create', 'review', revId, null, { orderId, targetId, rating }, requestId);
        return ok(res, {
          review: { id: revId, orderId, reviewerId: currentUser.id, targetId, rating, tags, body: reviewText },
          targetCredit: getUserCredit(targetId)
        }, requestId, 201);
      }

      const userReviewsMatch = pathname.match(/^\/api\/users\/([^/]+)\/reviews$/);
      if (method === 'GET' && userReviewsMatch) {
        const targetId = decodeURIComponent(userReviewsMatch[1]);
        const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
        if (!target) return fail(res, 404, 'USER_NOT_FOUND', '用户不存在', requestId);

        const rows = db.prepare(`
          SELECT r.*, u.nickname AS reviewer_name, u.student_masked AS reviewer_masked, o.title_snapshot AS order_title
          FROM reviews r
          JOIN users u ON u.id = r.reviewer_id
          JOIN orders o ON o.id = r.order_id
          WHERE r.target_id = ? AND r.hidden = 0
          ORDER BY r.created_at DESC
        `).all(targetId);

        return ok(res, {
          user: serializeUser(target),
          reviews: rows.map((r) => ({
            id: r.id,
            orderId: r.order_id,
            orderTitle: r.order_title,
            reviewerId: r.reviewer_id,
            reviewerName: r.reviewer_name,
            reviewerMasked: r.reviewer_masked,
            rating: r.rating,
            tags: JSON.parse(r.tags_json || '[]'),
            body: r.body,
            createdAt: r.created_at
          }))
        }, requestId);
      }

      // ===== Wants (FR09, FR10) =====
      if (method === 'GET' && pathname === '/api/wants') {
        const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
        const category = (urlObj.searchParams.get('category') || '').trim();
        const statusFilter = (urlObj.searchParams.get('status') || '').trim();

        const where = [];
        const params = [];
        if (q) {
          where.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ?)');
          params.push(`%${q}%`, `%${q}%`);
        }
        if (category) {
          where.push('category = ?');
          params.push(category);
        }
        if (statusFilter && ['active', 'closed'].includes(statusFilter)) {
          where.push('status = ?');
          params.push(statusFilter);
        }
        const sql = `SELECT * FROM wants ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, created_at DESC`;
        const rows = db.prepare(sql).all(...params);
        return ok(res, { wants: rows.map(serializeWant) }, requestId);
      }

      if (method === 'POST' && pathname === '/api/wants') {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        const category = String(body.category || '').trim();
        const budgetNum = Number(body.budget);
        const campusLocation = String(body.campusLocation || CAMPUS_LOCATIONS[0].name).trim();
        const description = String(body.description || '').trim();

        if (title.length < 2 || title.length > 50) return fail(res, 400, 'INVALID_TITLE', '求购标题长度须在 2-50 字之间', requestId);
        if (!CATEGORIES.includes(category)) return fail(res, 400, 'INVALID_CATEGORY', '请选择有效分类', requestId);
        if (!Number.isFinite(budgetNum) || budgetNum < 0 || budgetNum > 99999) return fail(res, 400, 'INVALID_BUDGET', '最高预算须为非负有效金额', requestId);
        if (description.length < 10 || description.length > 1000) return fail(res, 400, 'INVALID_DESC', '需求说明须在 10-1000 字之间', requestId);

        const id = genId('w');
        const budgetCents = Math.round(budgetNum * 100);
        db.prepare(`
          INSERT INTO wants (id, owner_id, title, category, budget_cents, campus_location, description, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)
        `).run(id, currentUser.id, title, category, budgetCents, campusLocation, description, nowIso());

        const row = db.prepare('SELECT * FROM wants WHERE id = ?').get(id);
        writeAudit(currentUser, 'want.create', 'want', id, null, { title, budgetCents }, requestId);
        return ok(res, { want: serializeWant(row) }, requestId, 201);
      }

      const wantCloseMatch = pathname.match(/^\/api\/wants\/([^/]+)\/close$/);
      if (method === 'PATCH' && wantCloseMatch) {
        if (!requireAuth(currentUser, res, requestId)) return;
        const id = decodeURIComponent(wantCloseMatch[1]);
        const row = db.prepare('SELECT * FROM wants WHERE id = ?').get(id);
        if (!row) return fail(res, 404, 'WANT_NOT_FOUND', '求购信息不存在', requestId);
        if (row.owner_id !== currentUser.id) return fail(res, 403, 'NOT_WANT_OWNER', '仅求购发布者可关闭该求购', requestId);
        if (row.status === 'closed') return ok(res, { want: serializeWant(row) }, requestId);

        db.prepare("UPDATE wants SET status = 'closed' WHERE id = ?").run(id);
        const updated = db.prepare('SELECT * FROM wants WHERE id = ?').get(id);
        writeAudit(currentUser, 'want.close', 'want', id, { status: 'active' }, { status: 'closed' }, requestId);
        return ok(res, { want: serializeWant(updated) }, requestId);
      }

      // ===== Conversations & Messages (FR04) =====
      if (method === 'GET' && pathname === '/api/conversations') {
        if (!requireAuth(currentUser, res, requestId)) return;
        const rows = db.prepare(`
          SELECT * FROM conversations
          WHERE user_a = ? OR user_b = ?
          ORDER BY updated_at DESC
        `).all(currentUser.id, currentUser.id);

        const conversations = rows.map((c) => {
          const otherId = c.user_a === currentUser.id ? c.user_b : c.user_a;
          const other = db.prepare('SELECT * FROM users WHERE id = ?').get(otherId);
          const ctx = c.context_type === 'product'
            ? db.prepare('SELECT id, title, price_cents AS amount_cents, status, visual_key, images_json, campus_location FROM products WHERE id = ?').get(c.context_id)
            : db.prepare('SELECT id, title, budget_cents AS amount_cents, status, campus_location FROM wants WHERE id = ?').get(c.context_id);
          const lastMsg = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1').get(c.id);
          const unreadCount = db.prepare(`
            SELECT COUNT(*) AS cnt FROM messages
            WHERE conversation_id = ? AND sender_id <> ? AND read_by_recipient = 0
          `).get(c.id, currentUser.id).cnt;

          return {
            id: c.id,
            contextType: c.context_type,
            contextId: c.context_id,
            context: ctx ? {
              id: ctx.id,
              title: ctx.title,
              amountCents: ctx.amount_cents,
              status: ctx.status,
              visualKey: ctx.visual_key || 'want',
              images: ctx.images_json ? JSON.parse(ctx.images_json) : [],
              campusLocation: ctx.campus_location
            } : null,
            otherUser: serializeUser(other),
            lastMessage: lastMsg ? {
              id: lastMsg.id,
              senderId: lastMsg.sender_id,
              body: lastMsg.body,
              createdAt: lastMsg.created_at
            } : null,
            unreadCount,
            updatedAt: c.updated_at
          };
        });

        return ok(res, { conversations }, requestId);
      }

      if (method === 'POST' && pathname === '/api/conversations') {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const body = await readJsonBody(req);
        const contextType = String(body.contextType || '').trim();
        const contextId = String(body.contextId || '').trim();
        let peerId = String(body.peerId || '').trim();

        if (!['product', 'want'].includes(contextType) || !contextId) {
          return fail(res, 400, 'INVALID_CONTEXT', '无效的沟通主题上下文', requestId);
        }

        if (contextType === 'product') {
          const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(contextId);
          if (!prod) return fail(res, 404, 'PRODUCT_NOT_FOUND', '商品不存在', requestId);
          if (prod.seller_id !== currentUser.id) {
            peerId = prod.seller_id;
          } else if (!peerId) {
            const latestOrder = db.prepare('SELECT buyer_id FROM orders WHERE product_id = ? AND seller_id = ? ORDER BY created_at DESC LIMIT 1').get(contextId, currentUser.id);
            if (latestOrder) peerId = latestOrder.buyer_id;
          }
        } else {
          const want = db.prepare('SELECT * FROM wants WHERE id = ?').get(contextId);
          if (!want) return fail(res, 404, 'WANT_NOT_FOUND', '求购信息不存在', requestId);
          if (want.status !== 'active') {
            return fail(res, 409, 'WANT_CLOSED', '该求购已关闭，不再接受新的匹配联系', requestId);
          }
          if (want.owner_id !== currentUser.id) {
            peerId = want.owner_id;
          }
        }

        if (!peerId || peerId === currentUser.id) {
          return fail(res, 400, 'INVALID_PEER', '不能与自己建立新会话，请等待其他同学联系或查看已有会话', requestId);
        }

        const [userA, userB] = [currentUser.id, peerId].sort();
        let conv = db.prepare(`
          SELECT * FROM conversations WHERE user_a = ? AND user_b = ? AND context_type = ? AND context_id = ?
        `).get(userA, userB, contextType, contextId);

        if (!conv) {
          const cid = genId('conv');
          const ts = nowIso();
          db.prepare(`
            INSERT INTO conversations (id, user_a, user_b, context_type, context_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(cid, userA, userB, contextType, contextId, ts, ts);
          conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(cid);
        }

        return ok(res, { conversationId: conv.id, conversation: conv }, requestId, 201);
      }

      const convMsgMatch = pathname.match(/^\/api\/conversations\/([^/]+)\/messages$/);
      if (method === 'GET' && convMsgMatch) {
        if (!requireAuth(currentUser, res, requestId)) return;
        const convId = decodeURIComponent(convMsgMatch[1]);
        const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId);
        if (!conv) return fail(res, 404, 'CONVERSATION_NOT_FOUND', '会话不存在', requestId);
        if (conv.user_a !== currentUser.id && conv.user_b !== currentUser.id) {
          return fail(res, 403, 'NOT_CONVERSATION_PARTICIPANT', '仅会话参与双方可读取消息记录', requestId);
        }

        // Mark incoming messages as read
        db.prepare('UPDATE messages SET read_by_recipient = 1 WHERE conversation_id = ? AND sender_id <> ? AND read_by_recipient = 0')
          .run(convId, currentUser.id);

        const rows = db.prepare(`
          SELECT m.*, u.nickname AS sender_name
          FROM messages m
          JOIN users u ON u.id = m.sender_id
          WHERE m.conversation_id = ?
          ORDER BY m.id ASC
        `).all(convId);

        const messages = rows.map((m) => {
          let attachedProduct = null;
          if (m.attached_product_id) {
            const p = db.prepare('SELECT id, title, price_cents, condition, status, visual_key, images_json FROM products WHERE id = ?').get(m.attached_product_id);
            if (p) {
              attachedProduct = {
                id: p.id,
                title: p.title,
                priceCents: p.price_cents,
                condition: p.condition,
                status: p.status,
                visualKey: p.visual_key,
                images: JSON.parse(p.images_json || '[]')
              };
            }
          }
          return {
            id: m.id,
            conversationId: m.conversation_id,
            senderId: m.sender_id,
            senderName: m.sender_name,
            body: m.body,
            attachedProduct,
            readByRecipient: Boolean(m.read_by_recipient),
            createdAt: m.created_at
          };
        });

        return ok(res, { messages }, requestId);
      }

      if (method === 'POST' && convMsgMatch) {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const convId = decodeURIComponent(convMsgMatch[1]);
        const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId);
        if (!conv) return fail(res, 404, 'CONVERSATION_NOT_FOUND', '会话不存在', requestId);
        if (conv.user_a !== currentUser.id && conv.user_b !== currentUser.id) {
          return fail(res, 403, 'NOT_CONVERSATION_PARTICIPANT', '您无权在此会话发送消息', requestId);
        }

        if (conv.context_type === 'want') {
          const want = db.prepare('SELECT status FROM wants WHERE id = ?').get(conv.context_id);
          if (want && want.status === 'closed') {
            return fail(res, 409, 'WANT_CLOSED', '该求购已关闭，无法继续发起新消息', requestId);
          }
        }

        const body = await readJsonBody(req);
        const text = String(body.body || '').trim();
        const attachedProductId = body.attachedProductId ? String(body.attachedProductId).trim() : null;
        if (text.length < 1 || text.length > 500) {
          return fail(res, 400, 'INVALID_MESSAGE', '消息正文长度须在 1 至 500 字之间', requestId);
        }

        let validAttach = null;
        if (attachedProductId) {
          const ap = db.prepare('SELECT id FROM products WHERE id = ?').get(attachedProductId);
          if (ap) validAttach = ap.id;
        }

        const ts = nowIso();
        const info = db.prepare(`
          INSERT INTO messages (conversation_id, sender_id, body, attached_product_id, read_by_recipient, created_at)
          VALUES (?, ?, ?, ?, 0, ?)
        `).run(convId, currentUser.id, text, validAttach, ts);
        db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(ts, convId);

        writeAudit(currentUser, 'message.send', 'conversation', convId, null, { messageId: Number(info.lastInsertRowid) }, requestId);
        return ok(res, {
          message: {
            id: Number(info.lastInsertRowid),
            conversationId: convId,
            senderId: currentUser.id,
            senderName: currentUser.nickname,
            body: text,
            attachedProductId: validAttach,
            createdAt: ts
          }
        }, requestId, 201);
      }

      // ===== Reports (FR11) =====
      if (method === 'GET' && pathname === '/api/reports/mine') {
        if (!requireAuth(currentUser, res, requestId)) return;
        const rows = db.prepare('SELECT * FROM reports WHERE reporter_id = ? ORDER BY created_at DESC').all(currentUser.id);
        return ok(res, { reports: rows }, requestId);
      }

      if (method === 'POST' && pathname === '/api/reports') {
        if (!requireActiveAndVerified(currentUser, res, requestId)) return;
        const body = await readJsonBody(req);
        const objectType = String(body.objectType || 'product').trim();
        const objectId = String(body.objectId || '').trim();
        const reason = String(body.reason || '').trim();

        if (!['product', 'order', 'want', 'review'].includes(objectType) || !objectId) {
          return fail(res, 400, 'INVALID_REPORT_TARGET', '举报对象无效', requestId);
        }
        if (reason.length < 5 || reason.length > 500) {
          return fail(res, 400, 'INVALID_REPORT_REASON', '举报原因说明须在 5 至 500 字之间', requestId);
        }

        let objectTitle = objectId;
        if (objectType === 'product') {
          const p = db.prepare('SELECT title FROM products WHERE id = ?').get(objectId);
          if (!p) return fail(res, 404, 'OBJECT_NOT_FOUND', '被举报的商品不存在', requestId);
          objectTitle = p.title;
        } else if (objectType === 'order') {
          const o = db.prepare('SELECT title_snapshot FROM orders WHERE id = ?').get(objectId);
          if (!o) return fail(res, 404, 'OBJECT_NOT_FOUND', '被举报的订单不存在', requestId);
          objectTitle = `订单：${o.title_snapshot}`;
        } else if (objectType === 'want') {
          const w = db.prepare('SELECT title FROM wants WHERE id = ?').get(objectId);
          if (!w) return fail(res, 404, 'OBJECT_NOT_FOUND', '被举报的求购不存在', requestId);
          objectTitle = w.title;
        } else if (objectType === 'review') {
          const r = db.prepare('SELECT body FROM reviews WHERE id = ?').get(objectId);
          if (!r) return fail(res, 404, 'OBJECT_NOT_FOUND', '被举报的评价不存在', requestId);
          objectTitle = `评价：${r.body.slice(0, 30)}`;
        }

        const id = genId('rep');
        db.prepare(`
          INSERT INTO reports (id, reporter_id, object_type, object_id, object_title, reason, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
        `).run(id, currentUser.id, objectType, objectId, objectTitle, reason, nowIso());

        const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
        writeAudit(currentUser, 'report.create', objectType, objectId, null, { reportId: id }, requestId);
        return ok(res, { report: row }, requestId, 201);
      }

      // ===== Admin Governance & Audit Console (FR12) =====
      if (method === 'GET' && pathname === '/api/admin/overview') {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const kpis = {
          totalUsers: db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt,
          verifiedUsers: db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE verified = 1').get().cnt,
          restrictedUsers: db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE account_status = 'restricted'").get().cnt,
          activeProducts: db.prepare("SELECT COUNT(*) AS cnt FROM products WHERE status = 'active'").get().cnt,
          reservedProducts: db.prepare("SELECT COUNT(*) AS cnt FROM products WHERE status = 'reserved'").get().cnt,
          soldProducts: db.prepare("SELECT COUNT(*) AS cnt FROM products WHERE status = 'sold'").get().cnt,
          hiddenProducts: db.prepare("SELECT COUNT(*) AS cnt FROM products WHERE status = 'hidden'").get().cnt,
          pendingReports: db.prepare("SELECT COUNT(*) AS cnt FROM reports WHERE status = 'pending'").get().cnt,
          completedGmvCents: db.prepare("SELECT COALESCE(SUM(price_cents), 0) AS total FROM orders WHERE status = 'completed'").get().total,
          totalOrders: db.prepare('SELECT COUNT(*) AS cnt FROM orders').get().cnt,
          auditCount: db.prepare('SELECT COUNT(*) AS cnt FROM audit_logs').get().cnt
        };
        return ok(res, { kpis }, requestId);
      }

      if (method === 'GET' && pathname === '/api/admin/reports') {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const rows = db.prepare(`
          SELECT r.*, u.nickname AS reporter_name, h.nickname AS handler_name
          FROM reports r
          JOIN users u ON u.id = r.reporter_id
          LEFT JOIN users h ON h.id = r.handled_by
          ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC
        `).all();
        return ok(res, { reports: rows }, requestId);
      }

      const adminReportMatch = pathname.match(/^\/api\/admin\/reports\/([^/]+)$/);
      if (method === 'PATCH' && adminReportMatch) {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const reportId = decodeURIComponent(adminReportMatch[1]);
        const body = await readJsonBody(req);
        const actionTaken = String(body.actionTaken || '').trim();
        const resolution = String(body.resolution || '').trim();

        if (!['dismiss', 'hide_product', 'restrict_user', 'hide_review'].includes(actionTaken)) {
          return fail(res, 400, 'INVALID_ADMIN_ACTION', '请选择合法的处置动作', requestId);
        }
        if (resolution.length < 2 || resolution.length > 500) {
          return fail(res, 400, 'RESOLUTION_REQUIRED', '管理员处置必须填写至少 2 字的处理说明以供审计', requestId);
        }

        db.exec('BEGIN IMMEDIATE');
        try {
          const rep = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
          if (!rep) {
            db.exec('ROLLBACK');
            return fail(res, 404, 'REPORT_NOT_FOUND', '举报记录不存在', requestId);
          }

          const before = { reportStatus: rep.status, actionTaken: rep.action_taken };
          const ts = nowIso();
          const nextStatus = actionTaken === 'dismiss' ? 'dismissed' : 'resolved';
          let effect = {};

          if (actionTaken === 'hide_product' && rep.object_type === 'product') {
            const p = db.prepare('SELECT * FROM products WHERE id = ?').get(rep.object_id);
            if (p && p.status !== 'sold') {
              db.prepare("UPDATE products SET status = 'hidden', updated_at = ? WHERE id = ?").run(ts, p.id);
              effect = { hiddenProductId: p.id, prevStatus: p.status };
            }
          } else if (actionTaken === 'restrict_user') {
            let targetUid = null;
            if (rep.object_type === 'product') {
              targetUid = db.prepare('SELECT seller_id FROM products WHERE id = ?').get(rep.object_id)?.seller_id;
            } else if (rep.object_type === 'want') {
              targetUid = db.prepare('SELECT owner_id FROM wants WHERE id = ?').get(rep.object_id)?.owner_id;
            } else if (rep.object_type === 'review') {
              targetUid = db.prepare('SELECT reviewer_id FROM reviews WHERE id = ?').get(rep.object_id)?.reviewer_id;
            } else if (rep.object_type === 'order') {
              const o = db.prepare('SELECT buyer_id, seller_id FROM orders WHERE id = ?').get(rep.object_id);
              targetUid = o ? (o.seller_id === rep.reporter_id ? o.buyer_id : o.seller_id) : null;
            }
            if (targetUid && targetUid !== currentUser.id) {
              db.prepare("UPDATE users SET account_status = 'restricted' WHERE id = ? AND role <> 'admin'").run(targetUid);
              effect = { restrictedUserId: targetUid };
            }
          } else if (actionTaken === 'hide_review' && rep.object_type === 'review') {
            db.prepare('UPDATE reviews SET hidden = 1 WHERE id = ?').run(rep.object_id);
            effect = { hiddenReviewId: rep.object_id };
          }

          db.prepare(`
            UPDATE reports SET status = ?, action_taken = ?, resolution = ?, handled_by = ?, resolved_at = ? WHERE id = ?
          `).run(nextStatus, actionTaken, resolution, currentUser.id, ts, reportId);

          const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
          writeAudit(currentUser, `admin.report.${actionTaken}`, 'report', reportId, before, { status: nextStatus, resolution, effect }, requestId);
          db.exec('COMMIT');
          return ok(res, { report: updated, effect }, requestId);
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch { /* ignore */ }
          throw err;
        }
      }

      if (method === 'GET' && pathname === '/api/admin/users') {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
        return ok(res, { users: rows.map((u) => serializeUser(u)) }, requestId);
      }

      const adminUserStatusMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
      if (method === 'PATCH' && adminUserStatusMatch) {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const uid = decodeURIComponent(adminUserStatusMatch[1]);
        const body = await readJsonBody(req);
        const nextStatus = String(body.accountStatus || '').trim();
        const reason = String(body.reason || '管理员状态调整').trim();
        if (!['active', 'restricted'].includes(nextStatus)) {
          return fail(res, 400, 'INVALID_STATUS', '无效的账号状态', requestId);
        }
        const target = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
        if (!target) return fail(res, 404, 'USER_NOT_FOUND', '用户不存在', requestId);
        if (target.role === 'admin') return fail(res, 400, 'CANNOT_RESTRICT_ADMIN', '不可限制管理员账号', requestId);

        db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run(nextStatus, uid);
        const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
        writeAudit(currentUser, 'admin.user.status', 'user', uid, { accountStatus: target.account_status }, { accountStatus: nextStatus, reason }, requestId);
        return ok(res, { user: serializeUser(updated) }, requestId);
      }

      if (method === 'GET' && pathname === '/api/admin/products') {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const rows = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all();
        return ok(res, { products: rows.map((p) => serializeProduct(p, currentUser.id)) }, requestId);
      }

      const adminProdModMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)\/moderate$/);
      if (method === 'PATCH' && adminProdModMatch) {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const pid = decodeURIComponent(adminProdModMatch[1]);
        const body = await readJsonBody(req);
        const nextStatus = String(body.status || '').trim();
        const reason = String(body.reason || '管理员合规巡检处置').trim();
        if (!['active', 'hidden'].includes(nextStatus)) return fail(res, 400, 'INVALID_STATUS', '仅支持下架或恢复在售', requestId);
        const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
        if (!prod) return fail(res, 404, 'PRODUCT_NOT_FOUND', '商品不存在', requestId);
        if (prod.status === 'sold' || prod.status === 'reserved') {
          return fail(res, 409, 'CANNOT_ALTER_ORDERED', '已有活跃订单或已售出的商品不可强制修改状态，保留交易历史', requestId);
        }
        db.prepare('UPDATE products SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, nowIso(), pid);
        const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
        writeAudit(currentUser, 'admin.product.moderate', 'product', pid, { status: prod.status }, { status: nextStatus, reason }, requestId);
        return ok(res, { product: serializeProduct(updated, currentUser.id) }, requestId);
      }

      if (method === 'GET' && pathname === '/api/admin/audit-logs') {
        if (!requireAdmin(currentUser, res, requestId)) return;
        const limit = Math.min(parseInt(urlObj.searchParams.get('limit') || '100', 10) || 100, 200);
        const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?').all(limit);
        return ok(res, { logs: rows }, requestId);
      }

      // ===== Export & Reset (Demo utilities) =====
      if (method === 'GET' && pathname === '/api/export') {
        const snapshot = {
          exportedAt: nowIso(),
          users: db.prepare('SELECT id, username, nickname, student_masked, department, verified, role, account_status, created_at FROM users').all(),
          products: db.prepare('SELECT * FROM products').all(),
          wants: db.prepare('SELECT * FROM wants').all(),
          orders: db.prepare('SELECT * FROM orders').all(),
          reviews: db.prepare('SELECT * FROM reviews').all(),
          reports: db.prepare('SELECT * FROM reports').all(),
          auditLogs: db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all()
        };
        return ok(res, snapshot, requestId);
      }

      if (method === 'POST' && pathname === '/api/reset') {
        seedDatabase(db, true);
        const cookie = createSessionCookie('u1');
        const defaultUser = db.prepare("SELECT * FROM users WHERE id = 'u1'").get();
        return ok(res, { reset: true, user: serializeUser(defaultUser, true) }, requestId, 200, { 'Set-Cookie': cookie });
      }

      return fail(res, 404, 'NOT_FOUND', `未找到接口: ${method} ${pathname}`, requestId);
    } catch (err) {
      if (err && err.statusCode) {
        return fail(res, err.statusCode, err.code || 'REQUEST_ERROR', err.message, requestId);
      }
      console.error('[server error]', requestId, err);
      return fail(res, 500, 'INTERNAL_ERROR', '服务器内部处理失败', requestId);
    }
  }

  const server = http.createServer(handleRequest);
  return {
    server,
    db,
    start(port = Number(process.env.PORT) || 3000) {
      return new Promise((resolve, reject) => {
        const tryListen = (p, retries) => {
          const onErr = (err) => {
            if ((err.code === 'EACCES' || err.code === 'EADDRINUSE') && retries > 0 && p !== 0) {
              tryListen(p + 1, retries - 1);
            } else {
              reject(err);
            }
          };
          server.once('error', onErr);
          server.listen(p, '127.0.0.1', () => {
            server.removeListener('error', onErr);
            const addr = server.address();
            resolve({ port: addr.port, url: `http://127.0.0.1:${addr.port}` });
          });
        };
        tryListen(port, 10);
      });
    },
    close() {
      return new Promise((resolve) => {
        server.close(() => {
          try { db.close(); } catch { /* ignore */ }
          resolve();
        });
      });
    }
  };
}

// Run directly when executed via `node server.mjs`
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === __filename.toLowerCase()) {
  const port = Number(process.env.PORT) || 3000;
  const app = createAppServer();
  app.start(port).then(({ url }) => {
    console.log(`\n  校园集市 CampusMarket Full-Stack Server 已启动`);
    console.log(`  访问地址: ${url}`);
    console.log(`  演示账号: xiaolin / xiaochen / azhe / guest (密码 demo1234), admin (密码 admin1234)\n`);
  });
}
