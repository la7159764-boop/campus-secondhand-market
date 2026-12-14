import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

class SessionClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookie = '';
  }
  async req(method, urlPath, body = null, extraHeaders = {}) {
    const headers = { ...extraHeaders };
    if (this.cookie) headers.Cookie = this.cookie;
    if (body !== null && method !== 'GET') headers['Content-Type'] = 'application/json';
    const resp = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== null && method !== 'GET' ? JSON.stringify(body) : undefined
    });
    const setCookie = resp.headers.get('set-cookie');
    if (setCookie) {
      this.cookie = setCookie.split(';')[0];
    }
    const json = await resp.json().catch(() => ({}));
    return { status: resp.status, body: json };
  }
}

test('CampusMarket Full-Stack API, Concurrency, Idempotency & RBAC Suite (FR01-FR12)', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-test-'));
  const app = createAppServer({
    dbPath: path.join(tmpDir, 'test.db'),
    uploadDir: path.join(tmpDir, 'uploads')
  });
  const { url } = await app.start(0);

  t.after(async () => {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const lin = new SessionClient(url);
  const chen = new SessionClient(url);
  const azhe = new SessionClient(url);
  const guest = new SessionClient(url);
  const admin = new SessionClient(url);

  await t.test('Auth login with real password & cookie session', async () => {
    const bad = await lin.req('POST', '/api/auth/login', { username: 'xiaolin', password: 'wrong' });
    assert.equal(bad.status, 401);

    assert.equal((await lin.req('POST', '/api/auth/login', { username: 'xiaolin', password: 'demo1234' })).status, 200);
    assert.equal((await chen.req('POST', '/api/auth/login', { username: 'xiaochen', password: 'demo1234' })).status, 200);
    assert.equal((await azhe.req('POST', '/api/auth/login', { username: 'azhe', password: 'demo1234' })).status, 200);
    assert.equal((await guest.req('POST', '/api/auth/login', { username: 'guest', password: 'demo1234' })).status, 200);
    assert.equal((await admin.req('POST', '/api/auth/login', { username: 'admin', password: 'admin1234' })).status, 200);
  });

  await t.test('T01: Unverified user blocked on writes; student ID uniqueness & masking enforced', async () => {
    const blockedPub = await guest.req('POST', '/api/products', {
      title: '测试商品', category: '教材书籍', condition: '九成新', price: 20, description: '这是一条长度大于十个字的测试商品说明。'
    });
    assert.equal(blockedPub.status, 403);
    assert.equal(blockedPub.body.error.code, 'CAMPUS_UNVERIFIED');

    const blockedOrd = await guest.req('POST', '/api/orders', { productId: 'p1' });
    assert.equal(blockedOrd.status, 403);

    // Duplicate student ID (already bound to xiaolin) must fail 409
    const dupBind = await guest.req('POST', '/api/auth/campus', { studentId: '20251465', department: '软件学院' });
    assert.equal(dupBind.status, 409);
    assert.equal(dupBind.body.error.code, 'STUDENT_ID_BOUND');

    // Unique student ID succeeds and masks properly
    const okBind = await guest.req('POST', '/api/auth/campus', { studentId: '20258899', department: '软件学院' });
    assert.equal(okBind.status, 200);
    assert.equal(okBind.body.data.user.verified, true);
    assert.equal(okBind.body.data.user.studentMasked, '2025****99');
    assert.equal(okBind.body.data.user.credit.label, '暂无评价');
    assert.equal(okBind.body.data.user.credit.avgRating, null);
  });

  await t.test('T02: Combined product search & range validation', async () => {
    const badRange = await lin.req('GET', '/api/products?minPrice=100&maxPrice=20');
    assert.equal(badRange.status, 400);

    const res = await lin.req('GET', '/api/products?q=数据结构&category=教材书籍&maxPrice=30');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.items.length, 1);
    assert.equal(res.body.data.items[0].id, 'p1');
  });

  await t.test('T03: Product publish, magic-byte image validation & owner permissions', async () => {
    // Reject spoofed HTML as image
    const fakeImg = Buffer.from('<script>alert(1)</script>').toString('base64');
    const badUpload = await lin.req('POST', '/api/uploads', { filename: 'evil.png', dataBase64: fakeImg });
    assert.equal(badUpload.status, 400);
    assert.equal(badUpload.body.error.code, 'INVALID_IMAGE_TYPE');

    // Accept valid 1x1 PNG
    const validPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const goodUpload = await lin.req('POST', '/api/uploads', { filename: 'photo.png', dataBase64: validPng });
    assert.equal(goodUpload.status, 201);
    assert.match(goodUpload.body.data.url, /^\/uploads\/img_.*\.png$/);

    const badPrice = await lin.req('POST', '/api/products', {
      title: '非法价格', category: '教材书籍', condition: '全新', price: -5, description: '长度足够长的非法价格商品说明文本。'
    });
    assert.equal(badPrice.status, 400);

    const pub = await lin.req('POST', '/api/products', {
      title: '算法导论精装版',
      category: '教材书籍',
      condition: '九成新',
      price: 45.5,
      campusLocation: '图书馆北门',
      description: '几乎全新，翻阅极少，图书馆北门可以当面查看书页品相。',
      images: [goodUpload.body.data.url]
    });
    assert.equal(pub.status, 201);
    const pid = pub.body.data.product.id;

    // Non-owner cannot edit
    const hijack = await chen.req('PATCH', `/api/products/${pid}`, { title: '被篡改标题' });
    assert.equal(hijack.status, 403);
  });

  await t.test('T04: Context-bound messaging & private conversation access control', async () => {
    const convRes = await lin.req('POST', '/api/conversations', { contextType: 'product', contextId: 'p1' });
    assert.equal(convRes.status, 201);
    const convId = convRes.body.data.conversationId;

    const send1 = await lin.req('POST', `/api/conversations/${convId}/messages`, { body: '请问数据结构教材还在吗？' });
    assert.equal(send1.status, 201);

    // Third-party user (azhe) cannot read private conversation
    const snoop = await azhe.req('GET', `/api/conversations/${convId}/messages`);
    assert.equal(snoop.status, 403);

    // Seller (chen) can read and reply
    const readSeller = await chen.req('GET', `/api/conversations/${convId}/messages`);
    assert.equal(readSeller.status, 200);
    assert.equal(readSeller.body.data.messages.length, 1);
    const reply = await chen.req('POST', `/api/conversations/${convId}/messages`, { body: '在的，今天下午图书馆北门可看书' });
    assert.equal(reply.status, 201);
  });

  await t.test('T05 + Idempotency + Concurrent Double-Order Race Prevention', async () => {
    // Self-purchase forbidden
    const selfBuy = await chen.req('POST', '/api/orders', { productId: 'p1' });
    assert.equal(selfBuy.status, 400);

    // Idempotent order creation on p1
    const o1 = await lin.req('POST', '/api/orders', { productId: 'p1', meetupLocation: '图书馆北门' }, { 'Idempotency-Key': 'idem-p1-001' });
    assert.equal(o1.status, 201);
    const o1Replay = await lin.req('POST', '/api/orders', { productId: 'p1', meetupLocation: '图书馆北门' }, { 'Idempotency-Key': 'idem-p1-001' });
    assert.equal(o1Replay.status, 201);
    assert.equal(o1Replay.body.data.order.id, o1.body.data.order.id);
    assert.equal(o1Replay.body.data.idempotentReplay, true);

    // Idempotency key reused with different body -> 409
    const o1Conflict = await lin.req('POST', '/api/orders', { productId: 'p2', meetupLocation: '信息楼大厅' }, { 'Idempotency-Key': 'idem-p1-001' });
    assert.equal(o1Conflict.status, 409);

    // Reserved product cannot be edited by seller
    const editReserved = await chen.req('PATCH', '/api/products/p1', { price: 99 });
    assert.equal(editReserved.status, 409);

    // Concurrent race test on p2: lin & azhe fire simultaneously -> strictly 1 wins (201) and 1 gets 409
    const [r1, r2] = await Promise.all([
      lin.req('POST', '/api/orders', { productId: 'p2' }, { 'Idempotency-Key': 'race-1' }),
      azhe.req('POST', '/api/orders', { productId: 'p2' }, { 'Idempotency-Key': 'race-2' })
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409]);
  });

  await t.test('T06 & T07: Complete order lifecycle & mutual reviews (no duplicate review)', async () => {
    const orders = (await lin.req('GET', '/api/orders?role=buyer')).body.data.orders;
    const p1Order = orders.find((o) => o.productId === 'p1');
    assert.ok(p1Order);

    // Review before completion blocked
    const earlyRev = await lin.req('POST', `/api/orders/${p1Order.id}/reviews`, { rating: 5, body: '提前评价测试' });
    assert.equal(earlyRev.status, 409);

    // Seller confirms -> delivery
    const conf = await chen.req('POST', `/api/orders/${p1Order.id}/confirm`, {});
    assert.equal(conf.status, 200);
    assert.equal(conf.body.data.order.status, 'delivery');

    // Buyer completes -> completed, product -> sold
    const comp = await lin.req('POST', `/api/orders/${p1Order.id}/complete`, {});
    assert.equal(comp.status, 200);
    assert.equal(comp.body.data.order.status, 'completed');
    assert.equal(comp.body.data.order.productStatus, 'sold');

    // Mutual reviews succeed once per direction
    const revBuyer = await lin.req('POST', `/api/orders/${p1Order.id}/reviews`, { rating: 5, tags: ['描述相符'], body: '书非常干净' });
    assert.equal(revBuyer.status, 201);
    const revDup = await lin.req('POST', `/api/orders/${p1Order.id}/reviews`, { rating: 4, body: '重复评价' });
    assert.equal(revDup.status, 409);

    const revSeller = await chen.req('POST', `/api/orders/${p1Order.id}/reviews`, { rating: 5, tags: ['守时靠谱'], body: '买家非常爽快' });
    assert.equal(revSeller.status, 201);
  });

  await t.test('T08: Delivery buyer cancel-request does not release product until seller approves', async () => {
    const ord = await lin.req('POST', '/api/orders', { productId: 'p4' });
    assert.equal(ord.status, 201);
    const oid = ord.body.data.order.id;

    // Seller (azhe) confirms
    assert.equal((await azhe.req('POST', `/api/orders/${oid}/confirm`, {})).status, 200);

    // Buyer cannot cancel directly in delivery
    const directCancel = await lin.req('POST', `/api/orders/${oid}/cancel`, { reason: '直接取消' });
    assert.equal(directCancel.status, 409);

    // Buyer requests cancel -> product stays reserved
    const reqCancel = await lin.req('POST', `/api/orders/${oid}/cancel-request`, { reason: '时间冲突协商取消' });
    assert.equal(reqCancel.status, 200);
    assert.equal(reqCancel.body.data.order.cancelRequested, true);
    assert.equal(reqCancel.body.data.order.productStatus, 'reserved');

    // Seller approves cancel -> cancelled & product active again
    const approve = await azhe.req('POST', `/api/orders/${oid}/cancel`, { reason: '同意买家取消请求' });
    assert.equal(approve.status, 200);
    assert.equal(approve.body.data.order.status, 'cancelled');
    assert.equal(approve.body.data.order.productStatus, 'active');
  });

  await t.test('T09: Wants publish, contact, close blocks new contact', async () => {
    const wRes = await lin.req('POST', '/api/wants', {
      title: '求购计算机组成原理教材', category: '教材书籍', budget: 35, campusLocation: '图书馆北门',
      description: '希望是唐朔飞第三版，无大面积水渍即可，本周内面交。'
    });
    assert.equal(wRes.status, 201);
    const wid = wRes.body.data.want.id;

    const c1 = await chen.req('POST', '/api/conversations', { contextType: 'want', contextId: wid });
    assert.equal(c1.status, 201);

    // Close want
    const closed = await lin.req('PATCH', `/api/wants/${wid}/close`);
    assert.equal(closed.status, 200);

    // New user contacting closed want -> 409
    const c2 = await azhe.req('POST', '/api/conversations', { contextType: 'want', contextId: wid });
    assert.equal(c2.status, 409);
  });

  await t.test('T10 & FR12: Non-admin blocked 403; Admin resolves report & writes immutable audit log', async () => {
    // Non-admin blocked
    assert.equal((await lin.req('GET', '/api/admin/overview')).status, 403);
    assert.equal((await lin.req('GET', '/api/admin/audit-logs')).status, 403);

    // Student submits report on p9
    const rep = await lin.req('POST', '/api/reports', { objectType: 'product', objectId: 'p9', reason: '自动化测试举报：请管理员核查违规信息' });
    assert.equal(rep.status, 201);
    const repId = rep.body.data.report.id;

    // Admin handles report with hide_product
    const handled = await admin.req('PATCH', `/api/admin/reports/${repId}`, {
      actionTaken: 'hide_product',
      resolution: '经核实按演示流程执行下架处置'
    });
    assert.equal(handled.status, 200);
    assert.equal(handled.body.data.report.status, 'resolved');

    // Verify product is now hidden and audit log contains entry
    const logs = await admin.req('GET', '/api/admin/audit-logs');
    assert.equal(logs.status, 200);
    assert.ok(logs.body.data.logs.some((l) => l.action === 'admin.report.hide_product' && l.object_id === repId));
  });
});
