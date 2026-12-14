'use strict';

/* =========================================================================
   校园集市 CampusMarket v3.0
   Strict Portal Separation:
     - portal="client"  -> Pure Student App (5 strict device layouts:
                           ios, android, ipad, imac, windows). ZERO admin,
                           demo-switcher, debug, or glass-style UI exposed.
     - portal="admin"   -> Standalone Admin Governance Portal (admin.html).
     - portal="launcher"-> Multi-Entry Portal Hub (index.html).
   All interactive glass surfaces locked exclusively to Clear Liquid Glass.
   ========================================================================= */

const STORAGE_KEY = 'campus-market-clear-v3';
const PORTAL = document.body.dataset.portal || 'client';
const PLATFORM = document.body.dataset.platform || 'imac';

const CATEGORIES = ['教材书籍', '数码电子', '生活用品', '体育器材', '服饰出行', '学习文具'];
const CONDITIONS = ['全新', '九成新', '八成新', '七成新及以下'];
const REVIEW_TAGS = ['描述相符', '守时靠谱', '沟通顺畅', '成色极佳', '爽快成交', '热情友好'];
const CAMPUS_LOCATIONS = [
  { id: 'lib-north', name: '图书馆北门', zone: '核心教学区', tip: '监控全覆盖 · 人流充足 · 推荐首选面交点', x: 46, y: 34 },
  { id: 'canteen-1', name: '一食堂广场', zone: '生活服务区', tip: '午晚高峰便捷交接 · 遮雨连廊可用', x: 25, y: 60 },
  { id: 'dorm-north', name: '北苑宿舍区', zone: '北苑生活区', tip: '宿管大厅外侧 · 适合大件宿舍用品自提', x: 75, y: 26 },
  { id: 'main-building', name: '教学主楼A座', zone: '核心教学区', tip: '课间顺路取教材 · 一楼大厅座椅区', x: 53, y: 66 },
  { id: 'gym-east', name: '东区体育馆', zone: '运动休闲区', tip: '体育器材可现场试手验货', x: 80, y: 62 },
  { id: 'info-hall', name: '信息楼大厅', zone: '工科学部区', tip: '数码电子产品便于插电开机验机', x: 24, y: 28 }
];

const VISUAL_PRESETS = [
  { key: 'book-ds', label: '教材书籍' },
  { key: 'keyboard', label: '数码键盘' },
  { key: 'headphone', label: '降噪耳机' },
  { key: 'tablet', label: '电子阅读器' },
  { key: 'lamp', label: '护眼台灯' },
  { key: 'badminton', label: '体育器材' },
  { key: 'bike', label: '校园单车' },
  { key: 'desk', label: '宿舍生活' },
  { key: 'book-math', label: '学习资料' },
  { key: 'box', label: '通用闲置' }
];

const STATUS_LABELS = {
  active: '在售',
  reserved: '已预订',
  sold: '已售出',
  hidden: '已下架',
  pending: '待卖家确认',
  delivery: '待线下交付',
  completed: '已完成',
  cancelled: '已取消',
  closed: '已关闭'
};

const REPORT_STATUS_LABELS = {
  pending: '待审核',
  dismissed: '已驳回',
  resolved: '已处置'
};

const QUICK_REPLIES = [
  '同学你好，请问这件闲置还在吗？',
  '成色和描述一致吗？可以现场看下吗？',
  '今天下午图书馆北门面交方便吗？',
  '诚心想要，价格能稍微小刀一点吗？'
];

const ICONS = {
  market: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  publish: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>',
  wants: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  messages: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  orders: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  profile: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
};

/* =========================================================================
   Utilities
   ========================================================================= */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function fmtMoney(cents) {
  return (Number(cents || 0) / 100).toFixed(2);
}

function fmtTime(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return String(iso);
  }
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

let toastTimer = null;
function showToast(msg) {
  const el = $('#ubToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (window.LiquidGlass) window.LiquidGlass.decorate(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

/* =========================================================================
   Minimalist Studio Product SVG Art
   ========================================================================= */
function renderProductVisual(visualKey) {
  const bg = `<rect width="400" height="275" fill="#F6F7F9"/>
    <circle cx="330" cy="48" r="70" fill="#ECEEF3" opacity="0.72"/>
    <ellipse cx="200" cy="222" rx="110" ry="14" fill="#E4E7EE"/>`;
  const artMap = {
    'book-ds': `<g transform="translate(115,58)"><rect x="26" y="18" width="136" height="134" rx="8" fill="#1F1F1F"/><rect x="14" y="10" width="136" height="134" rx="8" fill="#FFFFFF" stroke="#000" stroke-width="3"/><rect x="14" y="10" width="24" height="134" rx="4" fill="#000"/><line x1="52" y1="42" x2="128" y2="42" stroke="#000" stroke-width="5" stroke-linecap="round"/><line x1="52" y1="60" x2="112" y2="60" stroke="#757575" stroke-width="3.5" stroke-linecap="round"/><circle cx="72" cy="100" r="10" fill="none" stroke="#007AFF" stroke-width="3"/><circle cx="114" cy="100" r="10" fill="none" stroke="#000" stroke-width="3"/><line x1="82" y1="100" x2="104" y2="100" stroke="#000" stroke-width="2.5"/><circle cx="93" cy="124" r="7" fill="#000"/></g>`,
    'book-math': `<g transform="translate(112,56)"><rect x="32" y="24" width="132" height="122" rx="8" fill="#E2E2E2" stroke="#000" stroke-width="2.5"/><rect x="18" y="12" width="132" height="122" rx="8" fill="#FFFFFF" stroke="#000" stroke-width="3"/><rect x="18" y="12" width="132" height="32" rx="6" fill="#000"/><text x="84" y="34" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="700" font-family="sans-serif">CALCULUS</text><path d="M46 98 Q62 56 80 84 T118 72" fill="none" stroke="#007AFF" stroke-width="3.5" stroke-linecap="round"/><line x1="42" y1="112" x2="124" y2="112" stroke="#000" stroke-width="2.5"/></g>`,
    'keyboard': `<g transform="translate(68,86)"><rect x="0" y="10" width="264" height="106" rx="14" fill="#141414"/><rect x="6" y="6" width="252" height="96" rx="11" fill="#FFFFFF" stroke="#000" stroke-width="3"/><g fill="#F0F0F0" stroke="#000" stroke-width="1.6"><rect x="18" y="18" width="22" height="18" rx="4"/><rect x="46" y="18" width="22" height="18" rx="4"/><rect x="74" y="18" width="22" height="18" rx="4"/><rect x="102" y="18" width="22" height="18" rx="4"/><rect x="130" y="18" width="22" height="18" rx="4"/><rect x="158" y="18" width="22" height="18" rx="4"/><rect x="186" y="18" width="22" height="18" rx="4"/><rect x="214" y="18" width="32" height="18" rx="4" fill="#000"/><rect x="18" y="44" width="30" height="18" rx="4"/><rect x="54" y="44" width="22" height="18" rx="4"/><rect x="82" y="44" width="22" height="18" rx="4"/><rect x="110" y="44" width="22" height="18" rx="4"/><rect x="138" y="44" width="22" height="18" rx="4"/><rect x="166" y="44" width="22" height="18" rx="4"/><rect x="194" y="44" width="52" height="18" rx="4" fill="#007AFF"/><rect x="18" y="70" width="44" height="18" rx="4"/><rect x="68" y="70" width="116" height="18" rx="4" fill="#000"/><rect x="190" y="70" width="56" height="18" rx="4"/></g></g>`,
    'badminton': `<g transform="translate(104,42)"><g transform="rotate(-24 96 100)"><ellipse cx="96" cy="54" rx="40" ry="50" fill="#FFFFFF" stroke="#000" stroke-width="4.5"/><path d="M74 14 V94 M88 6 V102 M104 6 V102 M118 14 V94 M60 36 H132 M56 54 H136 M60 72 H132" stroke="#CBCBCB" stroke-width="1.5"/><line x1="96" y1="104" x2="96" y2="162" stroke="#000" stroke-width="4.5"/><rect x="90" y="158" width="12" height="36" rx="4" fill="#007AFF"/></g><g transform="translate(36,12) rotate(22 96 100)"><ellipse cx="96" cy="54" rx="38" ry="48" fill="none" stroke="#333" stroke-width="4"/><line x1="96" y1="102" x2="96" y2="158" stroke="#333" stroke-width="4"/><rect x="90" y="154" width="12" height="34" rx="4" fill="#000"/></g></g>`,
    'lamp': `<g transform="translate(115,44)"><path d="M40 162 H134" stroke="#000" stroke-width="10" stroke-linecap="round"/><line x1="84" y1="160" x2="58" y2="76" stroke="#000" stroke-width="6" stroke-linecap="round"/><line x1="58" y1="76" x2="122" y2="40" stroke="#000" stroke-width="6" stroke-linecap="round"/><circle cx="58" cy="76" r="7" fill="#FFFFFF" stroke="#000" stroke-width="3.5"/><rect x="108" y="34" width="60" height="14" rx="7" transform="rotate(18 108 34)" fill="#000"/><polygon points="114,50 156,64 146,124 88,108" fill="#FFC043" opacity="0.22"/></g>`,
    'headphone': `<g transform="translate(112,48)"><path d="M32 112 V88 C32 42 144 42 144 88 V112" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"/><rect x="16" y="102" width="32" height="58" rx="14" fill="#000"/><rect x="44" y="108" width="12" height="46" rx="6" fill="#545454"/><rect x="128" y="102" width="32" height="58" rx="14" fill="#000"/><rect x="120" y="108" width="12" height="46" rx="6" fill="#545454"/><circle cx="32" cy="131" r="4" fill="#30D158"/></g>`,
    'bike': `<g transform="translate(76,76)"><circle cx="56" cy="96" r="42" fill="#FFFFFF" stroke="#000" stroke-width="6"/><circle cx="56" cy="96" r="7" fill="#000"/><circle cx="192" cy="96" r="42" fill="#FFFFFF" stroke="#000" stroke-width="6"/><circle cx="192" cy="96" r="7" fill="#000"/><path d="M56 96 L108 42 H164 L118 96 Z M108 42 L118 96 M164 42 L192 96" fill="none" stroke="#000" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/><line x1="94" y1="30" x2="122" y2="30" stroke="#007AFF" stroke-width="6" stroke-linecap="round"/><path d="M156 26 H178 L164 42" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"/></g>`,
    'tablet': `<g transform="translate(130,44)"><rect x="0" y="0" width="140" height="176" rx="14" fill="#141414"/><rect x="12" y="14" width="116" height="140" rx="4" fill="#FFFFFF"/><line x1="26" y1="38" x2="112" y2="38" stroke="#000" stroke-width="4" stroke-linecap="round"/><line x1="26" y1="58" x2="104" y2="58" stroke="#757575" stroke-width="3" stroke-linecap="round"/><line x1="26" y1="74" x2="114" y2="74" stroke="#757575" stroke-width="3" stroke-linecap="round"/><line x1="26" y1="90" x2="94" y2="90" stroke="#757575" stroke-width="3" stroke-linecap="round"/><line x1="26" y1="106" x2="108" y2="106" stroke="#757575" stroke-width="3" stroke-linecap="round"/><rect x="26" y="124" width="44" height="14" rx="7" fill="#000"/></g>`,
    'desk': `<g transform="translate(88,78)"><polygon points="28,36 196,36 218,74 6,74" fill="#FFFFFF" stroke="#000" stroke-width="4" stroke-linejoin="round"/><line x1="34" y1="74" x2="18" y2="132" stroke="#000" stroke-width="6" stroke-linecap="round"/><line x1="190" y1="74" x2="206" y2="132" stroke="#000" stroke-width="6" stroke-linecap="round"/><line x1="56" y1="74" x2="48" y2="112" stroke="#757575" stroke-width="4" stroke-linecap="round"/><line x1="168" y1="74" x2="176" y2="112" stroke="#757575" stroke-width="4" stroke-linecap="round"/><rect x="74" y="46" width="72" height="12" rx="4" fill="#E2E2E2"/><circle cx="176" cy="54" r="8" fill="#007AFF"/></g>`,
    'box': `<g transform="translate(128,56)"><polygon points="72,14 140,46 72,78 4,46" fill="#FFFFFF" stroke="#000" stroke-width="3.5" stroke-linejoin="round"/><polygon points="4,46 72,78 72,150 4,118" fill="#EEEEEE" stroke="#000" stroke-width="3.5" stroke-linejoin="round"/><polygon points="140,46 72,78 72,150 140,118" fill="#1F1F1F" stroke="#000" stroke-width="3.5" stroke-linejoin="round"/><line x1="38" y1="30" x2="106" y2="62" stroke="#007AFF" stroke-width="4"/></g>`
  };
  return `<svg viewBox="0 0 400 275" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="商品示意图">${bg}${artMap[visualKey] || artMap.box}</svg>`;
}

function renderSuggestionIcon(type) {
  const icons = {
    '教材书籍': `<svg width="58" height="58" viewBox="0 0 64 64" fill="none"><rect x="14" y="10" width="36" height="44" rx="5" fill="#fff" stroke="#000" stroke-width="2.5"/><rect x="14" y="10" width="10" height="44" rx="2" fill="#000"/><path d="M30 24h13M30 33h10" stroke="#000" stroke-width="2.5" stroke-linecap="round"/><circle cx="37" cy="43" r="4" fill="#007AFF"/></svg>`,
    '数码电子': `<svg width="58" height="58" viewBox="0 0 64 64" fill="none"><rect x="10" y="14" width="44" height="30" rx="5" fill="#000"/><rect x="15" y="19" width="34" height="20" rx="2" fill="#fff"/><path d="M22 50h20" stroke="#000" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="29" r="4" fill="#30D158"/></svg>`,
    '生活用品': `<svg width="58" height="58" viewBox="0 0 64 64" fill="none"><path d="M18 50h28" stroke="#000" stroke-width="3.5" stroke-linecap="round"/><path d="M32 50V26l12-10" stroke="#000" stroke-width="3" stroke-linecap="round"/><rect x="34" y="12" width="18" height="7" rx="3.5" transform="rotate(20 34 12)" fill="#000"/><circle cx="24" cy="36" r="5" fill="#FFC043"/></svg>`,
    '体育器材': `<svg width="58" height="58" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="20" fill="#fff" stroke="#000" stroke-width="2.5"/><path d="M16 20c10 8 22 8 32 0M16 44c10-8 22-8 32 0M32 12v40" stroke="#000" stroke-width="2"/></svg>`,
    '求购匹配': `<svg width="58" height="58" viewBox="0 0 64 64" fill="none"><rect x="10" y="12" width="44" height="34" rx="8" fill="#000"/><path d="M20 26h24M20 34h14" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><polygon points="22,46 32,46 22,54" fill="#000"/></svg>`,
    '校园认证': `<svg width="58" height="58" viewBox="0 0 64 64" fill="none"><path d="M32 10l18 7v14c0 12-7.5 19.5-18 23-10.5-3.5-18-11-18-23V17l18-7z" fill="#000"/><path d="M24 32l5.5 5.5L41 26" stroke="#30D158" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  };
  return icons[type] || icons['教材书籍'];
}

function renderProductThumb(product) {
  if (product.images && product.images.length > 0) {
    return `<img src="${esc(product.images[0])}" alt="${esc(product.title)}">`;
  }
  return renderProductVisual(product.visualKey || 'box');
}

/* =========================================================================
   Offline LocalStorage Fallback Engine (Parity for file:// direct open)
   ========================================================================= */
function createOfflineSeed() {
  const base = new Date('2026-12-06T10:00:00+08:00').getTime();
  const iso = (m) => new Date(base + m * 60000).toISOString();
  return {
    currentUserId: PORTAL === 'admin' ? null : 'u1',
    users: [
      { id: 'u1', username: 'xiaolin', nickname: '小林', password: 'demo1234', studentId: '20251465', studentMasked: '2025****65', department: '软件学院 · 25级', verified: true, role: 'student', accountStatus: 'active', createdAt: iso(-20000) },
      { id: 'u2', username: 'xiaochen', nickname: '小陈', password: 'demo1234', studentId: '20251485', studentMasked: '2025****85', department: '计算机学院 · 25级', verified: true, role: 'student', accountStatus: 'active', createdAt: iso(-19000) },
      { id: 'u4', username: 'azhe', nickname: '阿哲', password: 'demo1234', studentId: '20251576', studentMasked: '2025****76', department: '电子信息学院 · 24级', verified: true, role: 'student', accountStatus: 'active', createdAt: iso(-18000) },
      { id: 'u3', username: 'guest', nickname: '新同学', password: 'demo1234', studentId: null, studentMasked: null, department: '未绑定院系', verified: false, role: 'student', accountStatus: 'active', createdAt: iso(-5000) },
      { id: 'u_admin', username: 'admin', nickname: '校园管理员', password: 'admin1234', studentId: '10000001', studentMasked: '教工****01', department: '校后勤与平台治理中心', verified: true, role: 'admin', accountStatus: 'active', createdAt: iso(-30000) }
    ],
    products: [
      { id: 'p1', sellerId: 'u2', title: '数据结构教材（严蔚敏 C语言版）', category: '教材书籍', priceCents: 2800, originalPriceCents: 5900, condition: '九成新', campusLocation: '图书馆北门', description: '课程原版教材，含少量工整铅笔重点批注，无缺页无水渍，附赠自己整理的期中期末考点速记纸。图书馆北门随时可当面翻看。', visualKey: 'book-ds', images: [], status: 'active', views: 86, createdAt: iso(-180), updatedAt: iso(-180) },
      { id: 'p2', sellerId: 'u2', title: '双模无线机械键盘（87键茶轴）', category: '数码电子', priceCents: 8500, originalPriceCents: 19900, condition: '八成新', campusLocation: '信息楼大厅', description: '支持蓝牙5.0与2.4G双模切换，宿舍敲代码静音茶轴不扰舍友，全键功能正常无连击，外壳边角轻微使用痕迹，配原装Type-C线。', visualKey: 'keyboard', images: [], status: 'active', views: 142, createdAt: iso(-260), updatedAt: iso(-260) },
      { id: 'p3', sellerId: 'u1', title: '尤尼克斯入门碳素羽毛球拍双拍套装', category: '体育器材', priceCents: 6000, originalPriceCents: 16800, condition: '九成新', campusLocation: '东区体育馆', description: '双拍含拍包，刚换过防滑手胶，24磅线张力完好，适合体育课与日常锻炼。东区体育馆门口可以现场挥拍检查。', visualKey: 'badminton', images: [], status: 'active', views: 64, createdAt: iso(-320), updatedAt: iso(-320) },
      { id: 'p4', sellerId: 'u4', title: '米家国AA级护眼折叠台灯 1S', category: '生活用品', priceCents: 7900, originalPriceCents: 17900, condition: '九成新', campusLocation: '北苑宿舍区', description: '无蓝光无频闪，支持色温亮度无极旋钮调节，专注模式适合宿舍熬夜赶实验报告。换了屏幕挂灯故出，电源适配器齐全。', visualKey: 'lamp', images: [], status: 'active', views: 118, createdAt: iso(-420), updatedAt: iso(-420) },
      { id: 'p5', sellerId: 'u4', title: '索尼 WH-1000XM4 头戴降噪耳机', category: '数码电子', priceCents: 88000, originalPriceCents: 189900, condition: '九成新', campusLocation: '信息楼大厅', description: '自习室与图书馆神器，主动降噪效果极佳，续航30小时左右。含原装收纳盒、音频线与充电线，可现场连手机验货。', visualKey: 'headphone', images: [], status: 'active', views: 215, createdAt: iso(-520), updatedAt: iso(-520) },
      { id: 'p6', sellerId: 'u2', title: '捷安特 ATX620 校园通勤山地车', category: '服饰出行', priceCents: 52000, originalPriceCents: 139800, condition: '八成新', campusLocation: '一食堂广场', description: '26寸铝合金车架，21速变速顺滑，刚在南门车行调过刹车并上油，附送U型防盗锁与前车篮。早八跨校区上课必备。', visualKey: 'bike', images: [], status: 'active', views: 193, createdAt: iso(-640), updatedAt: iso(-640) },
      { id: 'p7', sellerId: 'u4', title: '高数+线代+概率论期末真题辅导全套', category: '教材书籍', priceCents: 3500, originalPriceCents: 9600, condition: '全新', campusLocation: '教学主楼A座', description: '多买了一套全新未拆封，含历年校考模拟卷与详细解析册，适合大一大二复习冲刺。教学主楼A座下课顺手带给你。', visualKey: 'book-math', images: [], status: 'active', views: 97, createdAt: iso(-720), updatedAt: iso(-720) },
      { id: 'p8', sellerId: 'u1', title: 'Kindle Paperwhite 11代 8GB 墨水屏', category: '数码电子', priceCents: 56000, originalPriceCents: 106800, condition: '九成新', campusLocation: '图书馆北门', description: '6.8英寸暖光可调屏幕，全程带磁吸休眠壳使用，屏幕无划痕无亮点，已退出账号恢复出厂设置，送磁吸保护套。', visualKey: 'tablet', images: [], status: 'active', views: 164, createdAt: iso(-860), updatedAt: iso(-860) },
      { id: 'p9', sellerId: 'u4', title: '床上加宽折叠学习桌（带卡槽水杯架）', category: '生活用品', priceCents: 3200, originalPriceCents: 7500, condition: '九成新', campusLocation: '北苑宿舍区', description: '60×40cm加宽桌面，放15.6寸笔记本加鼠标仍有富余，防滑脚垫稳固不晃动。北苑楼下自提可少3元。', visualKey: 'desk', images: [], status: 'active', views: 71, createdAt: iso(-980), updatedAt: iso(-980) },
      { id: 'p10', sellerId: 'u1', title: '罗技 MX Master 3S 静音蓝牙鼠标', category: '数码电子', priceCents: 36000, originalPriceCents: 69900, condition: '九成新', campusLocation: '信息楼大厅', description: '电磁滚轮顺滑静音，支持同时配对3台设备一键切换，适合写代码与做PPT。附原装Logi Bolt接收器与充电线。', visualKey: 'keyboard', images: [], status: 'active', views: 128, createdAt: iso(-1040), updatedAt: iso(-1040) },
      { id: 'p11', sellerId: 'u2', title: '卡西欧 fx-991CN X 中文科学计算器', category: '学习文具', priceCents: 6500, originalPriceCents: 13900, condition: '九成新', campusLocation: '教学主楼A座', description: '太阳能+纽扣电池双供电，矩阵运算、方程求解与统计回归功能齐全，工科高数大物考试必备，按键回弹清脆。', visualKey: 'tablet', images: [], status: 'active', views: 83, createdAt: iso(-1120), updatedAt: iso(-1120) },
      { id: 'p_hist_1', sellerId: 'u2', title: '大学英语四六级词汇闪过与真题套装', category: '教材书籍', priceCents: 2200, originalPriceCents: 6800, condition: '九成新', campusLocation: '图书馆北门', description: '上学期已高分通过六级，资料几乎全新无乱画，已在本平台顺利完成校内面交。', visualKey: 'book-ds', images: [], status: 'sold', views: 109, createdAt: iso(-4320), updatedAt: iso(-2800) }
    ],
    favorites: [],
    wants: [
      { id: 'w1', ownerId: 'u2', title: '求购宿舍可折叠护眼台灯', category: '生活用品', budgetCents: 4000, campusLocation: '北苑宿舍区', description: '宿舍学习使用，希望光线稳定、无频闪、支持USB或插电，预算40元以内，北苑或图书馆附近面交均可。', status: 'active', createdAt: iso(-240) },
      { id: 'w2', ownerId: 'u1', title: '求购《软件工程导论》或《UML与模式应用》教材', category: '教材书籍', budgetCents: 3000, campusLocation: '教学主楼A座', description: '软件工程专业课程需要，正版无缺页即可，有学长学姐的课堂笔记加分！', status: 'active', createdAt: iso(-400) },
      { id: 'w3', ownerId: 'u4', title: '急求二手27寸便携显示器或宿舍外接屏', category: '数码电子', budgetCents: 45000, campusLocation: '信息楼大厅', description: '写课程大作业双屏刚需，希望无坏点无漏光，支持HDMI或Type-C一线连，信息楼可现场插笔记本测试。', status: 'active', createdAt: iso(-600) }
    ],
    orders: [
      { id: 'o_hist_1', productId: 'p_hist_1', buyerId: 'u4', sellerId: 'u2', titleSnapshot: '大学英语四六级词汇闪过与真题套装', priceCents: 2200, meetupLocation: '图书馆北门', buyerNote: '周三下午四点半图书馆北门石阶见', status: 'completed', cancelRequested: false, cancelRequestReason: null, cancelReason: null, createdAt: iso(-3000), confirmedAt: iso(-2960), completedAt: iso(-2800), cancelledAt: null }
    ],
    reviews: [
      { id: 'rev_hist_1', orderId: 'o_hist_1', reviewerId: 'u4', targetId: 'u2', rating: 5, tags: ['描述相符', '守时靠谱', '沟通顺畅'], body: '教材保存得特别干净，学长还提前5分钟到了图书馆北门，顺便分享了不少备考经验，五星好评！', hidden: false, createdAt: iso(-2780) },
      { id: 'rev_hist_2', orderId: 'o_hist_1', reviewerId: 'u2', targetId: 'u4', rating: 5, tags: ['爽快成交', '守时靠谱'], body: '买家非常守时，现场确认完马上就完成了收货确认，交易很省心。', hidden: false, createdAt: iso(-2760) }
    ],
    conversations: [
      { id: 'conv_hist_1', userA: 'u2', userB: 'u4', contextType: 'product', contextId: 'p_hist_1', createdAt: iso(-3050), updatedAt: iso(-2990) }
    ],
    messages: [
      { id: 1, conversationId: 'conv_hist_1', senderId: 'u4', body: '同学你好，这套英语真题里面有写过答案吗？', attachedProductId: null, readByRecipient: true, createdAt: iso(-3050) },
      { id: 2, conversationId: 'conv_hist_1', senderId: 'u2', body: '基本空白没涂写，只有前两套做了少量铅笔标记，随时可以在图书馆北门当面翻看。', attachedProductId: null, readByRecipient: true, createdAt: iso(-3010) },
      { id: 3, conversationId: 'conv_hist_1', senderId: 'u4', body: '太好了，那我直接下单，下午四点半图书馆北门见！', attachedProductId: null, readByRecipient: true, createdAt: iso(-2990) }
    ],
    reports: [
      { id: 'rep_demo_1', reporterId: 'u4', objectType: 'product', objectId: 'p2', objectTitle: '双模无线机械键盘（87键茶轴）', reason: '希望管理员核实商品成色描述与配件清单是否完整。', status: 'pending', actionTaken: null, resolution: null, handledBy: null, createdAt: iso(-90), resolvedAt: null }
    ],
    auditLogs: [
      { id: 1, actor_id: 'u_admin', actor_name: '校园管理员', action: 'system.init', object_type: 'system', object_id: 'v3.0', before_state: null, after_state: '{"status":"ready"}', request_id: 'req_init', created_at: iso(-3000) }
    ]
  };
}

class LocalApiEngine {
  constructor() { this.load(); }
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      this.db = raw ? JSON.parse(raw) : createOfflineSeed();
    } catch { this.db = createOfflineSeed(); }
    this.save();
  }
  save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.db)); } catch { /* ignore */ } }
  audit(actor, action, objectType, objectId, beforeState, afterState) {
    const nextId = (this.db.auditLogs[0]?.id || 0) + 1;
    this.db.auditLogs.unshift({
      id: nextId, actor_id: actor?.id || null, actor_name: actor?.nickname || '系统', action,
      object_type: objectType, object_id: objectId,
      before_state: beforeState ? JSON.stringify(beforeState) : null,
      after_state: afterState ? JSON.stringify(afterState) : null,
      request_id: genId('req'), created_at: new Date().toISOString()
    });
  }
  me() { return this.db.users.find((u) => u.id === this.db.currentUserId) || null; }
  credit(uid) {
    const rs = this.db.reviews.filter((r) => r.targetId === uid && !r.hidden);
    if (!rs.length) return { avgRating: null, reviewCount: 0, label: '暂无评价', breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };
    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    for (const r of rs) { sum += r.rating; breakdown[r.rating]++; }
    const avg = Number((sum / rs.length).toFixed(1));
    return { avgRating: avg, reviewCount: rs.length, label: `${avg.toFixed(1)}分 · ${rs.length}条评价`, breakdown };
  }
  serUser(u, priv = false) {
    if (!u) return null;
    const out = {
      id: u.id, username: u.username, nickname: u.nickname, studentMasked: u.studentMasked,
      department: u.department, verified: Boolean(u.verified), role: u.role, accountStatus: u.accountStatus,
      credit: this.credit(u.id), createdAt: u.createdAt
    };
    if (priv) {
      out.unreadMessages = this.db.messages.filter((m) => {
        const c = this.db.conversations.find((x) => x.id === m.conversationId);
        return c && (c.userA === u.id || c.userB === u.id) && m.senderId !== u.id && !m.readByRecipient;
      }).length;
      out.activeOrders = this.db.orders.filter((o) => (o.buyerId === u.id || o.sellerId === u.id) && ['pending', 'delivery'].includes(o.status)).length;
    }
    return out;
  }
  serProd(p, uid) {
    const seller = this.db.users.find((u) => u.id === p.sellerId);
    const favCount = this.db.favorites.filter((f) => f.productId === p.id).length;
    const favorited = uid ? this.db.favorites.some((f) => f.userId === uid && f.productId === p.id) : false;
    return { ...p, seller: this.serUser(seller), favoriteCount: favCount, favorited };
  }
  serOrder(o, uid) {
    const p = this.db.products.find((x) => x.id === o.productId);
    const myRev = this.db.reviews.find((r) => r.orderId === o.id && r.reviewerId === uid) || null;
    const otherId = o.buyerId === uid ? o.sellerId : o.buyerId;
    const otherRev = this.db.reviews.find((r) => r.orderId === o.id && r.reviewerId === otherId && !r.hidden) || null;
    return {
      ...o, productVisualKey: p?.visualKey || 'box', productImages: p?.images || [],
      productCategory: p?.category || '', productCondition: p?.condition || '', productStatus: p?.status || '',
      buyer: this.serUser(this.db.users.find((u) => u.id === o.buyerId)),
      seller: this.serUser(this.db.users.find((u) => u.id === o.sellerId)),
      myReview: myRev, otherReview: otherRev
    };
  }
  requireVerified() {
    const u = this.me();
    if (!u) throw new Error('请先登录账号');
    if (u.accountStatus === 'restricted') throw new Error('账号当前受限，无法执行此操作');
    if (!u.verified) throw new Error('请先在个人中心完成校园学号实名认证');
    return u;
  }
  requireAdmin() {
    const u = this.me();
    if (!u || u.role !== 'admin') throw new Error('仅限校园管理员访问治理端口');
    return u;
  }
  async request(method, urlStr, body = null) {
    const url = new URL(urlStr, 'http://local');
    const p = url.pathname;
    const me = this.me();

    if (method === 'GET' && p === '/api/meta') {
      return {
        categories: CATEGORIES, conditions: CONDITIONS, reviewTags: REVIEW_TAGS,
        campusLocations: CAMPUS_LOCATIONS.map((l) => ({
          ...l, activeCount: this.db.products.filter((x) => x.status === 'active' && x.campusLocation === l.name).length
        })),
        stats: {
          activeProducts: this.db.products.filter((x) => x.status === 'active').length,
          verifiedUsers: this.db.users.filter((x) => x.verified).length,
          completedOrders: this.db.orders.filter((x) => x.status === 'completed').length,
          activeWants: this.db.wants.filter((x) => x.status === 'active').length
        },
        currentUser: this.serUser(me, true)
      };
    }
    if (method === 'POST' && p === '/api/auth/register') {
      const uname = String(body.username || '').trim().toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(uname)) throw new Error('登录账号须为 3-24 位字母、数字或下划线');
      if (this.db.users.some((u) => u.username === uname)) throw new Error('该账号已被注册');
      const u = {
        id: genId('u'), username: uname, nickname: String(body.nickname || '').trim(),
        password: String(body.password || ''), studentId: null, studentMasked: null,
        department: String(body.department || '本校在校生'), verified: false, role: 'student',
        accountStatus: 'active', createdAt: new Date().toISOString()
      };
      this.db.users.push(u);
      this.db.currentUserId = u.id;
      this.audit(u, 'auth.register', 'user', u.id, null, { username: uname });
      this.save();
      return { user: this.serUser(u, true) };
    }
    if (method === 'POST' && p === '/api/auth/login') {
      const u = this.db.users.find((x) => x.username === String(body.username || '').trim().toLowerCase() && x.password === body.password);
      if (!u) throw new Error('账号或密码不正确');
      this.db.currentUserId = u.id;
      this.save();
      return { user: this.serUser(u, true) };
    }
    if (method === 'POST' && p === '/api/auth/logout') {
      this.db.currentUserId = null;
      this.save();
      return { loggedOut: true };
    }
    if (method === 'POST' && p === '/api/auth/campus') {
      if (!me) throw new Error('请先登录');
      const sid = String(body.studentId || '').trim();
      if (!/^\d{8,12}$/.test(sid)) throw new Error('请输入 8-12 位纯数字学号');
      if (this.db.users.some((u) => u.studentId === sid)) throw new Error('该学号已被其他有效账户绑定');
      me.studentId = sid;
      me.studentMasked = `${sid.slice(0, 4)}****${sid.slice(-2)}`;
      me.department = body.department || me.department || '本校认证师生';
      me.verified = true;
      this.audit(me, 'auth.campus_bind', 'user', me.id, { verified: false }, { verified: true, studentMasked: me.studentMasked });
      this.save();
      return { user: this.serUser(me, true) };
    }
    if (method === 'POST' && p === '/api/uploads') { this.requireVerified(); return { url: body.dataBase64 }; }

    if (method === 'GET' && p === '/api/products') {
      const sp = url.searchParams;
      const q = (sp.get('q') || '').trim().toLowerCase();
      const cat = sp.get('category') || '';
      const cond = sp.get('condition') || '';
      const loc = sp.get('campusLocation') || '';
      const st = sp.get('status') || '';
      const sellerId = sp.get('sellerId') || '';
      const favOnly = sp.get('favoritesOnly') === '1';
      const min = sp.get('minPrice');
      const max = sp.get('maxPrice');
      const sort = sp.get('sort') || 'newest';
      if (min !== null && min !== '' && max !== null && max !== '' && Number(min) > Number(max)) throw new Error('最低价不能高于最高价');
      let items = this.db.products.filter((x) => {
        if (!sellerId && x.status === 'hidden') return false;
        if (sellerId && x.sellerId !== sellerId) return false;
        if (sellerId && x.status === 'hidden' && (!me || (me.id !== sellerId && me.role !== 'admin'))) return false;
        if (st && x.status !== st) return false;
        if (cat && x.category !== cat) return false;
        if (cond && x.condition !== cond) return false;
        if (loc && x.campusLocation !== loc) return false;
        if (min !== null && min !== '' && x.priceCents < Math.round(Number(min) * 100)) return false;
        if (max !== null && max !== '' && x.priceCents > Math.round(Number(max) * 100)) return false;
        if (q && !`${x.title} ${x.description} ${x.campusLocation}`.toLowerCase().includes(q)) return false;
        if (favOnly && (!me || !this.db.favorites.some((f) => f.userId === me.id && f.productId === x.id))) return false;
        return true;
      });
      if (sort === 'price_asc') items.sort((a, b) => a.priceCents - b.priceCents);
      else if (sort === 'price_desc') items.sort((a, b) => b.priceCents - a.priceCents);
      else if (sort === 'popular') items.sort((a, b) => b.views - a.views);
      else {
        const rank = { active: 0, reserved: 1, sold: 2, hidden: 3 };
        items.sort((a, b) => (rank[a.status] - rank[b.status]) || b.createdAt.localeCompare(a.createdAt));
      }
      return { items: items.map((x) => this.serProd(x, me?.id)), total: items.length };
    }
    const pm = p.match(/^\/api\/products\/([^/]+)$/);
    if (method === 'GET' && pm) {
      const prod = this.db.products.find((x) => x.id === pm[1]);
      if (!prod) throw new Error('商品不存在');
      prod.views += 1; this.save();
      return { product: this.serProd(prod, me?.id) };
    }
    if (method === 'POST' && p === '/api/products') {
      const u = this.requireVerified();
      const title = String(body.title || '').trim();
      const desc = String(body.description || '').trim();
      const priceCents = Math.round(Number(body.price) * 100);
      if (title.length < 2 || desc.length < 10 || !Number.isFinite(priceCents) || priceCents < 0) throw new Error('请检查商品标题、价格和说明');
      const prod = {
        id: genId('p'), sellerId: u.id, title, category: body.category, priceCents,
        originalPriceCents: body.originalPrice ? Math.round(Number(body.originalPrice) * 100) : 0,
        condition: body.condition, campusLocation: body.campusLocation || CAMPUS_LOCATIONS[0].name,
        description: desc, visualKey: body.visualKey || 'box', images: (body.images || []).slice(0, 6),
        status: 'active', views: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      this.db.products.unshift(prod);
      this.audit(u, 'product.create', 'product', prod.id, null, { title, priceCents });
      this.save();
      return { product: this.serProd(prod, u.id) };
    }
    if (method === 'PATCH' && pm) {
      const u = this.requireVerified();
      const prod = this.db.products.find((x) => x.id === pm[1]);
      if (!prod || prod.sellerId !== u.id) throw new Error('无权编辑此商品');
      if (['reserved', 'sold'].includes(prod.status)) throw new Error('已预订或已售出的商品不可编辑或下架');
      const before = { title: prod.title, status: prod.status, priceCents: prod.priceCents };
      if (body.status) prod.status = body.status;
      else {
        prod.title = String(body.title || prod.title).trim();
        prod.category = body.category || prod.category;
        prod.condition = body.condition || prod.condition;
        prod.campusLocation = body.campusLocation || prod.campusLocation;
        prod.priceCents = Math.round(Number(body.price) * 100);
        prod.originalPriceCents = body.originalPrice ? Math.round(Number(body.originalPrice) * 100) : 0;
        prod.description = String(body.description || prod.description).trim();
        prod.visualKey = body.visualKey || prod.visualKey;
        if (Array.isArray(body.images)) prod.images = body.images.slice(0, 6);
      }
      prod.updatedAt = new Date().toISOString();
      this.audit(u, 'product.update', 'product', prod.id, before, { status: prod.status, title: prod.title });
      this.save();
      return { product: this.serProd(prod, u.id) };
    }
    const fm = p.match(/^\/api\/products\/([^/]+)\/favorite$/);
    if (method === 'POST' && fm) {
      if (!me) throw new Error('请先登录');
      const idx = this.db.favorites.findIndex((f) => f.userId === me.id && f.productId === fm[1]);
      if (idx >= 0) { this.db.favorites.splice(idx, 1); this.save(); return { favorited: false }; }
      this.db.favorites.push({ userId: me.id, productId: fm[1] }); this.save();
      return { favorited: true };
    }
    if (method === 'GET' && p === '/api/orders') {
      if (!me) return { orders: [] };
      const role = url.searchParams.get('role') || 'all';
      const list = this.db.orders.filter((o) => role === 'buyer' ? o.buyerId === me.id : role === 'seller' ? o.sellerId === me.id : (o.buyerId === me.id || o.sellerId === me.id));
      return { orders: list.map((o) => this.serOrder(o, me.id)) };
    }
    if (method === 'POST' && p === '/api/orders') {
      const u = this.requireVerified();
      const prod = this.db.products.find((x) => x.id === body.productId);
      if (!prod) throw new Error('商品不存在');
      if (prod.sellerId === u.id) throw new Error('不能购买自己发布的商品');
      if (prod.status !== 'active' || this.db.orders.some((o) => o.productId === prod.id && ['pending', 'delivery'].includes(o.status))) throw new Error('该商品已被预订或不可下单');
      const order = {
        id: genId('ord'), productId: prod.id, buyerId: u.id, sellerId: prod.sellerId,
        titleSnapshot: prod.title, priceCents: prod.priceCents,
        meetupLocation: body.meetupLocation || prod.campusLocation, buyerNote: String(body.buyerNote || '').trim(),
        status: 'pending', cancelRequested: false, cancelRequestReason: null, cancelReason: null,
        createdAt: new Date().toISOString(), confirmedAt: null, completedAt: null, cancelledAt: null
      };
      this.db.orders.unshift(order); prod.status = 'reserved';
      this.audit(u, 'order.create', 'order', order.id, { productStatus: 'active' }, { productStatus: 'reserved', orderStatus: 'pending' });
      this.save();
      return { order: this.serOrder(order, u.id) };
    }
    const om = p.match(/^\/api\/orders\/([^/]+)\/(confirm|complete|cancel|cancel-request|cancel-reject)$/);
    if (method === 'POST' && om) {
      if (!me) throw new Error('请先登录');
      const o = this.db.orders.find((x) => x.id === om[1]);
      if (!o) throw new Error('订单不存在');
      const prod = this.db.products.find((x) => x.id === o.productId);
      const act = om[2]; const isBuyer = o.buyerId === me.id; const isSeller = o.sellerId === me.id;
      const before = { orderStatus: o.status, cancelRequested: o.cancelRequested, productStatus: prod?.status };
      if (act === 'confirm' && isSeller && o.status === 'pending') { o.status = 'delivery'; o.confirmedAt = new Date().toISOString(); }
      else if (act === 'complete' && isBuyer && o.status === 'delivery') { o.status = 'completed'; o.cancelRequested = false; o.completedAt = new Date().toISOString(); prod.status = 'sold'; }
      else if (act === 'cancel-request' && isBuyer && o.status === 'delivery' && !o.cancelRequested) { o.cancelRequested = true; o.cancelRequestReason = body.reason || '协商取消面交'; }
      else if (act === 'cancel-reject' && isSeller && o.status === 'delivery' && o.cancelRequested) { o.cancelRequested = false; o.cancelRequestReason = null; }
      else if (act === 'cancel' && ((o.status === 'pending' && (isBuyer || isSeller)) || (o.status === 'delivery' && isSeller))) {
        if (!String(body.reason || '').trim() || String(body.reason).trim().length < 2) throw new Error('请填写至少 2 字取消原因');
        o.status = 'cancelled'; o.cancelRequested = false; o.cancelReason = String(body.reason).trim(); o.cancelledAt = new Date().toISOString();
        if (prod && prod.status === 'reserved') prod.status = 'active';
      } else throw new Error('当前角色或订单状态不允许此操作');
      this.audit(me, `order.${act}`, 'order', o.id, before, { orderStatus: o.status, productStatus: prod?.status });
      this.save();
      return { order: this.serOrder(o, me.id) };
    }
    const rm = p.match(/^\/api\/orders\/([^/]+)\/reviews$/);
    if (method === 'POST' && rm) {
      if (!me) throw new Error('请先登录');
      const o = this.db.orders.find((x) => x.id === rm[1]);
      if (!o || o.status !== 'completed') throw new Error('仅已完成订单可评价');
      if (this.db.reviews.some((r) => r.orderId === o.id && r.reviewerId === me.id)) throw new Error('不能重复评价');
      const targetId = o.buyerId === me.id ? o.sellerId : o.buyerId;
      const rev = { id: genId('rev'), orderId: o.id, reviewerId: me.id, targetId, rating: Number(body.rating), tags: body.tags || [], body: String(body.body || '').trim(), hidden: false, createdAt: new Date().toISOString() };
      this.db.reviews.unshift(rev);
      this.audit(me, 'review.create', 'review', rev.id, null, { orderId: o.id, rating: rev.rating });
      this.save();
      return { review: rev };
    }
    const urm = p.match(/^\/api\/users\/([^/]+)\/reviews$/);
    if (method === 'GET' && urm) {
      const target = this.db.users.find((u) => u.id === urm[1]);
      const rows = this.db.reviews.filter((r) => r.targetId === urm[1] && !r.hidden).map((r) => {
        const revUser = this.db.users.find((u) => u.id === r.reviewerId);
        const ord = this.db.orders.find((o) => o.id === r.orderId);
        return { ...r, reviewerName: revUser?.nickname || '同学', reviewerMasked: revUser?.studentMasked, orderTitle: ord?.titleSnapshot || '' };
      });
      return { user: this.serUser(target), reviews: rows };
    }
    if (method === 'GET' && p === '/api/wants') {
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const cat = url.searchParams.get('category') || '';
      const st = url.searchParams.get('status') || '';
      const wants = this.db.wants.filter((w) => (!q || `${w.title} ${w.description}`.toLowerCase().includes(q)) && (!cat || w.category === cat) && (!st || w.status === st))
        .map((w) => ({ ...w, owner: this.serUser(this.db.users.find((u) => u.id === w.ownerId)) }));
      return { wants };
    }
    if (method === 'POST' && p === '/api/wants') {
      const u = this.requireVerified();
      const w = { id: genId('w'), ownerId: u.id, title: String(body.title).trim(), category: body.category, budgetCents: Math.round(Number(body.budget) * 100), campusLocation: body.campusLocation || CAMPUS_LOCATIONS[0].name, description: String(body.description).trim(), status: 'active', createdAt: new Date().toISOString() };
      this.db.wants.unshift(w);
      this.audit(u, 'want.create', 'want', w.id, null, { title: w.title });
      this.save();
      return { want: w };
    }
    const wm = p.match(/^\/api\/wants\/([^/]+)\/close$/);
    if (method === 'PATCH' && wm) {
      if (!me) throw new Error('请先登录');
      const w = this.db.wants.find((x) => x.id === wm[1]);
      if (!w || w.ownerId !== me.id) throw new Error('仅发布者可关闭求购');
      w.status = 'closed';
      this.audit(me, 'want.close', 'want', w.id, { status: 'active' }, { status: 'closed' });
      this.save();
      return { want: w };
    }
    if (method === 'GET' && p === '/api/conversations') {
      if (!me) return { conversations: [] };
      const list = this.db.conversations.filter((c) => c.userA === me.id || c.userB === me.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((c) => {
          const otherId = c.userA === me.id ? c.userB : c.userA;
          const ctx = c.contextType === 'product' ? this.db.products.find((x) => x.id === c.contextId) : this.db.wants.find((x) => x.id === c.contextId);
          const msgs = this.db.messages.filter((m) => m.conversationId === c.id);
          const last = msgs[msgs.length - 1] || null;
          const unreadCount = msgs.filter((m) => m.senderId !== me.id && !m.readByRecipient).length;
          return {
            ...c,
            context: ctx ? { id: ctx.id, title: ctx.title, amountCents: ctx.priceCents ?? ctx.budgetCents, status: ctx.status, visualKey: ctx.visualKey || 'want', images: ctx.images || [], campusLocation: ctx.campusLocation } : null,
            otherUser: this.serUser(this.db.users.find((u) => u.id === otherId)), lastMessage: last, unreadCount
          };
        });
      return { conversations: list };
    }
    if (method === 'POST' && p === '/api/conversations') {
      const u = this.requireVerified();
      let peerId = body.peerId;
      if (body.contextType === 'product') {
        const prod = this.db.products.find((x) => x.id === body.contextId);
        if (!prod) throw new Error('商品不存在');
        if (prod.sellerId !== u.id) peerId = prod.sellerId;
        else if (!peerId) peerId = this.db.orders.find((o) => o.productId === prod.id && o.sellerId === u.id)?.buyerId;
      } else {
        const want = this.db.wants.find((x) => x.id === body.contextId);
        if (!want) throw new Error('求购不存在');
        if (want.status !== 'active') throw new Error('该求购已关闭，禁止新联系');
        if (want.ownerId !== u.id) peerId = want.ownerId;
      }
      if (!peerId || peerId === u.id) throw new Error('请从已有会话查看消息');
      const [userA, userB] = [u.id, peerId].sort();
      let conv = this.db.conversations.find((c) => c.userA === userA && c.userB === userB && c.contextType === body.contextType && c.contextId === body.contextId);
      if (!conv) {
        conv = { id: genId('conv'), userA, userB, contextType: body.contextType, contextId: body.contextId, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        this.db.conversations.unshift(conv); this.save();
      }
      return { conversationId: conv.id };
    }
    const cmm = p.match(/^\/api\/conversations\/([^/]+)\/messages$/);
    if (method === 'GET' && cmm) {
      if (!me) throw new Error('请先登录');
      const msgs = this.db.messages.filter((m) => m.conversationId === cmm[1]);
      for (const m of msgs) if (m.senderId !== me.id) m.readByRecipient = true;
      this.save();
      return {
        messages: msgs.map((m) => ({
          ...m, senderName: this.db.users.find((u) => u.id === m.senderId)?.nickname || '同学',
          attachedProduct: m.attachedProductId ? this.db.products.find((x) => x.id === m.attachedProductId) || null : null
        }))
      };
    }
    if (method === 'POST' && cmm) {
      const u = this.requireVerified();
      const conv = this.db.conversations.find((c) => c.id === cmm[1]);
      if (conv?.contextType === 'want') {
        const w = this.db.wants.find((x) => x.id === conv.contextId);
        if (w?.status === 'closed') throw new Error('求购已关闭，无法发送新消息');
      }
      const msg = { id: (this.db.messages.at(-1)?.id || 0) + 1, conversationId: cmm[1], senderId: u.id, body: String(body.body || '').trim(), attachedProductId: body.attachedProductId || null, readByRecipient: false, createdAt: new Date().toISOString() };
      this.db.messages.push(msg);
      if (conv) conv.updatedAt = msg.createdAt;
      this.save();
      return { message: msg };
    }
    if (method === 'GET' && p === '/api/reports/mine') {
      if (!me) return { reports: [] };
      return { reports: this.db.reports.filter((r) => r.reporterId === me.id).map((r) => ({ ...r, object_title: r.objectTitle, created_at: r.createdAt })) };
    }
    if (method === 'POST' && p === '/api/reports') {
      const u = this.requireVerified();
      const obj = body.objectType === 'product' ? this.db.products.find((x) => x.id === body.objectId) : this.db.orders.find((x) => x.id === body.objectId);
      const rep = { id: genId('rep'), reporterId: u.id, objectType: body.objectType, objectId: body.objectId, objectTitle: obj?.title || obj?.titleSnapshot || body.objectId, reason: String(body.reason).trim(), status: 'pending', actionTaken: null, resolution: null, handledBy: null, createdAt: new Date().toISOString(), resolvedAt: null };
      this.db.reports.unshift(rep);
      this.audit(u, 'report.create', body.objectType, body.objectId, null, { reportId: rep.id });
      this.save();
      return { report: rep };
    }

    if (p.startsWith('/api/admin/')) {
      const adm = this.requireAdmin();
      if (method === 'GET' && p === '/api/admin/overview') {
        return {
          kpis: {
            totalUsers: this.db.users.length, verifiedUsers: this.db.users.filter((u) => u.verified).length,
            restrictedUsers: this.db.users.filter((u) => u.accountStatus === 'restricted').length,
            activeProducts: this.db.products.filter((x) => x.status === 'active').length,
            reservedProducts: this.db.products.filter((x) => x.status === 'reserved').length,
            soldProducts: this.db.products.filter((x) => x.status === 'sold').length,
            hiddenProducts: this.db.products.filter((x) => x.status === 'hidden').length,
            pendingReports: this.db.reports.filter((r) => r.status === 'pending').length,
            completedGmvCents: this.db.orders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.priceCents, 0),
            totalOrders: this.db.orders.length, auditCount: this.db.auditLogs.length
          }
        };
      }
      if (method === 'GET' && p === '/api/admin/reports') {
        return {
          reports: this.db.reports.map((r) => ({
            ...r, object_type: r.objectType, object_id: r.objectId, object_title: r.objectTitle, created_at: r.createdAt, action_taken: r.actionTaken,
            reporter_name: this.db.users.find((u) => u.id === r.reporterId)?.nickname || '用户',
            handler_name: this.db.users.find((u) => u.id === r.handledBy)?.nickname || null
          }))
        };
      }
      const arm = p.match(/^\/api\/admin\/reports\/([^/]+)$/);
      if (method === 'PATCH' && arm) {
        const rep = this.db.reports.find((r) => r.id === arm[1]);
        rep.status = body.actionTaken === 'dismiss' ? 'dismissed' : 'resolved';
        rep.actionTaken = body.actionTaken; rep.resolution = body.resolution; rep.handledBy = adm.id; rep.resolvedAt = new Date().toISOString();
        if (body.actionTaken === 'hide_product' && rep.objectType === 'product') {
          const prod = this.db.products.find((x) => x.id === rep.objectId);
          if (prod && prod.status !== 'sold') prod.status = 'hidden';
        } else if (body.actionTaken === 'restrict_user' && rep.objectType === 'product') {
          const prod = this.db.products.find((x) => x.id === rep.objectId);
          const seller = this.db.users.find((u) => u.id === prod?.sellerId);
          if (seller && seller.role !== 'admin') seller.accountStatus = 'restricted';
        }
        this.audit(adm, `admin.report.${body.actionTaken}`, 'report', rep.id, { status: 'pending' }, { status: rep.status, resolution: body.resolution });
        this.save();
        return { report: rep };
      }
      if (method === 'GET' && p === '/api/admin/products') return { products: this.db.products.map((x) => this.serProd(x, adm.id)) };
      const apm = p.match(/^\/api\/admin\/products\/([^/]+)\/moderate$/);
      if (method === 'PATCH' && apm) {
        const prod = this.db.products.find((x) => x.id === apm[1]);
        if (['reserved', 'sold'].includes(prod.status)) throw new Error('已有订单商品不可强行修改状态');
        const before = { status: prod.status }; prod.status = body.status;
        this.audit(adm, 'admin.product.moderate', 'product', prod.id, before, { status: body.status });
        this.save();
        return { product: this.serProd(prod, adm.id) };
      }
      if (method === 'GET' && p === '/api/admin/users') return { users: this.db.users.map((u) => this.serUser(u)) };
      const aum = p.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
      if (method === 'PATCH' && aum) {
        const target = this.db.users.find((u) => u.id === aum[1]);
        if (target.role === 'admin') throw new Error('不可限制管理员');
        const before = { accountStatus: target.accountStatus }; target.accountStatus = body.accountStatus;
        this.audit(adm, 'admin.user.status', 'user', target.id, before, { accountStatus: body.accountStatus });
        this.save();
        return { user: this.serUser(target) };
      }
      if (method === 'GET' && p === '/api/admin/audit-logs') return { logs: this.db.auditLogs.slice(0, 100) };
    }
    if (method === 'GET' && p === '/api/export') return this.db;
    if (method === 'POST' && p === '/api/reset') {
      this.db = createOfflineSeed(); this.save();
      return { reset: true, user: this.serUser(this.me(), true) };
    }
    throw new Error(`未实现本地接口 ${method} ${p}`);
  }
}

let runtimeMode = 'detecting';
const localEngine = new LocalApiEngine();

async function api(method, path, body = null, extraHeaders = {}) {
  if (runtimeMode === 'local') return localEngine.request(method, path, body);
  const opts = { method, credentials: 'same-origin', headers: { ...extraHeaders } };
  if (body !== null && method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const resp = await fetch(path, opts);
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(json?.error?.message || `请求失败 (${resp.status})`);
    err.status = resp.status;
    err.code = json?.error?.code;
    throw err;
  }
  return json.data;
}

/* =========================================================================
   Application State
   ========================================================================= */
const state = {
  view: PORTAL === 'admin' ? 'admin' : 'market',
  meta: null,
  user: null,
  products: [],
  filters: { q: '', category: '', condition: '', campusLocation: '', minPrice: '', maxPrice: '', sort: 'newest', status: '', favoritesOnly: false },
  selectedMapLocation: CAMPUS_LOCATIONS[0].name,
  editingProduct: null,
  publishDraftImages: [],
  publishDraftVisual: 'book-ds',
  wants: [],
  wantFilters: { q: '', category: '', status: '' },
  orders: [],
  orderRoleFilter: 'all',
  conversations: [],
  activeConvId: null,
  activeMessages: [],
  convTypeFilter: 'all',
  profileTab: 'auth',
  myProducts: [],
  myFavorites: [],
  myReviews: [],
  myReports: [],
  adminTab: 'reports',
  adminOverview: null,
  adminReports: [],
  adminProducts: [],
  adminUsers: [],
  adminLogs: []
};

/* =========================================================================
   Bootstrap
   ========================================================================= */
async function bootstrap() {
  if (PORTAL === 'launcher') {
    if (window.LiquidGlass) window.LiquidGlass.refreshAll(document);
    return;
  }

  if (window.location.protocol === 'file:') {
    runtimeMode = 'local';
  } else {
    try {
      const r = await fetch('/api/health', { credentials: 'same-origin' });
      runtimeMode = r.ok ? 'server' : 'local';
    } catch { runtimeMode = 'local'; }
  }

  await refreshMeta();

  // In Client Portal: if logged into an admin cookie from admin.html, or unauthenticated on fresh visit, keep student experience clean
  if (PORTAL === 'client') {
    if (!state.user && runtimeMode === 'server') {
      try {
        await api('POST', '/api/auth/login', { username: 'xiaolin', password: 'demo1234' });
        await refreshMeta();
      } catch { /* ignore */ }
    } else if (state.user?.role === 'admin') {
      // Never show admin session inside student client portal
      try {
        await api('POST', '/api/auth/login', { username: 'xiaolin', password: 'demo1234' });
        await refreshMeta();
      } catch { /* ignore */ }
    }
  }

  bindGlobalEvents();
  if (window.LiquidGlass) window.LiquidGlass.refreshAll(document);
  await navigate(state.view);
}

async function refreshMeta() {
  state.meta = await api('GET', '/api/meta');
  state.user = state.meta.currentUser;
  renderChrome();
}

/* =========================================================================
   Platform-Adaptive Chrome Renderer
   ========================================================================= */
function renderChrome() {
  const u = state.user;
  const unread = u?.unreadMessages || 0;
  const activeOrders = u?.activeOrders || 0;

  if (PORTAL === 'admin') {
    const adminNav = $('#adminNav');
    if (adminNav) {
      const tabs = [
        { id: 'reports', label: '举报处置' },
        { id: 'products', label: '商品巡检' },
        { id: 'users', label: '用户治理' },
        { id: 'audit', label: '审计日志' }
      ];
      const existing = $$('.ub-nav-btn', adminNav);
      if (existing.length === tabs.length) {
        tabs.forEach((t, i) => existing[i].classList.toggle('active', state.adminTab === t.id));
      } else {
        adminNav.innerHTML = tabs.map((t) => `<button type="button" class="ub-nav-btn ${state.adminTab === t.id ? 'active' : ''}" data-atab="${t.id}">${esc(t.label)}</button>`).join('');
      }
      if (window.LiquidGlass) requestAnimationFrame(() => window.LiquidGlass.syncSlidingLens(adminNav));
    }
    const adminUserBtn = $('#adminAccountLabel');
    if (adminUserBtn) adminUserBtn.textContent = u?.role === 'admin' ? u.nickname : '未登录';
    return;
  }

  // Pure Student Client Navigation (ZERO admin/governance/dev options!)
  const studentItems = [
    { id: 'market', label: '闲置市场', short: '市场', icon: ICONS.market },
    { id: 'publish', label: '发布闲置', short: '发布', icon: ICONS.publish },
    { id: 'wants', label: '求购广场', short: '求购', icon: ICONS.wants },
    { id: 'messages', label: '消息', short: '消息', badge: unread, icon: ICONS.messages },
    { id: 'orders', label: '订单', short: '订单', badge: activeOrders, icon: ICONS.orders }
  ];

  // 1) Top Horizontal Clear Liquid Glass Tab Bar (iMac)
  const mainNav = $('#mainNav');
  if (mainNav) {
    const existing = $$('.ub-nav-btn', mainNav);
    if (existing.length === studentItems.length) {
      studentItems.forEach((item, idx) => {
        existing[idx].classList.toggle('active', state.view === item.id);
        existing[idx].innerHTML = `${esc(item.label)}${item.badge ? `<span class="ub-nav-badge">${item.badge}</span>` : ''}`;
      });
    } else {
      mainNav.innerHTML = studentItems.map((item) => `
        <button type="button" class="ub-nav-btn ${state.view === item.id ? 'active' : ''}" data-nav="${item.id}">
          ${esc(item.label)}${item.badge ? `<span class="ub-nav-badge">${item.badge}</span>` : ''}
        </button>
      `).join('');
    }
    if (window.LiquidGlass) requestAnimationFrame(() => window.LiquidGlass.syncSlidingLens(mainNav));
  }

  // 2) Vertical Sidebar Navigation (iPad & Windows)
  const sideNav = $('#sideNav');
  if (sideNav) {
    const sideItems = [...studentItems, { id: 'profile', label: '个人中心', short: '我的', icon: ICONS.profile }];
    const existing = $$('.plat-nav-item', sideNav);
    if (existing.length === sideItems.length) {
      sideItems.forEach((item, idx) => {
        existing[idx].classList.toggle('active', state.view === item.id);
        const badgeEl = existing[idx].querySelector('.ub-nav-badge');
        if (item.badge) {
          if (badgeEl) badgeEl.textContent = String(item.badge);
          else existing[idx].insertAdjacentHTML('beforeend', `<span class="ub-nav-badge">${item.badge}</span>`);
        } else if (badgeEl) badgeEl.remove();
      });
    } else {
      sideNav.innerHTML = sideItems.map((item) => `
        <button type="button" class="plat-nav-item ${state.view === item.id ? 'active' : ''}" data-nav="${item.id}">
          <span class="plat-nav-item-left">${item.icon}<span>${esc(item.label)}</span></span>
          ${item.badge ? `<span class="ub-nav-badge">${item.badge}</span>` : ''}
        </button>
      `).join('');
    }
    if (window.LiquidGlass) requestAnimationFrame(() => window.LiquidGlass.syncSlidingLens(sideNav));
  }

  // 3) Mobile Bottom Dock / Bar (iOS 5-tab Floating Dock vs Android 4-tab + FAB)
  const mobileNav = $('#mobileNav');
  if (mobileNav) {
    const mobileList = PLATFORM === 'android'
      ? [
          { id: 'market', label: '市场', icon: ICONS.market },
          { id: 'wants', label: '求购', icon: ICONS.wants },
          { id: 'messages', label: '消息', badge: unread, icon: ICONS.messages },
          { id: 'profile', label: '我的', icon: ICONS.profile }
        ]
      : [
          { id: 'market', label: '市场', icon: ICONS.market },
          { id: 'wants', label: '求购', icon: ICONS.wants },
          { id: 'publish', label: '发布', icon: ICONS.publish },
          { id: 'messages', label: '消息', badge: unread, icon: ICONS.messages },
          { id: 'profile', label: '我的', icon: ICONS.profile }
        ];

    mobileNav.innerHTML = mobileList.map((m) => `
      <button type="button" class="ub-mobile-btn ${state.view === m.id ? 'active' : ''}" data-nav="${m.id}">
        ${m.icon}
        <span>${esc(m.label)}</span>
        ${m.badge ? '<span class="ub-mobile-dot"></span>' : ''}
      </button>
    `).join('');
    if (window.LiquidGlass) requestAnimationFrame(() => window.LiquidGlass.decorate(mobileNav));
  }

  // Account pill across all client shells
  const avatar = $('#accountAvatar');
  const label = $('#accountLabel');
  if (avatar && label) {
    if (u) {
      avatar.textContent = (u.nickname || '同').slice(0, 1);
      label.textContent = u.nickname;
    } else {
      avatar.textContent = '登';
      label.textContent = '登录';
    }
  }
}

async function navigate(view, opts = {}) {
  // Enforce portal boundary strictly
  if (PORTAL === 'client' && view === 'admin') view = 'market';
  if (PORTAL === 'admin') view = 'admin';

  state.view = view;
  if (view !== 'publish') state.editingProduct = null;
  renderChrome();

  try {
    if (PORTAL === 'admin') await renderAdminPortal();
    else if (view === 'market') await renderMarketView();
    else if (view === 'publish') await renderPublishView(opts.editProduct || null);
    else if (view === 'wants') await renderWantsView();
    else if (view === 'messages') await renderMessagesView(opts.conversationId || state.activeConvId);
    else if (view === 'orders') await renderOrdersView();
    else if (view === 'profile') await renderProfileView(opts.tab || state.profileTab);
  } catch (err) {
    showToast(err.message || '加载失败');
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/* =========================================================================
   CLIENT VIEW 1: Marketplace
   ========================================================================= */
async function fetchProducts() {
  const qs = new URLSearchParams();
  const f = state.filters;
  if (f.q) qs.set('q', f.q);
  if (f.category) qs.set('category', f.category);
  if (f.condition) qs.set('condition', f.condition);
  if (f.campusLocation) qs.set('campusLocation', f.campusLocation);
  if (f.minPrice !== '') qs.set('minPrice', f.minPrice);
  if (f.maxPrice !== '') qs.set('maxPrice', f.maxPrice);
  if (f.sort) qs.set('sort', f.sort);
  if (f.status) qs.set('status', f.status);
  if (f.favoritesOnly) qs.set('favoritesOnly', '1');
  state.products = (await api('GET', `/api/products?${qs.toString()}`)).items;
}

async function renderMarketView() {
  const locs = state.meta?.campusLocations || CAMPUS_LOCATIONS;
  const stats = state.meta?.stats || { activeProducts: 0, verifiedUsers: 0, completedOrders: 0, activeWants: 0 };
  const activeLocObj = locs.find((l) => l.name === (state.filters.campusLocation || state.selectedMapLocation)) || locs[0];

  $('#appMain').innerHTML = `
    <section class="ub-hero">
      <div class="ub-container ub-hero-grid">
        <div>
          <div class="ub-eyebrow lg-surface">
            <span class="ub-eyebrow-dot"></span>
            <span>本校实名师生专享 · 零手续费校内面交</span>
          </div>
          <h1 class="ub-hero-title">校园闲置，<br>安全直达下一位主人</h1>
          <p class="ub-hero-sub">学号实名核验身份，下单自动锁单防抢拍，站内沟通确认成色，完成面交后双方信用互评。</p>

          <div class="ub-connected-box">
            <div class="ub-connected-line" aria-hidden="true"></div>
            <div class="ub-connected-row">
              <span class="ub-marker-dot" aria-hidden="true"></span>
              <input id="heroSearchQ" class="ub-input" type="search" aria-label="搜索商品关键词"
                placeholder="想找什么？教材、机械键盘、降噪耳机、山地车..." value="${esc(state.filters.q)}">
            </div>
            <div class="ub-connected-row">
              <span class="ub-marker-square" aria-hidden="true"></span>
              <select id="heroLocation" class="ub-select" aria-label="选择校内面交地点">
                <option value="">全部校内面交点（6处安全推荐点）</option>
                ${locs.map((l) => `<option value="${esc(l.name)}" ${state.filters.campusLocation === l.name ? 'selected' : ''}>${esc(l.name)} · ${esc(l.zone)}（${l.activeCount ?? 0}件在售）</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="ub-hero-filters-row">
            <select id="heroCategory" class="ub-select" aria-label="商品分类">
              <option value="">全部分类</option>
              ${CATEGORIES.map((c) => `<option value="${esc(c)}" ${state.filters.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
            <select id="heroCondition" class="ub-select" aria-label="商品成色">
              <option value="">全部成色</option>
              ${CONDITIONS.map((c) => `<option value="${esc(c)}" ${state.filters.condition === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
            <input id="heroMinPrice" class="ub-input" type="number" min="0" step="1" aria-label="最低价格" placeholder="最低 ¥" value="${esc(state.filters.minPrice)}">
            <input id="heroMaxPrice" class="ub-input" type="number" min="0" step="1" aria-label="最高价格" placeholder="最高 ¥" value="${esc(state.filters.maxPrice)}">
          </div>

          <div class="ub-hero-cta">
            <button type="button" class="ub-btn ub-btn-primary" id="btnHeroSearch">查看闲置好物</button>
            <button type="button" class="ub-underline-link" data-nav="publish">发布我的闲置 →</button>
            <button type="button" class="ub-underline-link" data-nav="wants">去发求购需求</button>
          </div>
        </div>

        <div class="ub-map-card" aria-label="校内安全面交地图">
          <div class="ub-map-top-badge lg-surface lg-dark" data-glass-tone="dark">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            校内安全面交热力点
          </div>
          <svg class="ub-map-svg" viewBox="0 0 600 450" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <rect width="600" height="450" fill="#EFF1F6"/>
            <rect x="210" y="125" width="160" height="105" rx="18" fill="#DFF0E4"/>
            <rect x="430" y="210" width="125" height="130" rx="16" fill="#DFF0E4"/>
            <rect x="92" y="85" width="84" height="58" rx="8" fill="#E0E3EC"/>
            <rect x="242" y="148" width="96" height="58" rx="8" fill="#D8DCE6"/>
            <rect x="415" y="70" width="120" height="62" rx="8" fill="#E0E3EC"/>
            <rect x="108" y="248" width="94" height="60" rx="8" fill="#E0E3EC"/>
            <rect x="270" y="270" width="108" height="64" rx="8" fill="#D8DCE6"/>
            <rect x="450" y="242" width="86" height="68" rx="10" fill="#D8DCE6"/>
            <path d="M0 170 H600 M0 325 H600 M195 0 V450 M395 0 V450" stroke="#FFFFFF" stroke-width="14"/>
            <path d="M70 0 V450 M530 0 V450 M0 62 H600" stroke="#FFFFFF" stroke-width="7"/>
            <path d="M144 126 Q210 155 276 153 T318 297" fill="none" stroke="#000000" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.32"/>
          </svg>
          ${locs.map((loc) => `
            <button type="button"
              class="ub-map-pin lg-surface ${state.filters.campusLocation === loc.name ? 'active' : ''}"
              style="left:${loc.x}%; top:${loc.y}%"
              data-map-loc="${esc(loc.name)}">
              <span>${esc(loc.name)}</span>
              <span class="ub-map-pin-count">${loc.activeCount ?? 0}</span>
            </button>
          `).join('')}

          <div class="ub-map-hud lg-surface" data-gl-shader="1">
            <div>
              <div class="ub-map-hud-title">${esc(activeLocObj.name)} · ${esc(activeLocObj.zone)}</div>
              <div class="ub-map-hud-sub">${esc(activeLocObj.tip)}</div>
            </div>
            ${state.filters.campusLocation
              ? `<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm ub-btn-pill" id="btnClearMapLoc">全校</button>`
              : `<span class="ub-tag ub-tag-active">点击定位筛选</span>`}
          </div>
        </div>
      </div>
    </section>

    <section class="ub-section ub-section-tight">
      <div class="ub-container">
        <div class="ub-section-head">
          <h2 class="ub-h2">快捷分类与服务</h2>
          <span class="ub-muted">按高频校园场景一键筛选</span>
        </div>
        <div class="ub-suggestions-grid">
          ${[
            { key: '教材书籍', title: '教材书籍', desc: '课程教材、考研与期末真题，图书馆即取', cta: '筛选教材', type: 'cat' },
            { key: '数码电子', title: '数码电子', desc: '键盘、耳机、阅读器与外设，信息楼验机', cta: '筛选数码', type: 'cat' },
            { key: '生活用品', title: '宿舍好物', desc: '护眼台灯、折叠书桌与寝室实用小物', cta: '筛选生活', type: 'cat' },
            { key: '体育器材', title: '体育器材', desc: '球拍、单车与运动装备，体育馆试手交接', cta: '筛选运动', type: 'cat' },
            { key: '求购匹配', title: '求购广场', desc: '发布预算需求，让拥有闲置的同学主动联系你', cta: '进入求购', type: 'nav', target: 'wants' },
            { key: '校园认证', title: '学号实名认证', desc: '学号加密唯一绑定且对外脱敏，保障面交可信', cta: '我的认证', type: 'nav', target: 'profile' }
          ].map((s) => `
            <button type="button" class="ub-suggestion-card ${s.type === 'cat' && state.filters.category === s.key ? 'active' : ''}"
              ${s.type === 'cat' ? `data-quick-cat="${esc(s.key)}"` : `data-nav="${esc(s.target)}"`}>
              <div class="ub-suggestion-body">
                <div class="ub-suggestion-title">${esc(s.title)}</div>
                <div class="ub-suggestion-desc">${esc(s.desc)}</div>
                <span class="ub-suggestion-pill">${esc(s.cta)}</span>
              </div>
              <div class="ub-suggestion-art">${renderSuggestionIcon(s.key)}</div>
            </button>
          `).join('')}
        </div>
      </div>
    </section>

    <section class="ub-section ub-section-tight" id="marketFeed">
      <div class="ub-container">
        <div class="ub-toolbar">
          <div class="ub-chip-row">
            <h2 class="ub-h2" style="margin-right:10px">校内闲置</h2>
            <button type="button" class="ub-chip ${state.filters.status === 'active' ? 'active' : ''}" id="chipActiveOnly">仅看在售</button>
            <button type="button" class="ub-chip ${state.filters.favoritesOnly ? 'active' : ''}" id="chipFavOnly">我的收藏</button>
            <button type="button" class="ub-chip" id="chipClearAll" style="display:none">清空筛选 ×</button>
          </div>
          <div class="ub-actions">
            <span class="ub-muted" id="productCountLabel" style="font-size:13px">加载中...</span>
            <select id="sortSelect" class="ub-select lg-select-sm" style="width:168px" aria-label="排序方式">
              <option value="newest" ${state.filters.sort === 'newest' ? 'selected' : ''}>综合 / 最新发布</option>
              <option value="price_asc" ${state.filters.sort === 'price_asc' ? 'selected' : ''}>价格从低到高</option>
              <option value="price_desc" ${state.filters.sort === 'price_desc' ? 'selected' : ''}>价格从高到低</option>
              <option value="popular" ${state.filters.sort === 'popular' ? 'selected' : ''}>浏览热度最高</option>
            </select>
          </div>
        </div>
        <div id="productGridWrap"></div>
      </div>
    </section>

    <section class="ub-dark-band">
      <div class="ub-container ub-dark-grid">
        <div>
          <h2 class="ub-dark-title">把宿舍闲置变成零花钱，<br>让每次校内面交省心靠谱</h2>
          <p class="ub-dark-sub">
            无需在杂乱群聊里反复刷屏。拍照发布清晰成色，买家下单自动锁单保护成交价，校内面交验货更安心。
          </p>
          <div class="ub-actions">
            <button type="button" class="ub-btn ub-btn-white" data-nav="publish">立即发布闲置</button>
            <button type="button" class="ub-btn ub-btn-ghost" style="color:#fff;border-color:rgba(255,255,255,0.28);background:rgba(255,255,255,0.08)" data-nav="wants">去逛求购广场</button>
          </div>
        </div>
        <div class="ub-dark-stats">
          <div class="ub-dark-stat-card lg-surface lg-dark" data-glass-tone="dark" data-gl-shader="1">
            <div class="ub-dark-stat-val">${stats.activeProducts}</div>
            <div class="ub-dark-stat-label">当前在售校内闲置</div>
          </div>
          <div class="ub-dark-stat-card lg-surface lg-dark" data-glass-tone="dark" data-gl-shader="1">
            <div class="ub-dark-stat-val">${stats.verifiedUsers}</div>
            <div class="ub-dark-stat-label">已实名认证在校师生</div>
          </div>
          <div class="ub-dark-stat-card lg-surface lg-dark" data-glass-tone="dark" data-gl-shader="1">
            <div class="ub-dark-stat-val">${stats.completedOrders}</div>
            <div class="ub-dark-stat-label">已完成校内面交订单</div>
          </div>
          <div class="ub-dark-stat-card lg-surface lg-dark" data-glass-tone="dark" data-gl-shader="1">
            <div class="ub-dark-stat-val">${stats.activeWants}</div>
            <div class="ub-dark-stat-label">活跃求购需求等待匹配</div>
          </div>
        </div>
      </div>
    </section>
  `;

  bindMarketControls();
  if (window.LiquidGlass) window.LiquidGlass.refreshAll($('#appMain'));
  await reloadProductGrid();
}

function bindMarketControls() {
  const syncAndLoad = async () => {
    state.filters.q = $('#heroSearchQ').value;
    state.filters.campusLocation = $('#heroLocation').value;
    state.filters.category = $('#heroCategory').value;
    state.filters.condition = $('#heroCondition').value;
    state.filters.minPrice = $('#heroMinPrice').value;
    state.filters.maxPrice = $('#heroMaxPrice').value;
    state.filters.sort = $('#sortSelect').value;
    await reloadProductGrid();
  };
  let debounce = null;
  const debouncedSync = () => { clearTimeout(debounce); debounce = setTimeout(syncAndLoad, 160); };

  $('#heroSearchQ').addEventListener('input', debouncedSync);
  $('#heroMinPrice').addEventListener('input', debouncedSync);
  $('#heroMaxPrice').addEventListener('input', debouncedSync);
  $('#heroCategory').addEventListener('change', syncAndLoad);
  $('#heroCondition').addEventListener('change', syncAndLoad);
  $('#sortSelect').addEventListener('change', syncAndLoad);
  $('#heroLocation').addEventListener('change', async () => {
    state.filters.campusLocation = $('#heroLocation').value;
    if (state.filters.campusLocation) state.selectedMapLocation = state.filters.campusLocation;
    await renderMarketView();
  });
  $('#btnHeroSearch').addEventListener('click', async () => {
    await syncAndLoad();
    $('#marketFeed')?.scrollIntoView({ behavior: 'smooth' });
  });
  $$('[data-map-loc]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const loc = btn.dataset.mapLoc;
      state.selectedMapLocation = loc;
      state.filters.campusLocation = state.filters.campusLocation === loc ? '' : loc;
      await renderMarketView();
    });
  });
  $('#btnClearMapLoc')?.addEventListener('click', async () => { state.filters.campusLocation = ''; await renderMarketView(); });
  $$('[data-quick-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const c = btn.dataset.quickCat;
      state.filters.category = state.filters.category === c ? '' : c;
      await renderMarketView();
      $('#marketFeed')?.scrollIntoView({ behavior: 'smooth' });
    });
  });
  $('#chipActiveOnly')?.addEventListener('click', async () => { state.filters.status = state.filters.status === 'active' ? '' : 'active'; await renderMarketView(); });
  $('#chipFavOnly')?.addEventListener('click', async () => {
    if (!state.user) { showToast('请先登录查看收藏'); openAuthModal(); return; }
    state.filters.favoritesOnly = !state.filters.favoritesOnly;
    await renderMarketView();
  });
  $('#chipClearAll')?.addEventListener('click', async () => {
    state.filters = { q: '', category: '', condition: '', campusLocation: '', minPrice: '', maxPrice: '', sort: 'newest', status: '', favoritesOnly: false };
    await renderMarketView();
  });
}

async function reloadProductGrid() {
  const wrap = $('#productGridWrap');
  const countEl = $('#productCountLabel');
  if (!wrap) return;
  const f = state.filters;
  const hasFilter = Boolean(f.q || f.category || f.condition || f.campusLocation || f.minPrice !== '' || f.maxPrice !== '' || f.status || f.favoritesOnly);
  const clearBtn = $('#chipClearAll');
  if (clearBtn) clearBtn.style.display = hasFilter ? '' : 'none';

  try { await fetchProducts(); } catch (err) {
    wrap.innerHTML = `<div class="ub-error-box">${esc(err.message)}</div>`;
    countEl.textContent = '';
    return;
  }
  const list = state.products;
  countEl.textContent = `共找到 ${list.length} 件商品`;
  if (!list.length) {
    wrap.innerHTML = `
      <div class="ub-empty">
        <h3>没有符合条件的闲置商品</h3>
        <p>试试调整筛选条件，或前往求购广场发布你的需求。</p>
        <div class="ub-actions" style="justify-content:center;margin-top:14px">
          <button type="button" class="ub-btn ub-btn-secondary" id="btnResetFiltersEmpty">重置筛选</button>
          <button type="button" class="ub-btn ub-btn-primary" data-nav="wants">去发求购</button>
        </div>
      </div>`;
    $('#btnResetFiltersEmpty')?.addEventListener('click', async () => {
      state.filters = { q: '', category: '', condition: '', campusLocation: '', minPrice: '', maxPrice: '', sort: 'newest', status: '', favoritesOnly: false };
      await renderMarketView();
    });
    return;
  }
  wrap.innerHTML = `<div class="ub-product-grid">${list.map((p) => renderProductCardHtml(p)).join('')}</div>`;
  if (window.LiquidGlass) window.LiquidGlass.refreshAll(wrap);
}

function renderProductCardHtml(p) {
  const seller = p.seller || { nickname: '校内卖家', credit: { label: '暂无评价' } };
  return `
    <article class="ub-card" data-product-card="${esc(p.id)}">
      <div class="ub-card-media" data-open-product="${esc(p.id)}">
        ${renderProductThumb(p)}
        <span class="ub-tag ub-tag-${esc(p.status)} ub-card-status-float">${esc(STATUS_LABELS[p.status] || p.status)}</span>
        <button type="button" class="ub-card-fav-btn lg-surface ${p.favorited ? 'active' : ''}" data-fav-id="${esc(p.id)}" aria-label="${p.favorited ? '取消收藏' : '收藏商品'}">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="${p.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
        ${p.images?.length > 1 ? `<span class="ub-card-photo-count">${p.images.length} 张实拍</span>` : ''}
      </div>
      <div class="ub-card-body">
        <div class="ub-card-meta-row">
          <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="ub-tag">${esc(p.category)}</span><span class="ub-tag">${esc(p.condition)}</span></div>
          <span class="ub-muted" style="font-size:12px">${p.views || 0} 浏览</span>
        </div>
        <h3 class="ub-card-title" data-open-product="${esc(p.id)}">${esc(p.title)}</h3>
        <div class="ub-price-line">
          <span class="ub-price">¥${fmtMoney(p.priceCents)}</span>
          ${p.originalPriceCents > p.priceCents ? `<span class="ub-price-orig">原价 ¥${fmtMoney(p.originalPriceCents)}</span>` : ''}
        </div>
        <div class="ub-card-loc">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span>${esc(p.campusLocation)}</span>
        </div>
        <div class="ub-card-foot">
          <div class="ub-seller-mini">
            <span class="ub-avatar-sm">${esc(seller.nickname.slice(0, 1))}</span>
            <div style="min-width:0">
              <div class="ub-seller-name">${esc(seller.nickname)} ${seller.verified ? '<span style="color:#05944F" title="已实名认证">✓</span>' : ''}</div>
              <div class="ub-seller-credit">${esc(seller.credit?.label || '暂无评价')}</div>
            </div>
          </div>
          <button type="button" class="ub-btn ub-btn-primary ub-btn-sm ub-btn-pill" data-open-product="${esc(p.id)}">查看</button>
        </div>
      </div>
    </article>`;
}

/* =========================================================================
   Product Detail Modal + Checkout + Report
   ========================================================================= */
async function openProductDetail(productId) {
  let data;
  try { data = await api('GET', `/api/products/${encodeURIComponent(productId)}`); } catch (err) { showToast(err.message); return; }
  const p = data.product;
  const seller = p.seller;
  const isOwner = state.user && state.user.id === p.sellerId;
  const images = p.images || [];

  openModal(p.title, `
    <div class="ub-gallery-main" id="detailMainMedia">
      ${images.length ? `<img src="${esc(images[0])}" alt="${esc(p.title)}">` : renderProductVisual(p.visualKey)}
    </div>
    ${images.length > 1 ? `<div class="ub-gallery-strip">${images.map((src, idx) => `<button type="button" class="ub-gallery-thumb ${idx === 0 ? 'active' : ''}" data-gallery-idx="${idx}"><img src="${esc(src)}" alt="商品图${idx + 1}"></button>`).join('')}</div>` : ''}
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">
      <div class="ub-price-line" style="margin:0">
        <span class="ub-price" style="font-size:28px">¥${fmtMoney(p.priceCents)}</span>
        ${p.originalPriceCents > p.priceCents ? `<span class="ub-price-orig">原价 ¥${fmtMoney(p.originalPriceCents)}</span>` : ''}
      </div>
      <div class="ub-actions">
        <span class="ub-tag ub-tag-${esc(p.status)}">${esc(STATUS_LABELS[p.status])}</span>
        <span class="ub-tag">${esc(p.category)}</span>
        <span class="ub-tag">${esc(p.condition)}</span>
      </div>
    </div>
    <p style="margin:0 0 16px;white-space:pre-wrap;color:#222">${esc(p.description)}</p>
    <div class="ub-panel-gray" style="margin-bottom:14px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div class="ub-seller-mini">
          <span class="ub-avatar-sm" style="width:36px;height:36px;font-size:15px">${esc(seller.nickname.slice(0, 1))}</span>
          <div>
            <div style="font-weight:700">${esc(seller.nickname)} ${seller.verified ? `<span class="ub-tag ub-tag-active" style="margin-left:6px">已实名 · ${esc(seller.studentMasked || '本校')}</span>` : ''}</div>
            <div class="ub-muted" style="font-size:13px">${esc(seller.department || '本校师生')} · 信用：<strong>${esc(seller.credit?.label || '暂无评价')}</strong></div>
          </div>
        </div>
        <div class="ub-muted" style="font-size:13px">建议面交：<strong>${esc(p.campusLocation)}</strong></div>
      </div>
    </div>
    <div class="ub-info-banner">
      <strong>校内面交保障：</strong>下单后自动为您锁定商品与当前成交价（¥${fmtMoney(p.priceCents)}）；平台不托管资金，请通过站内信约定校内公共区域当面验货付款。
    </div>
    ${!isOwner && p.status === 'active' ? `
      <form id="quickOrderForm" style="margin-top:16px;padding-top:14px;border-top:1px solid #eeeeee">
        <div class="ub-form-row-2">
          <div class="ub-field">
            <label for="orderMeetup">约定校内面交地点</label>
            <select id="orderMeetup" name="meetupLocation" class="ub-select">
              ${CAMPUS_LOCATIONS.map((l) => `<option value="${esc(l.name)}" ${l.name === p.campusLocation ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
            </select>
          </div>
          <div class="ub-field">
            <label for="orderNote">给卖家的留言（选填）</label>
            <input id="orderNote" name="buyerNote" class="ub-input" maxlength="200" placeholder="例如：明天中午12点半方便面交">
          </div>
        </div>
        <div class="ub-actions">
          <button type="submit" class="ub-btn ub-btn-primary">立即下单（¥${fmtMoney(p.priceCents)}）</button>
          <button type="button" class="ub-btn ub-btn-secondary" id="btnDetailContact">联系卖家</button>
          <button type="button" class="ub-btn ub-btn-ghost" id="btnDetailReport">举报</button>
        </div>
      </form>
    ` : `
      <div class="ub-actions" style="margin-top:16px">
        ${isOwner ? (
          p.status === 'active'
            ? `<button type="button" class="ub-btn ub-btn-primary" id="btnDetailEdit">编辑商品</button><button type="button" class="ub-btn ub-btn-danger" id="btnDetailHide">下架商品</button>`
            : p.status === 'hidden'
              ? `<button type="button" class="ub-btn ub-btn-primary" id="btnDetailRelist">重新上架</button>`
              : `<span class="ub-muted">当前状态（${esc(STATUS_LABELS[p.status])}）不可编辑</span>`
        ) : `
          <button type="button" class="ub-btn ub-btn-primary" disabled>${esc(STATUS_LABELS[p.status])} · 暂不可下单</button>
          <button type="button" class="ub-btn ub-btn-secondary" id="btnDetailContact">联系卖家</button>
          <button type="button" class="ub-btn ub-btn-ghost" id="btnDetailReport">举报</button>
        `}
      </div>
    `}
  `);

  $$('[data-gallery-idx]', $('#ubModal')).forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.galleryIdx);
      $$('[data-gallery-idx]', $('#ubModal')).forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      $('#detailMainMedia').innerHTML = `<img src="${esc(images[idx])}" alt="${esc(p.title)}">`;
    });
  });

  $('#quickOrderForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('POST', '/api/orders', { productId: p.id, meetupLocation: fd.get('meetupLocation'), buyerNote: fd.get('buyerNote') }, { 'Idempotency-Key': genId('idem') });
      closeModal(); await refreshMeta();
      showToast('下单成功，已通知卖家确认');
      await navigate('orders');
    } catch (err) { showToast(err.message); }
  });
  $('#btnDetailContact')?.addEventListener('click', () => startConversation('product', p.id));
  $('#btnDetailReport')?.addEventListener('click', () => openReportModal('product', p.id, p.title));
  $('#btnDetailEdit')?.addEventListener('click', async () => { closeModal(); await navigate('publish', { editProduct: p }); });
  $('#btnDetailHide')?.addEventListener('click', async () => {
    try { await api('PATCH', `/api/products/${encodeURIComponent(p.id)}`, { status: 'hidden' }); closeModal(); await refreshMeta(); showToast('商品已下架'); await navigate(state.view); } catch (err) { showToast(err.message); }
  });
  $('#btnDetailRelist')?.addEventListener('click', async () => {
    try { await api('PATCH', `/api/products/${encodeURIComponent(p.id)}`, { status: 'active' }); closeModal(); await refreshMeta(); showToast('商品已重新上架'); await navigate(state.view); } catch (err) { showToast(err.message); }
  });
}

/* =========================================================================
   CLIENT VIEW 2: Publish / Edit Listing
   ========================================================================= */
async function renderPublishView(editProduct = null) {
  state.editingProduct = editProduct;
  state.publishDraftImages = editProduct ? [...(editProduct.images || [])] : [];
  state.publishDraftVisual = editProduct ? (editProduct.visualKey || 'box') : 'book-ds';
  const p = editProduct;

  $('#appMain').innerHTML = `
    <section class="ub-section">
      <div class="ub-container">
        <div class="ub-section-head">
          <div>
            <h1 class="ub-h2">${p ? '编辑闲置商品' : '发布校园闲置'}</h1>
            <p class="ub-muted" style="margin:6px 0 0">填写成色、价格与校内面交点，支持上传最多 6 张实物照片（单张 ≤ 5MB）。</p>
          </div>
          ${p ? `<button type="button" class="ub-btn ub-btn-secondary" data-nav="market">取消编辑</button>` : ''}
        </div>
        ${state.user && !state.user.verified ? `
          <div class="ub-alert-banner">
            您尚未完成校园学号实名认证，请先前往 <button type="button" class="ub-underline-link" style="font-size:13px" data-nav="profile">个人中心绑定学号</button> 后再发布商品。
          </div>` : ''}
        <div class="ub-publish-grid">
          <div class="ub-panel">
            <form id="publishForm">
              <div class="ub-field">
                <label for="pubTitle">商品标题（2–50字）</label>
                <input id="pubTitle" name="title" class="ub-input" required minlength="2" maxlength="50" placeholder="例如：计算机网络自顶向下方法 原版九成新" value="${esc(p?.title || '')}">
              </div>
              <div class="ub-form-row-2">
                <div class="ub-field">
                  <label for="pubCat">商品分类</label>
                  <select id="pubCat" name="category" class="ub-select">
                    ${CATEGORIES.map((c) => `<option value="${esc(c)}" ${p?.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                  </select>
                </div>
                <div class="ub-field">
                  <label for="pubCond">商品成色</label>
                  <select id="pubCond" name="condition" class="ub-select">
                    ${CONDITIONS.map((c) => `<option value="${esc(c)}" ${p?.condition === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="ub-form-row-2">
                <div class="ub-field">
                  <label for="pubPrice">出售价格（元）</label>
                  <input id="pubPrice" name="price" class="ub-input" type="number" min="0" max="99999" step="0.01" required placeholder="28.00" value="${p ? fmtMoney(p.priceCents) : ''}">
                </div>
                <div class="ub-field">
                  <label for="pubOrig">入手原价（元，选填）</label>
                  <input id="pubOrig" name="originalPrice" class="ub-input" type="number" min="0" max="99999" step="0.01" placeholder="59.00" value="${p?.originalPriceCents ? fmtMoney(p.originalPriceCents) : ''}">
                </div>
              </div>
              <div class="ub-form-row-2">
                <div class="ub-field">
                  <label for="pubLoc">推荐校内面交地点</label>
                  <select id="pubLoc" name="campusLocation" class="ub-select">
                    ${CAMPUS_LOCATIONS.map((l) => `<option value="${esc(l.name)}" ${p?.campusLocation === l.name ? 'selected' : ''}>${esc(l.name)}（${esc(l.zone)}）</option>`).join('')}
                  </select>
                </div>
                <div class="ub-field">
                  <label for="pubVisual">默认封面示意</label>
                  <select id="pubVisual" name="visualKey" class="ub-select">
                    ${VISUAL_PRESETS.map((v) => `<option value="${esc(v.key)}" ${state.publishDraftVisual === v.key ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="ub-field">
                <label>实物照片（最多 6 张 PNG / JPG / WebP）</label>
                <div class="ub-upload-zone" id="uploadDropZone">
                  <input type="file" id="pubFileInput" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
                  <div style="font-weight:600;margin-bottom:4px">点击选择照片，或拖拽上传</div>
                  <div class="ub-field-hint">支持清晰多图展示，提升校园成交效率</div>
                </div>
                <div class="ub-upload-thumbs" id="uploadThumbs"></div>
              </div>
              <div class="ub-field">
                <label for="pubDesc">成色与交付说明（10–1000字）</label>
                <textarea id="pubDesc" name="description" class="ub-textarea" required minlength="10" maxlength="1000" placeholder="请如实描述使用时长、配件情况及方便面交的时间段...">${esc(p?.description || '')}</textarea>
              </div>
              <div id="publishError" class="ub-error-box" style="display:none" role="alert"></div>
              <div class="ub-actions">
                <button type="submit" class="ub-btn ub-btn-primary">${p ? '保存修改' : '确认发布闲置'}</button>
                <button type="button" class="ub-btn ub-btn-secondary" data-nav="market">返回市场</button>
              </div>
            </form>
          </div>
          <div>
            <div class="ub-h3" style="margin-bottom:12px">实时卡片预览</div>
            <div id="publishPreviewCard"></div>
          </div>
        </div>
      </div>
    </section>
  `;

  const updatePreview = () => {
    const fake = {
      id: 'preview', title: $('#pubTitle').value.trim() || '商品标题实时预览',
      category: $('#pubCat').value, condition: $('#pubCond').value,
      priceCents: Math.round(Number($('#pubPrice').value || 0) * 100),
      originalPriceCents: Math.round(Number($('#pubOrig').value || 0) * 100),
      campusLocation: $('#pubLoc').value, visualKey: $('#pubVisual').value,
      images: state.publishDraftImages, status: 'active', views: 0, favorited: false,
      seller: state.user || { nickname: '我', verified: true, credit: { label: '暂无评价' } }
    };
    $('#publishPreviewCard').innerHTML = renderProductCardHtml(fake);
  };
  const renderThumbs = () => {
    $('#uploadThumbs').innerHTML = state.publishDraftImages.map((src, i) => `<div class="ub-thumb-item"><img src="${esc(src)}" alt="已上传${i + 1}"><button type="button" class="ub-thumb-del" data-del-img="${i}" aria-label="删除">×</button></div>`).join('');
    $$('[data-del-img]').forEach((b) => b.addEventListener('click', () => { state.publishDraftImages.splice(Number(b.dataset.delImg), 1); renderThumbs(); updatePreview(); }));
  };
  async function handleFiles(fileList) {
    for (const file of Array.from(fileList || [])) {
      if (state.publishDraftImages.length >= 6) { showToast('最多上传 6 张图片'); break; }
      if (file.size > 5 * 1024 * 1024) { showToast(`${file.name} 超过 5MB`); continue; }
      const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      try { const up = await api('POST', '/api/uploads', { filename: file.name, dataBase64: dataUrl }); state.publishDraftImages.push(up.url); renderThumbs(); updatePreview(); } catch (err) { showToast(err.message); }
    }
  }
  const dz = $('#uploadDropZone'); const fi = $('#pubFileInput');
  dz.addEventListener('click', () => fi.click());
  fi.addEventListener('change', () => { handleFiles(fi.files); fi.value = ''; });
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
  for (const id of ['pubTitle', 'pubCat', 'pubCond', 'pubPrice', 'pubOrig', 'pubLoc', 'pubVisual']) {
    $('#' + id).addEventListener('input', updatePreview);
    $('#' + id).addEventListener('change', updatePreview);
  }
  $('#publishForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('#publishError'); errBox.style.display = 'none';
    const fd = new FormData(e.target);
    const payload = {
      title: String(fd.get('title') || '').trim(), category: fd.get('category'), condition: fd.get('condition'),
      price: fd.get('price'), originalPrice: fd.get('originalPrice'), campusLocation: fd.get('campusLocation'),
      visualKey: fd.get('visualKey'), description: String(fd.get('description') || '').trim(), images: state.publishDraftImages
    };
    try {
      if (p) { await api('PATCH', `/api/products/${encodeURIComponent(p.id)}`, payload); showToast('商品信息已更新'); }
      else { await api('POST', '/api/products', payload); showToast('闲置商品已发布上线'); }
      await refreshMeta(); await navigate('market');
    } catch (err) { errBox.textContent = err.message; errBox.style.display = 'block'; }
  });
  renderThumbs(); updatePreview();
  if (window.LiquidGlass) window.LiquidGlass.refreshAll($('#appMain'));
}

/* =========================================================================
   CLIENT VIEW 3: Wants Square
   ========================================================================= */
async function renderWantsView() {
  const qs = new URLSearchParams();
  if (state.wantFilters.q) qs.set('q', state.wantFilters.q);
  if (state.wantFilters.category) qs.set('category', state.wantFilters.category);
  if (state.wantFilters.status) qs.set('status', state.wantFilters.status);
  state.wants = (await api('GET', `/api/wants?${qs.toString()}`)).wants;

  $('#appMain').innerHTML = `
    <section class="ub-section">
      <div class="ub-container">
        <div class="ub-section-head">
          <div>
            <h1 class="ub-h2">求购广场</h1>
            <p class="ub-muted" style="margin:6px 0 0">发布预算与期望条件，拥有闲置的同学可直接站内联系并推荐商品。</p>
          </div>
          <button type="button" class="ub-btn ub-btn-primary" id="btnNewWant">+ 发布求购</button>
        </div>
        <div class="ub-panel-gray ub-want-filters" style="margin-bottom:20px;display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px">
          <input id="wantQ" class="ub-input" placeholder="搜索求购标题或说明..." value="${esc(state.wantFilters.q)}">
          <select id="wantCat" class="ub-select"><option value="">全部分类</option>${CATEGORIES.map((c) => `<option value="${esc(c)}" ${state.wantFilters.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <select id="wantStat" class="ub-select"><option value="">全部状态</option><option value="active" ${state.wantFilters.status === 'active' ? 'selected' : ''}>仅看有效求购</option><option value="closed" ${state.wantFilters.status === 'closed' ? 'selected' : ''}>已关闭</option></select>
        </div>
        <div id="wantsListWrap"></div>
      </div>
    </section>
  `;

  const paintWants = () => {
    const wrap = $('#wantsListWrap');
    if (!state.wants.length) { wrap.innerHTML = `<div class="ub-empty"><h3>暂无匹配的求购需求</h3><p>点击右上角发布一条校园求购吧。</p></div>`; return; }
    wrap.innerHTML = `<div class="ub-want-grid">${state.wants.map((w) => {
      const isMine = state.user && state.user.id === w.ownerId;
      return `
        <article class="ub-want-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="ub-tag ub-tag-${esc(w.status)}">${w.status === 'active' ? '有效求购' : '已关闭'}</span><span class="ub-tag">${esc(w.category)}</span><span class="ub-tag">${esc(w.campusLocation)}</span></div>
            <span class="ub-muted" style="font-size:12px">${fmtTime(w.createdAt)}</span>
          </div>
          <h3 class="ub-h3" style="margin:4px 0">${esc(w.title)}</h3>
          <div class="ub-price-line" style="margin:0"><span class="ub-muted" style="font-size:13px">最高预算</span><span class="ub-price" style="font-size:22px">¥${fmtMoney(w.budgetCents)}</span></div>
          <p style="margin:0;color:#444;font-size:14px">${esc(w.description)}</p>
          <div class="ub-card-foot" style="margin-top:8px">
            <div class="ub-seller-mini">
              <span class="ub-avatar-sm">${esc((w.owner?.nickname || '同').slice(0, 1))}</span>
              <div><div class="ub-seller-name">${esc(w.owner?.nickname || '校内同学')}</div><div class="ub-seller-credit">${esc(w.owner?.credit?.label || '暂无评价')}</div></div>
            </div>
            <div class="ub-actions">
              ${isMine
                ? (w.status === 'active' ? `<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-close-want="${esc(w.id)}">关闭求购</button>` : `<span class="ub-muted" style="font-size:12px">已停止联系</span>`)
                : `<button type="button" class="ub-btn ub-btn-primary ub-btn-sm" data-contact-want="${esc(w.id)}" ${w.status !== 'active' ? 'disabled' : ''}>我有闲置 · 联系TA</button>`}
            </div>
          </div>
        </article>`;
    }).join('')}</div>`;
  };
  paintWants();
  if (window.LiquidGlass) window.LiquidGlass.refreshAll($('#appMain'));

  const reloadWants = async () => {
    state.wantFilters.q = $('#wantQ').value;
    state.wantFilters.category = $('#wantCat').value;
    state.wantFilters.status = $('#wantStat').value;
    const nqs = new URLSearchParams();
    if (state.wantFilters.q) nqs.set('q', state.wantFilters.q);
    if (state.wantFilters.category) nqs.set('category', state.wantFilters.category);
    if (state.wantFilters.status) nqs.set('status', state.wantFilters.status);
    state.wants = (await api('GET', `/api/wants?${nqs.toString()}`)).wants;
    paintWants();
  };
  $('#wantQ').addEventListener('input', reloadWants);
  $('#wantCat').addEventListener('change', reloadWants);
  $('#wantStat').addEventListener('change', reloadWants);
  $('#btnNewWant').addEventListener('click', () => {
    openModal('发布求购需求', `
      <form id="newWantForm">
        <div class="ub-field"><label>求购标题（2–50字）</label><input name="title" class="ub-input" required minlength="2" maxlength="50" placeholder="例如：求购微积分教材或科学计算器"></div>
        <div class="ub-form-row-2">
          <div class="ub-field"><label>所属分类</label><select name="category" class="ub-select">${CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
          <div class="ub-field"><label>最高预算（元）</label><input name="budget" class="ub-input" type="number" min="0" step="0.01" required placeholder="40.00"></div>
        </div>
        <div class="ub-field"><label>期望面交地点</label><select name="campusLocation" class="ub-select">${CAMPUS_LOCATIONS.map((l) => `<option>${esc(l.name)}</option>`).join('')}</select></div>
        <div class="ub-field"><label>详细需求说明（10–1000字）</label><textarea name="description" class="ub-textarea" required minlength="10" maxlength="1000" placeholder="请说明对版本、成色及面交时间的期望..."></textarea></div>
        <div id="wantFormErr" class="ub-error-box" style="display:none"></div>
        <button type="submit" class="ub-btn ub-btn-primary">立即发布求购</button>
      </form>
    `);
    $('#newWantForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await api('POST', '/api/wants', Object.fromEntries(new FormData(e.target))); closeModal(); await refreshMeta(); showToast('求购信息已发布'); await renderWantsView(); }
      catch (err) { $('#wantFormErr').textContent = err.message; $('#wantFormErr').style.display = 'block'; }
    });
  });
}

/* =========================================================================
   CLIENT VIEW 4: Messages Split Inbox
   ========================================================================= */
async function startConversation(contextType, contextId, peerId = null) {
  try {
    const res = await api('POST', '/api/conversations', { contextType, contextId, peerId });
    closeModal();
    await navigate('messages', { conversationId: res.conversationId });
  } catch (err) { showToast(err.message); }
}

async function renderMessagesView(selectId = null) {
  if (!state.user) {
    $('#appMain').innerHTML = `<section class="ub-section"><div class="ub-container"><div class="ub-empty"><h3>请先登录查看站内消息</h3><button type="button" class="ub-btn ub-btn-primary" id="btnMsgLogin">前往登录</button></div></div></section>`;
    $('#btnMsgLogin')?.addEventListener('click', openAuthModal);
    return;
  }
  state.conversations = (await api('GET', '/api/conversations')).conversations;
  if (selectId && state.conversations.some((c) => c.id === selectId)) state.activeConvId = selectId;
  else if (!state.activeConvId || !state.conversations.some((c) => c.id === state.activeConvId)) state.activeConvId = state.conversations[0]?.id || null;

  let myActiveProducts = [];
  if (state.activeConvId) {
    const activeConv = state.conversations.find((c) => c.id === state.activeConvId);
    state.activeMessages = (await api('GET', `/api/conversations/${encodeURIComponent(state.activeConvId)}/messages`)).messages;
    await refreshMeta();
    if (activeConv?.contextType === 'want') {
      myActiveProducts = (await api('GET', `/api/products?sellerId=${encodeURIComponent(state.user.id)}&status=active`)).items;
    }
  } else state.activeMessages = [];

  const filteredConvs = state.conversations.filter((c) => state.convTypeFilter === 'all' || c.contextType === state.convTypeFilter);
  const currentConv = state.conversations.find((c) => c.id === state.activeConvId) || null;

  $('#appMain').innerHTML = `
    <section class="ub-section">
      <div class="ub-container">
        <div class="ub-section-head">
          <div>
            <h1 class="ub-h2">站内消息</h1>
            <p class="ub-muted" style="margin:6px 0 0">按具体商品或求购建立独立会话，仅交易双方可见。</p>
          </div>
          <button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" id="btnRefreshInbox">刷新消息</button>
        </div>
        <div class="ub-inbox">
          <div class="ub-inbox-list">
            <div class="ub-inbox-list-head">
              <div class="lg-segmented" role="tablist" aria-label="会话类型筛选">
                <button type="button" class="lg-seg-btn ${state.convTypeFilter === 'all' ? 'active' : ''}" data-conv-filter="all">全部 (${state.conversations.length})</button>
                <button type="button" class="lg-seg-btn ${state.convTypeFilter === 'product' ? 'active' : ''}" data-conv-filter="product">商品</button>
                <button type="button" class="lg-seg-btn ${state.convTypeFilter === 'want' ? 'active' : ''}" data-conv-filter="want">求购</button>
              </div>
            </div>
            <div class="ub-conv-items">
              ${filteredConvs.length ? filteredConvs.map((c) => `
                <button type="button" class="ub-conv-item ${c.id === state.activeConvId ? 'active' : ''}" data-select-conv="${esc(c.id)}">
                  <div style="min-width:0;flex:1">
                    <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px"><strong style="font-size:14px">${esc(c.otherUser?.nickname || '同学')}</strong><span class="ub-tag" style="padding:1px 7px;font-size:11px">${c.contextType === 'product' ? '商品' : '求购'}</span></div>
                    <div style="font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.context?.title || '')}</div>
                    <div class="ub-muted" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px">${esc(c.lastMessage?.body || '开始沟通吧...')}</div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
                    <span class="ub-muted" style="font-size:11px">${fmtTime(c.updatedAt)}</span>
                    ${c.unreadCount ? `<span class="ub-nav-badge">${c.unreadCount}</span>` : ''}
                  </div>
                </button>
              `).join('') : `<div style="padding:28px;text-align:center" class="ub-muted">暂无会话，去商品或求购页联系同学吧</div>`}
            </div>
          </div>
          <div class="ub-chat-pane">
            ${currentConv ? `
              <div class="ub-chat-head">
                <div>
                  <div style="display:flex;align-items:center;gap:8px"><strong style="font-size:16px">${esc(currentConv.otherUser?.nickname || '同学')}</strong><span class="ub-tag">${currentConv.contextType === 'product' ? '围绕商品' : '围绕求购'}</span>${currentConv.context ? `<span class="ub-tag ub-tag-${esc(currentConv.context.status)}">${esc(STATUS_LABELS[currentConv.context.status] || currentConv.context.status)}</span>` : ''}</div>
                  <div class="ub-muted" style="font-size:13px;margin-top:2px">${esc(currentConv.context?.title || '')} · ¥${fmtMoney(currentConv.context?.amountCents || 0)}</div>
                </div>
                ${currentConv.contextType === 'product' && currentConv.context ? `<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-open-product="${esc(currentConv.context.id)}">查看商品</button>` : ''}
              </div>
              <div class="ub-chat-stream" id="chatStream">
                ${state.activeMessages.length ? state.activeMessages.map((m) => `
                  <div class="ub-bubble-row ${m.senderId === state.user.id ? 'mine' : ''}">
                    <div class="ub-bubble">${esc(m.body)}</div>
                    ${m.attachedProduct ? `<div class="ub-attached-card"><div style="min-width:0"><div style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.attachedProduct.title)}</div><div style="font-size:13px;font-weight:700">¥${fmtMoney(m.attachedProduct.priceCents)}</div></div><button type="button" class="ub-btn ub-btn-primary ub-btn-sm" data-open-product="${esc(m.attachedProduct.id)}">查看</button></div>` : ''}
                    <div class="ub-bubble-meta">${esc(m.senderName)} · ${fmtTime(m.createdAt)}</div>
                  </div>
                `).join('') : `<div class="ub-empty" style="margin:auto">暂无聊天记录，发条消息问候一下吧。</div>`}
              </div>
              <div class="ub-chat-composer">
                ${currentConv.contextType === 'want' && currentConv.context?.status === 'closed'
                  ? `<div class="ub-alert-banner" style="margin:0">该求购已被发布者关闭，暂不能发送新消息。</div>`
                  : `<div class="ub-quick-replies">${QUICK_REPLIES.map((qr) => `<button type="button" class="ub-quick-pill" data-quick-reply="${esc(qr)}">${esc(qr)}</button>`).join('')}</div>
                     <form id="chatSendForm">
                       ${myActiveProducts.length ? `<div style="margin-bottom:8px"><select name="attachedProductId" class="ub-select"><option value="">（选填）顺便推荐我的一件在售闲置...</option>${myActiveProducts.map((mp) => `<option value="${esc(mp.id)}">推荐：${esc(mp.title)}（¥${fmtMoney(mp.priceCents)}）</option>`).join('')}</select></div>` : ''}
                       <div style="display:flex;gap:10px"><input id="chatInput" name="body" class="ub-input" required maxlength="500" placeholder="输入消息内容，按 Enter 发送..." autocomplete="off"><button type="submit" class="ub-btn ub-btn-primary">发送</button></div>
                     </form>`}
              </div>
            ` : `<div class="ub-empty" style="margin:auto"><h3>选择一个会话</h3><p>从左侧选择聊天，或前往闲置市场联系卖家。</p></div>`}
          </div>
        </div>
      </div>
    </section>
  `;
  const stream = $('#chatStream'); if (stream) stream.scrollTop = stream.scrollHeight;
  if (window.LiquidGlass) window.LiquidGlass.refreshAll($('#appMain'));
  $('#btnRefreshInbox')?.addEventListener('click', () => renderMessagesView(state.activeConvId));
  $$('[data-conv-filter]').forEach((b) => b.addEventListener('click', () => { state.convTypeFilter = b.dataset.convFilter; renderMessagesView(state.activeConvId); }));
  $$('[data-select-conv]').forEach((b) => b.addEventListener('click', () => renderMessagesView(b.dataset.selectConv)));
  $$('[data-quick-reply]').forEach((b) => b.addEventListener('click', () => { const inp = $('#chatInput'); if (inp) { inp.value = b.dataset.quickReply; inp.focus(); } }));
  $('#chatSendForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = String(fd.get('body') || '').trim();
    if (!body) return;
    try { await api('POST', `/api/conversations/${encodeURIComponent(state.activeConvId)}/messages`, { body, attachedProductId: fd.get('attachedProductId') || null }); await renderMessagesView(state.activeConvId); }
    catch (err) { showToast(err.message); }
  });
}

/* =========================================================================
   CLIENT VIEW 5: Orders
   ========================================================================= */
async function renderOrdersView() {
  if (!state.user) {
    $('#appMain').innerHTML = `<section class="ub-section"><div class="ub-container"><div class="ub-empty"><h3>请先登录查看我的订单</h3><button type="button" class="ub-btn ub-btn-primary" id="btnOrdLogin">前往登录</button></div></div></section>`;
    $('#btnOrdLogin')?.addEventListener('click', openAuthModal);
    return;
  }
  state.orders = (await api('GET', `/api/orders?role=${encodeURIComponent(state.orderRoleFilter)}`)).orders;

  $('#appMain').innerHTML = `
    <section class="ub-section">
      <div class="ub-container">
        <div class="ub-section-head">
          <div>
            <h1 class="ub-h2">交易订单</h1>
            <p class="ub-muted" style="margin:6px 0 0">全程追踪下单锁单、卖家确认、校内面交与双向信用互评。</p>
          </div>
          <div class="lg-segmented" role="tablist" aria-label="订单角色筛选">
            <button type="button" class="lg-seg-btn ${state.orderRoleFilter === 'all' ? 'active' : ''}" data-ord-role="all">全部订单</button>
            <button type="button" class="lg-seg-btn ${state.orderRoleFilter === 'buyer' ? 'active' : ''}" data-ord-role="buyer">我买到的</button>
            <button type="button" class="lg-seg-btn ${state.orderRoleFilter === 'seller' ? 'active' : ''}" data-ord-role="seller">我卖出的</button>
          </div>
        </div>
        ${state.orders.length ? state.orders.map((o) => renderOrderCardHtml(o)).join('') : `<div class="ub-empty"><h3>暂无交易订单</h3><p>去闲置市场挑选一件校园好物吧。</p><button type="button" class="ub-btn ub-btn-primary" style="margin-top:12px" data-nav="market">逛逛市场</button></div>`}
      </div>
    </section>
  `;
  $$('[data-ord-role]').forEach((b) => b.addEventListener('click', () => { state.orderRoleFilter = b.dataset.ordRole; renderOrdersView(); }));
  if (window.LiquidGlass) window.LiquidGlass.refreshAll($('#appMain'));
}

function renderOrderCardHtml(o) {
  const isBuyer = o.buyerId === state.user.id;
  const peer = isBuyer ? o.seller : o.buyer;
  const isCancelled = o.status === 'cancelled';
  const step1 = isCancelled ? 'cancelled' : 'done';
  const step2 = isCancelled ? 'cancelled' : o.status === 'pending' ? 'active' : 'done';
  const step3 = isCancelled ? '' : o.status === 'delivery' ? 'active' : o.status === 'completed' ? 'done' : '';
  const step4 = isCancelled ? '' : o.status === 'completed' ? 'done' : '';
  return `
    <article class="ub-order-card" data-order-id="${esc(o.id)}">
      <div class="ub-order-top">
        <div class="ub-order-product-row">
          <div class="ub-order-thumb">${o.productImages?.length ? `<img src="${esc(o.productImages[0])}" alt="${esc(o.titleSnapshot)}">` : renderProductVisual(o.productVisualKey)}</div>
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="ub-tag ub-tag-${esc(o.status)}">${esc(STATUS_LABELS[o.status])}</span>
              <span class="ub-tag">${isBuyer ? '我是买家' : '我是卖家'}</span>
              ${o.cancelRequested ? `<span class="ub-tag ub-tag-reserved">买家申请取消</span>` : ''}
            </div>
            <h3 class="ub-h3" style="margin:0 0 4px">${esc(o.titleSnapshot)}</h3>
            <div class="ub-muted" style="font-size:13px">成交价：<strong style="color:#000">¥${fmtMoney(o.priceCents)}</strong> · 对方：<strong>${esc(peer?.nickname || '同学')}</strong> · 面交点：<strong>${esc(o.meetupLocation)}</strong></div>
          </div>
        </div>
        <div style="text-align:right"><div class="ub-mono ub-muted">${esc(o.id)}</div><div class="ub-muted" style="font-size:12px">${fmtTime(o.createdAt)}</div></div>
      </div>
      <div class="ub-stepper">
        <div class="ub-step ${step1}"><div class="ub-step-bar"></div><div class="ub-step-title">1. 已下单锁单</div><div class="ub-step-time">${fmtTime(o.createdAt)}</div></div>
        <div class="ub-step ${step2}"><div class="ub-step-bar"></div><div class="ub-step-title">${isCancelled ? '订单已取消' : '2. 卖家确认'}</div><div class="ub-step-time">${isCancelled ? fmtTime(o.cancelledAt) : (o.confirmedAt ? fmtTime(o.confirmedAt) : '等待确认')}</div></div>
        <div class="ub-step ${step3}"><div class="ub-step-bar"></div><div class="ub-step-title">3. 校内面交验货</div><div class="ub-step-time">${o.status === 'delivery' ? '进行中' : o.status === 'completed' ? '已验货' : '—'}</div></div>
        <div class="ub-step ${step4}"><div class="ub-step-bar"></div><div class="ub-step-title">4. 收货完成 & 互评</div><div class="ub-step-time">${o.completedAt ? fmtTime(o.completedAt) : '—'}</div></div>
      </div>
      ${o.buyerNote ? `<div class="ub-muted" style="font-size:13px;margin-bottom:10px">买家备注：${esc(o.buyerNote)}</div>` : ''}
      ${o.cancelRequested ? `<div class="ub-alert-banner"><strong>买家申请取消交易：</strong>${esc(o.cancelRequestReason || '协商取消')}。需等待卖家处理。</div>` : ''}
      ${o.cancelReason ? `<div class="ub-error-box" style="margin-bottom:10px">取消原因：${esc(o.cancelReason)}</div>` : ''}
      <div class="ub-actions">
        ${o.status === 'pending' ? `${!isBuyer ? `<button type="button" class="ub-btn ub-btn-primary ub-btn-sm" data-ord-act="confirm" data-ord-id="${esc(o.id)}">确认交易</button>` : ''}<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-ord-act="cancel" data-ord-id="${esc(o.id)}">取消订单</button>` : ''}
        ${o.status === 'delivery' ? (isBuyer ? `<button type="button" class="ub-btn ub-btn-primary ub-btn-sm" data-ord-act="complete" data-ord-id="${esc(o.id)}">确认收货</button>${!o.cancelRequested ? `<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-ord-act="cancel-request" data-ord-id="${esc(o.id)}">申请取消</button>` : ''}` : (o.cancelRequested ? `<button type="button" class="ub-btn ub-btn-danger ub-btn-sm" data-ord-act="cancel" data-ord-id="${esc(o.id)}">同意取消</button><button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-ord-act="cancel-reject" data-ord-id="${esc(o.id)}">拒绝取消</button>` : `<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-ord-act="cancel" data-ord-id="${esc(o.id)}">取消交易</button>`)) : ''}
        ${o.status === 'completed' ? (o.myReview ? `<span class="ub-tag ub-tag-completed">已评价（${o.myReview.rating}★）</span>` : `<button type="button" class="ub-btn ub-btn-primary ub-btn-sm" data-ord-review="${esc(o.id)}">评价对方</button>`) : ''}
        <button type="button" class="ub-btn ub-btn-ghost ub-btn-sm" data-ord-chat-prod="${esc(o.productId)}" data-ord-peer="${esc(peer?.id || '')}">联系对方</button>
        <button type="button" class="ub-btn ub-btn-ghost ub-btn-sm" data-ord-report="${esc(o.id)}" data-ord-title="${esc(o.titleSnapshot)}">举报争议</button>
      </div>
    </article>`;
}

function openReviewModal(orderId) {
  let pickedStars = 5;
  const pickedTags = new Set();
  openModal('评价本次交易', `
    <p class="ub-muted" style="margin-top:0">您的评分将计入对方的校园信用记录，每笔订单限评一次。</p>
    <form id="reviewSubmitForm">
      <div class="ub-field"><label>星级评分</label><div class="ub-star-picker">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="ub-star-btn active" data-star="${n}" aria-label="${n}分">★</button>`).join('')}</div></div>
      <div class="ub-field"><label>快捷印象标签（选填）</label><div class="ub-chip-row">${REVIEW_TAGS.map((t) => `<button type="button" class="ub-chip" data-rtag="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
      <div class="ub-field"><label for="revBody">交易体验评价（1–300字）</label><textarea id="revBody" name="body" class="ub-textarea" required maxlength="300" placeholder="如实描述物品成色、沟通态度与守时情况..."></textarea></div>
      <div id="revErr" class="ub-error-box" style="display:none"></div>
      <button type="submit" class="ub-btn ub-btn-primary">提交评价</button>
    </form>
  `);
  const paintStars = () => $$('[data-star]', $('#ubModal')).forEach((b) => b.classList.toggle('active', Number(b.dataset.star) <= pickedStars));
  $$('[data-star]', $('#ubModal')).forEach((b) => b.addEventListener('click', () => { pickedStars = Number(b.dataset.star); paintStars(); }));
  $$('[data-rtag]', $('#ubModal')).forEach((b) => b.addEventListener('click', () => { const t = b.dataset.rtag; if (pickedTags.has(t)) pickedTags.delete(t); else if (pickedTags.size < 4) pickedTags.add(t); b.classList.toggle('active', pickedTags.has(t)); }));
  $('#reviewSubmitForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('POST', `/api/orders/${encodeURIComponent(orderId)}/reviews`, { rating: pickedStars, tags: Array.from(pickedTags), body: $('#revBody').value.trim() }); closeModal(); await refreshMeta(); showToast('评价已提交'); await renderOrdersView(); }
    catch (err) { $('#revErr').textContent = err.message; $('#revErr').style.display = 'block'; }
  });
}

/* =========================================================================
   CLIENT VIEW 6: Pure Student Profile Center
   ========================================================================= */
async function renderProfileView(tab = 'auth') {
  state.profileTab = tab;
  if (!state.user) {
    $('#appMain').innerHTML = `<section class="ub-section"><div class="ub-container"><div class="ub-empty"><h3>登录校园集市账号</h3><p>登录后可完成校园学号实名认证、管理闲置与查看交易订单。</p><button type="button" class="ub-btn ub-btn-primary" id="btnProfLogin">登录 / 注册</button></div></div></section>`;
    $('#btnProfLogin')?.addEventListener('click', openAuthModal);
    return;
  }
  const u = state.user;
  const [mineProds, mineFavs, mineRevs, mineReps] = await Promise.all([
    api('GET', `/api/products?sellerId=${encodeURIComponent(u.id)}`),
    api('GET', '/api/products?favoritesOnly=1'),
    api('GET', `/api/users/${encodeURIComponent(u.id)}/reviews`),
    api('GET', '/api/reports/mine')
  ]);
  state.myProducts = mineProds.items; state.myFavorites = mineFavs.items; state.myReviews = mineRevs.reviews; state.myReports = mineReps.reports;
  const credit = u.credit || { avgRating: null, reviewCount: 0, label: '暂无评价', breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };

  $('#appMain').innerHTML = `
    <section class="ub-section">
      <div class="ub-container">
        <div class="ub-panel" style="margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:14px">
            <div class="ub-avatar-sm" style="width:54px;height:54px;font-size:22px">${esc(u.nickname.slice(0, 1))}</div>
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h1 class="ub-h2" style="font-size:24px">${esc(u.nickname)}</h1>
                ${u.verified ? `<span class="ub-tag ub-tag-active">已实名 · ${esc(u.studentMasked || '本校')}</span>` : '<span class="ub-tag ub-tag-reserved">未认证</span>'}
              </div>
              <div class="ub-muted" style="margin-top:4px;font-size:13px">${esc(u.department || '本校师生')} · 信用：<strong style="color:#000">${esc(credit.label)}</strong></div>
            </div>
          </div>
          <div class="ub-actions">
            <button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-nav="orders">我的订单</button>
            <button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" id="btnProfileSwitchAuth">切换账号</button>
            <button type="button" class="ub-btn ub-btn-ghost ub-btn-sm" id="btnProfileLogout">退出登录</button>
          </div>
        </div>
        <div class="ub-tabs-bar">
          <div class="lg-segmented" role="tablist">
            <button type="button" class="lg-seg-btn ${tab === 'auth' ? 'active' : ''}" data-ptab="auth">校园认证</button>
            <button type="button" class="lg-seg-btn ${tab === 'listings' ? 'active' : ''}" data-ptab="listings">我的发布 (${state.myProducts.length})</button>
            <button type="button" class="lg-seg-btn ${tab === 'favorites' ? 'active' : ''}" data-ptab="favorites">收藏 (${state.myFavorites.length})</button>
            <button type="button" class="lg-seg-btn ${tab === 'reviews' ? 'active' : ''}" data-ptab="reviews">信用评价 (${state.myReviews.length})</button>
            <button type="button" class="lg-seg-btn ${tab === 'reports' ? 'active' : ''}" data-ptab="reports">举报进度 (${state.myReports.length})</button>
          </div>
        </div>
        <div id="profileTabBody"></div>
      </div>
    </section>
  `;
  $$('[data-ptab]').forEach((b) => b.addEventListener('click', () => renderProfileView(b.dataset.ptab)));
  $('#btnProfileSwitchAuth')?.addEventListener('click', openAuthModal);
  $('#btnProfileLogout')?.addEventListener('click', async () => { await api('POST', '/api/auth/logout'); await refreshMeta(); showToast('已退出登录'); await navigate('market'); });

  const body = $('#profileTabBody');
  if (tab === 'auth') {
    body.innerHTML = `
      <div class="ub-panel" style="max-width:600px">
        <h3 class="ub-h3">校园学号实名认证</h3>
        <p class="ub-muted" style="margin-top:0">学号仅用于核验本校师生身份，采用加密单向存储且每个学号仅限绑定一个有效账号，对外仅展示脱敏编号。</p>
        ${u.verified ? `<div class="ub-info-banner" style="background:rgba(5,148,79,0.1);border-color:#05944F;color:#056636"><strong>已完成实名认证</strong> · 脱敏学号：${esc(u.studentMasked)} · 院系：${esc(u.department)}</div>` : `
          <form id="campusBindForm">
            <div class="ub-field"><label for="bindSid">8–12 位校园学号</label><input id="bindSid" name="studentId" class="ub-input" required pattern="\\d{8,12}" placeholder="请输入您的在校学号"></div>
            <div class="ub-field"><label for="bindDept">所在院系 / 班级</label><input id="bindDept" name="department" class="ub-input" maxlength="40" placeholder="例如：软件学院 · 软件2501" value="软件学院 · 25级"></div>
            <div id="bindErr" class="ub-error-box" style="display:none"></div>
            <button type="submit" class="ub-btn ub-btn-primary">提交校园学号认证</button>
          </form>`}
      </div>`;
    $('#campusBindForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try { await api('POST', '/api/auth/campus', { studentId: fd.get('studentId'), department: fd.get('department') }); await refreshMeta(); showToast('校园学号认证成功'); await renderProfileView('auth'); }
      catch (err) { $('#bindErr').textContent = err.message; $('#bindErr').style.display = 'block'; }
    });
  } else if (tab === 'listings') {
    body.innerHTML = state.myProducts.length ? `<div class="ub-product-grid">${state.myProducts.map((p) => renderProductCardHtml(p)).join('')}</div>` : `<div class="ub-empty"><h3>还没有发布闲置</h3><button type="button" class="ub-btn ub-btn-primary" style="margin-top:12px" data-nav="publish">发布第一件闲置</button></div>`;
  } else if (tab === 'favorites') {
    body.innerHTML = state.myFavorites.length ? `<div class="ub-product-grid">${state.myFavorites.map((p) => renderProductCardHtml(p)).join('')}</div>` : `<div class="ub-empty"><h3>暂无收藏商品</h3></div>`;
  } else if (tab === 'reviews') {
    body.innerHTML = `
      <div class="ub-rating-box">
        <div><div class="ub-rating-big">${credit.avgRating !== null ? credit.avgRating.toFixed(1) : '—'}</div><div style="font-weight:700;margin-top:6px">${esc(credit.label)}</div></div>
        <div>${[5, 4, 3, 2, 1].map((s) => `<div class="ub-bar-row"><span style="width:28px;font-weight:600">${s}★</span><div class="ub-bar-track"><div class="ub-bar-fill" style="width:${credit.reviewCount ? Math.round(((credit.breakdown?.[s] || 0) / credit.reviewCount) * 100) : 0}%"></div></div><span class="ub-muted tabular" style="width:28px;text-align:right">${credit.breakdown?.[s] || 0}</span></div>`).join('')}</div>
      </div>
      ${state.myReviews.length ? state.myReviews.map((r) => `<div class="ub-panel" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:6px"><strong>${r.rating}★ · ${esc(r.reviewerName)}</strong><span class="ub-muted" style="font-size:12px">${fmtTime(r.createdAt)}</span></div>${r.tags?.length ? `<div class="ub-actions" style="margin-bottom:6px">${r.tags.map((t) => `<span class="ub-tag">${esc(t)}</span>`).join('')}</div>` : ''}<p style="margin:0">${esc(r.body)}</p></div>`).join('') : `<div class="ub-empty"><h3>暂无评价记录</h3></div>`}`;
  } else if (tab === 'reports') {
    body.innerHTML = state.myReports.length ? `<div class="ub-table-wrap"><table class="ub-table"><thead><tr><th>举报对象</th><th>原因</th><th>状态</th><th>处理结果</th></tr></thead><tbody>${state.myReports.map((r) => `<tr><td><strong>${esc(r.object_title || r.objectTitle)}</strong></td><td>${esc(r.reason)}</td><td><span class="ub-tag ub-tag-${esc(r.status)}">${esc(REPORT_STATUS_LABELS[r.status] || r.status)}</span></td><td>${esc(r.resolution || '审核中')}</td></tr>`).join('')}</tbody></table></div>` : `<div class="ub-empty"><h3>暂无举报记录</h3></div>`;
  }
  if (window.LiquidGlass) requestAnimationFrame(() => window.LiquidGlass.refreshAll($('#appMain')));
}

/* =========================================================================
   STANDALONE ADMIN GOVERNANCE PORTAL (admin.html — Clear Liquid Glass Only)
   ========================================================================= */
async function renderAdminPortal() {
  if (!state.user || state.user.role !== 'admin') {
    $('#appMain').innerHTML = `
      <section class="ub-section">
        <div class="ub-container" style="max-width:460px;padding-top:36px">
          <div class="ub-panel lg-surface" data-gl-shader="1" style="border-radius:24px;padding:30px">
            <span class="ub-tag ub-tag-delivery" style="margin-bottom:12px">校园管理员独立端口</span>
            <h1 class="ub-h2" style="font-size:26px;margin-bottom:8px">管理员身份登录</h1>
            <p class="ub-muted" style="margin:0 0 20px;font-size:14px">仅授权校园管理员可登录治理端处理举报、巡检商品与查阅不可篡改审计流水。</p>
            <form id="adminLoginForm">
              <div class="ub-field"><label>管理员账号</label><input name="username" class="ub-input" required value="admin" placeholder="admin"></div>
              <div class="ub-field"><label>管理员密码</label><input name="password" class="ub-input" type="password" required value="admin1234" placeholder="请输入管理员密码"></div>
              <div id="adminLoginErr" class="ub-error-box" style="display:none"></div>
              <button type="submit" class="ub-btn ub-btn-primary" style="width:100%">登录治理端口</button>
            </form>
          </div>
        </div>
      </section>
    `;
    $('#adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('POST', '/api/auth/login', Object.fromEntries(new FormData(e.target)));
        if (res.user.role !== 'admin') {
          await api('POST', '/api/auth/logout');
          throw new Error('该账号无管理员权限，请使用管理员账号登录');
        }
        await refreshMeta();
        showToast('管理员登录成功');
        await renderAdminPortal();
      } catch (err) {
        $('#adminLoginErr').textContent = err.message;
        $('#adminLoginErr').style.display = 'block';
      }
    });
    if (window.LiquidGlass) window.LiquidGlass.refreshAll($('#appMain'));
    return;
  }

  const [ov, reps, prods, users, logs] = await Promise.all([
    api('GET', '/api/admin/overview'),
    api('GET', '/api/admin/reports'),
    api('GET', '/api/admin/products'),
    api('GET', '/api/admin/users'),
    api('GET', '/api/admin/audit-logs')
  ]);
  state.adminOverview = ov.kpis; state.adminReports = reps.reports; state.adminProducts = prods.products; state.adminUsers = users.users; state.adminLogs = logs.logs;
  const k = state.adminOverview;
  const tab = state.adminTab;
  renderChrome();

  $('#appMain').innerHTML = `
    <section class="ub-section">
      <div class="ub-container">
        <div class="ub-section-head">
          <div>
            <h1 class="ub-h2">校园集市运营治理中心</h1>
            <p class="ub-muted" style="margin:6px 0 0">独立管理端口 · 举报审核处置、全站商品巡检、用户权限管控与只追加审计日志</p>
          </div>
          <div class="ub-actions">
            <button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" id="btnAdminRefresh">刷新数据</button>
            <button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" id="btnAdminExport">导出数据备份</button>
            <button type="button" class="ub-btn ub-btn-ghost ub-btn-sm" id="btnAdminReset">重置演示数据</button>
          </div>
        </div>

        <div class="ub-kpi-grid">
          <div class="ub-kpi-card lg-surface" data-gl-shader="1"><div class="ub-kpi-label">待处置举报</div><div class="ub-kpi-value" style="color:${k.pendingReports > 0 ? '#FF3B30' : '#05944F'}">${k.pendingReports}</div></div>
          <div class="ub-kpi-card lg-surface" data-gl-shader="1"><div class="ub-kpi-label">在售 / 预订 / 已售</div><div class="ub-kpi-value">${k.activeProducts} / ${k.reservedProducts} / ${k.soldProducts}</div></div>
          <div class="ub-kpi-card lg-surface" data-gl-shader="1"><div class="ub-kpi-label">已认证师生 / 总用户</div><div class="ub-kpi-value">${k.verifiedUsers} / ${k.totalUsers}</div></div>
          <div class="ub-kpi-card lg-surface" data-gl-shader="1"><div class="ub-kpi-label">累计完成成交额 · 审计流水</div><div class="ub-kpi-value">¥${fmtMoney(k.completedGmvCents)} · ${k.auditCount}条</div></div>
        </div>

        <div class="ub-tabs-bar">
          <div class="lg-segmented" role="tablist">
            <button type="button" class="lg-seg-btn ${tab === 'reports' ? 'active' : ''}" data-atab="reports">举报处置队列 (${state.adminReports.length})</button>
            <button type="button" class="lg-seg-btn ${tab === 'products' ? 'active' : ''}" data-atab="products">全站商品巡检 (${state.adminProducts.length})</button>
            <button type="button" class="lg-seg-btn ${tab === 'users' ? 'active' : ''}" data-atab="users">用户权限治理 (${state.adminUsers.length})</button>
            <button type="button" class="lg-seg-btn ${tab === 'audit' ? 'active' : ''}" data-atab="audit">只追加审计日志 (${state.adminLogs.length})</button>
          </div>
        </div>
        <div id="adminTabBody"></div>
      </div>
    </section>
  `;

  $('#btnAdminRefresh')?.addEventListener('click', renderAdminPortal);
  $('#btnAdminExport')?.addEventListener('click', async () => {
    const data = await api('GET', '/api/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `校园集市治理备份_${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast('已导出全站 JSON 备份');
  });
  $('#btnAdminReset')?.addEventListener('click', () => {
    openModal('重置演示数据集', `<p>确定恢复全站初始测试数据？</p><div class="ub-actions"><button type="button" class="ub-btn ub-btn-danger" id="btnDoReset">确认重置</button><button type="button" class="ub-btn ub-btn-secondary" id="btnCancelReset">取消</button></div>`);
    $('#btnCancelReset').addEventListener('click', closeModal);
    $('#btnDoReset').addEventListener('click', async () => {
      await api('POST', '/api/reset');
      await api('POST', '/api/auth/login', { username: 'admin', password: 'admin1234' });
      closeModal(); await refreshMeta(); showToast('数据已重置'); await renderAdminPortal();
    });
  });

  const body = $('#adminTabBody');
  if (tab === 'reports') {
    body.innerHTML = state.adminReports.length ? `<div class="ub-table-wrap"><table class="ub-table"><thead><tr><th>举报对象</th><th>举报人</th><th>原因说明</th><th>状态 / 处置结果</th><th>操作</th></tr></thead><tbody>${state.adminReports.map((r) => `<tr><td><span class="ub-tag">${esc(r.object_type || r.objectType)}</span><div style="font-weight:700;margin-top:4px">${esc(r.object_title || r.objectTitle)}</div><div class="ub-mono ub-muted">${esc(r.object_id || r.objectId)}</div></td><td>${esc(r.reporter_name || '用户')}<br><span class="ub-muted" style="font-size:11px">${fmtTime(r.created_at || r.createdAt)}</span></td><td style="max-width:280px">${esc(r.reason)}</td><td><span class="ub-tag ub-tag-${esc(r.status)}">${esc(REPORT_STATUS_LABELS[r.status] || r.status)}</span>${r.resolution ? `<div style="margin-top:5px;font-size:12px">${esc(r.resolution)}</div>` : ''}</td><td>${r.status === 'pending' ? `<button type="button" class="ub-btn ub-btn-primary ub-btn-sm" data-handle-rep="${esc(r.id)}" data-rep-type="${esc(r.object_type || r.objectType)}">审核处置</button>` : `<span class="ub-muted">已由 ${esc(r.handler_name || '管理员')} 处理</span>`}</td></tr>`).join('')}</tbody></table></div>` : `<div class="ub-empty"><h3>暂无举报记录</h3></div>`;
  } else if (tab === 'products') {
    body.innerHTML = `<div class="ub-table-wrap"><table class="ub-table"><thead><tr><th>商品标题</th><th>卖家</th><th>价格</th><th>状态</th><th>治理动作</th></tr></thead><tbody>${state.adminProducts.map((p) => `<tr><td><strong>${esc(p.title)}</strong><div class="ub-muted" style="font-size:12px">${esc(p.category)} · ${esc(p.campusLocation)}</div></td><td>${esc(p.seller?.nickname || '')}</td><td class="tabular"><strong>¥${fmtMoney(p.priceCents)}</strong></td><td><span class="ub-tag ub-tag-${esc(p.status)}">${esc(STATUS_LABELS[p.status])}</span></td><td>${p.status === 'active' ? `<button type="button" class="ub-btn ub-btn-danger ub-btn-sm" data-mod-prod="${esc(p.id)}" data-mod-next="hidden">强制下架</button>` : p.status === 'hidden' ? `<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-mod-prod="${esc(p.id)}" data-mod-next="active">恢复在售</button>` : `<span class="ub-muted">保留交易历史</span>`}</td></tr>`).join('')}</tbody></table></div>`;
  } else if (tab === 'users') {
    body.innerHTML = `<div class="ub-table-wrap"><table class="ub-table"><thead><tr><th>昵称 / 账号</th><th>学号脱敏</th><th>认证</th><th>信用</th><th>状态</th><th>治理动作</th></tr></thead><tbody>${state.adminUsers.map((u) => `<tr><td><strong>${esc(u.nickname)}</strong> <span class="ub-muted">@${esc(u.username)}</span></td><td class="ub-mono">${esc(u.studentMasked || '—')}</td><td>${u.verified ? '<span class="ub-tag ub-tag-active">已认证</span>' : '<span class="ub-tag ub-tag-reserved">未认证</span>'}</td><td>${esc(u.credit?.label || '暂无评价')}</td><td><span class="ub-tag ${u.accountStatus === 'active' ? 'ub-tag-active' : 'ub-tag-danger'}">${u.accountStatus === 'active' ? '正常' : '受限'}</span></td><td>${u.role === 'admin' ? '<span class="ub-muted">管理员</span>' : u.accountStatus === 'active' ? `<button type="button" class="ub-btn ub-btn-danger ub-btn-sm" data-mod-user="${esc(u.id)}" data-mod-status="restricted">限制账号</button>` : `<button type="button" class="ub-btn ub-btn-secondary ub-btn-sm" data-mod-user="${esc(u.id)}" data-mod-status="active">恢复正常</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  } else if (tab === 'audit') {
    body.innerHTML = `<div class="ub-table-wrap"><table class="ub-table"><thead><tr><th>#</th><th>时间</th><th>操作人</th><th>动作</th><th>对象</th><th>状态变更 (Before → After)</th><th>Request ID</th></tr></thead><tbody>${state.adminLogs.map((l) => `<tr><td class="ub-mono">${l.id}</td><td class="ub-muted" style="white-space:nowrap">${fmtTime(l.created_at)}</td><td><strong>${esc(l.actor_name)}</strong></td><td><span class="ub-tag ub-mono">${esc(l.action)}</span></td><td class="ub-mono">${esc(l.object_type)}:${esc(l.object_id)}</td><td class="ub-mono" style="max-width:280px;word-break:break-all">${esc(l.before_state || '∅')} → ${esc(l.after_state || '∅')}</td><td class="ub-mono ub-muted">${esc(l.request_id)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (window.LiquidGlass) requestAnimationFrame(() => window.LiquidGlass.refreshAll($('#appMain')));
}

/* =========================================================================
   Modals (Pure Student Auth Modal — Zero Admin Hints!)
   ========================================================================= */
function openModal(title, bodyHtml) {
  if (window.LiquidGlass) window.LiquidGlass.closeAllDropdowns();
  const dlg = $('#ubModal');
  dlg.innerHTML = `<div class="ub-modal-head"><h2 class="ub-modal-title">${esc(title)}</h2><button type="button" class="ub-modal-close" id="btnCloseModal" aria-label="关闭弹窗">×</button></div><div class="ub-modal-body">${bodyHtml}</div>`;
  $('#btnCloseModal', dlg).addEventListener('click', closeModal);
  if (!dlg.open) dlg.showModal();
  if (window.LiquidGlass) requestAnimationFrame(() => { window.LiquidGlass.decorate(dlg); window.LiquidGlass.refreshAll(dlg); });
}

function closeModal() {
  if (window.LiquidGlass) window.LiquidGlass.closeAllDropdowns();
  const dlg = $('#ubModal');
  if (dlg && dlg.open) dlg.close();
}

function openAuthModal() {
  openModal('账号登录与注册', `
    <div class="ub-tabs-bar" style="margin-bottom:18px">
      <div class="lg-segmented" id="authSegBar">
        <button type="button" class="lg-seg-btn active" id="tabLogin">学生账号登录</button>
        <button type="button" class="lg-seg-btn" id="tabReg">注册新账号</button>
      </div>
    </div>
    <div id="authModalBody"></div>
  `);
  const showLogin = () => {
    $('#tabLogin').classList.add('active'); $('#tabReg').classList.remove('active');
    if (window.LiquidGlass) window.LiquidGlass.syncSlidingLens($('#authSegBar'));
    $('#authModalBody').innerHTML = `
      <form id="loginForm">
        <div class="ub-field"><label>登录账号</label><input name="username" class="ub-input" required placeholder="请输入您的校园账号" value="xiaolin"></div>
        <div class="ub-field"><label>登录密码</label><input name="password" class="ub-input" type="password" required placeholder="请输入密码" value="demo1234"></div>
        <div id="authErr" class="ub-error-box" style="display:none"></div>
        <button type="submit" class="ub-btn ub-btn-primary" style="width:100%">登录校园集市</button>
      </form>`;
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('POST', '/api/auth/login', Object.fromEntries(new FormData(e.target)));
        if (PORTAL === 'client' && res.user.role === 'admin') {
          await api('POST', '/api/auth/logout');
          throw new Error('请使用普通学生账号登录客户端');
        }
        closeModal(); await refreshMeta(); showToast(`欢迎回来，${state.user.nickname}`); await navigate(state.view);
      } catch (err) { $('#authErr').textContent = err.message; $('#authErr').style.display = 'block'; }
    });
  };
  const showReg = () => {
    $('#tabReg').classList.add('active'); $('#tabLogin').classList.remove('active');
    if (window.LiquidGlass) window.LiquidGlass.syncSlidingLens($('#authSegBar'));
    $('#authModalBody').innerHTML = `
      <form id="regForm">
        <div class="ub-form-row-2">
          <div class="ub-field"><label>登录账号（3–24位字母数字）</label><input name="username" class="ub-input" required pattern="[a-zA-Z0-9_]{3,24}" placeholder="如 student_2025"></div>
          <div class="ub-field"><label>个人昵称</label><input name="nickname" class="ub-input" required minlength="2" maxlength="24" placeholder="如 小李同学"></div>
        </div>
        <div class="ub-form-row-2">
          <div class="ub-field"><label>登录密码（≥ 6位）</label><input name="password" class="ub-input" type="password" required minlength="6" placeholder="至少6位密码"></div>
          <div class="ub-field"><label>院系班级（选填）</label><input name="department" class="ub-input" placeholder="如 软件学院 · 25级"></div>
        </div>
        <div id="regErr" class="ub-error-box" style="display:none"></div>
        <button type="submit" class="ub-btn ub-btn-primary" style="width:100%">创建账号并前往校园认证</button>
      </form>`;
    $('#regForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await api('POST', '/api/auth/register', Object.fromEntries(new FormData(e.target))); closeModal(); await refreshMeta(); showToast('注册成功，请完成学号认证'); await navigate('profile', { tab: 'auth' }); }
      catch (err) { $('#regErr').textContent = err.message; $('#regErr').style.display = 'block'; }
    });
  };
  $('#tabLogin').addEventListener('click', showLogin);
  $('#tabReg').addEventListener('click', showReg);
  showLogin();
}

function openReportModal(objectType, objectId, objectTitle) {
  openModal('提交违规举报 / 交易争议', `
    <p class="ub-muted" style="margin-top:0">举报对象：<strong>${esc(objectTitle)}</strong>。提交后平台工作人员将及时核实处理。</p>
    <form id="submitReportForm">
      <div class="ub-field"><label>原因说明（5–500字）</label><textarea name="reason" class="ub-textarea" required minlength="5" maxlength="500" placeholder="请具体说明疑似违规或交易争议情况..."></textarea></div>
      <div id="repErr" class="ub-error-box" style="display:none"></div>
      <button type="submit" class="ub-btn ub-btn-danger">提交举报</button>
    </form>
  `);
  $('#submitReportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('POST', '/api/reports', { objectType, objectId, reason: new FormData(e.target).get('reason') }); closeModal(); showToast('举报已提交，可在个人中心查看处理进度'); }
    catch (err) { $('#repErr').textContent = err.message; $('#repErr').style.display = 'block'; }
  });
}

/* =========================================================================
   Global Event Delegation
   ========================================================================= */
function bindGlobalEvents() {
  $('#brandHome')?.addEventListener('click', () => navigate(PORTAL === 'admin' ? 'admin' : 'market'));
  $('#accountPillBtn')?.addEventListener('click', () => state.user ? navigate('profile') : openAuthModal());
  $('#btnAdminLogout')?.addEventListener('click', async () => { await api('POST', '/api/auth/logout'); await refreshMeta(); showToast('管理员已安全退出'); await renderAdminPortal(); });

  document.addEventListener('click', async (e) => {
    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) { await navigate(navBtn.dataset.nav); return; }

    const atabBtn = e.target.closest('[data-atab]');
    if (atabBtn && PORTAL === 'admin') {
      state.adminTab = atabBtn.dataset.atab;
      await renderAdminPortal();
      return;
    }

    const favBtn = e.target.closest('[data-fav-id]');
    if (favBtn) {
      e.stopPropagation();
      try {
        const res = await api('POST', `/api/products/${encodeURIComponent(favBtn.dataset.favId)}/favorite`);
        favBtn.classList.toggle('active', res.favorited);
        const svg = favBtn.querySelector('svg');
        if (svg) svg.setAttribute('fill', res.favorited ? 'currentColor' : 'none');
        showToast(res.favorited ? '已加入收藏' : '已取消收藏');
      } catch (err) { showToast(err.message); }
      return;
    }

    const openProd = e.target.closest('[data-open-product]');
    if (openProd && !e.target.closest('[data-fav-id]')) {
      if (openProd.dataset.openProduct !== 'preview') await openProductDetail(openProd.dataset.openProduct);
      return;
    }

    const closeWant = e.target.closest('[data-close-want]');
    if (closeWant) {
      try { await api('PATCH', `/api/wants/${encodeURIComponent(closeWant.dataset.closeWant)}/close`); await refreshMeta(); showToast('求购已关闭'); await renderWantsView(); } catch (err) { showToast(err.message); }
      return;
    }

    const contactWant = e.target.closest('[data-contact-want]');
    if (contactWant) { await startConversation('want', contactWant.dataset.contactWant); return; }

    const ordAct = e.target.closest('[data-ord-act]');
    if (ordAct) {
      const id = ordAct.dataset.ordId; const act = ordAct.dataset.ordAct;
      if (act === 'cancel' || act === 'cancel-request') {
        openModal(act === 'cancel' ? '取消交易订单' : '申请取消订单', `
          <form id="cancelReasonForm">
            <div class="ub-field"><label>${act === 'cancel' ? '取消原因（至少 2 字）' : '取消申请说明'}</label><textarea name="reason" class="ub-textarea" required minlength="2" maxlength="300" placeholder="请说明取消原因..."></textarea></div>
            <div id="cancelErr" class="ub-error-box" style="display:none"></div>
            <button type="submit" class="ub-btn ub-btn-danger">${act === 'cancel' ? '确认取消' : '提交取消申请'}</button>
          </form>`);
        $('#cancelReasonForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try { await api('POST', `/api/orders/${encodeURIComponent(id)}/${act}`, { reason: new FormData(ev.target).get('reason') }); closeModal(); await refreshMeta(); showToast(act === 'cancel' ? '订单已取消' : '已提交取消申请'); await renderOrdersView(); }
          catch (err) { $('#cancelErr').textContent = err.message; $('#cancelErr').style.display = 'block'; }
        });
      } else {
        try { await api('POST', `/api/orders/${encodeURIComponent(id)}/${act}`, {}); await refreshMeta(); showToast('订单状态已更新'); await renderOrdersView(); } catch (err) { showToast(err.message); }
      }
      return;
    }

    const ordRev = e.target.closest('[data-ord-review]');
    if (ordRev) { openReviewModal(ordRev.dataset.ordReview); return; }

    const ordChat = e.target.closest('[data-ord-chat-prod]');
    if (ordChat) { await startConversation('product', ordChat.dataset.ordChatProd, ordChat.dataset.ordPeer); return; }

    const ordRep = e.target.closest('[data-ord-report]');
    if (ordRep) { openReportModal('order', ordRep.dataset.ordReport, `订单：${ordRep.dataset.ordTitle}`); return; }

    // Admin actions (strictly active in admin portal)
    if (PORTAL === 'admin') {
      const handleRep = e.target.closest('[data-handle-rep]');
      if (handleRep) {
        const repId = handleRep.dataset.handleRep; const objType = handleRep.dataset.repType;
        openModal('审核处置举报', `
          <form id="adminHandleRepForm">
            <div class="ub-field"><label>处置动作</label><select name="actionTaken" class="ub-select"><option value="dismiss">驳回举报（经核实无违规）</option>${objType === 'product' ? '<option value="hide_product">下架违规商品</option>' : ''}<option value="restrict_user">限制被举报用户写入权限</option>${objType === 'review' ? '<option value="hide_review">屏蔽违规评价</option>' : ''}</select></div>
            <div class="ub-field"><label>处置说明（写入只追加审计日志）</label><textarea name="resolution" class="ub-textarea" required minlength="2" maxlength="500" placeholder="请填写审核依据与处置说明..."></textarea></div>
            <div id="adminRepErr" class="ub-error-box" style="display:none"></div>
            <button type="submit" class="ub-btn ub-btn-primary">确认处置</button>
          </form>`);
        $('#adminHandleRepForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try { await api('PATCH', `/api/admin/reports/${encodeURIComponent(repId)}`, Object.fromEntries(new FormData(ev.target))); closeModal(); await refreshMeta(); showToast('举报处置完成并已审计'); await renderAdminPortal(); }
          catch (err) { $('#adminRepErr').textContent = err.message; $('#adminRepErr').style.display = 'block'; }
        });
        return;
      }
      const modProd = e.target.closest('[data-mod-prod]');
      if (modProd) {
        try { await api('PATCH', `/api/admin/products/${encodeURIComponent(modProd.dataset.modProd)}/moderate`, { status: modProd.dataset.modNext, reason: '管理员巡检处置' }); await refreshMeta(); showToast('商品状态已更新'); await renderAdminPortal(); } catch (err) { showToast(err.message); }
        return;
      }
      const modUser = e.target.closest('[data-mod-user]');
      if (modUser) {
        try { await api('PATCH', `/api/admin/users/${encodeURIComponent(modUser.dataset.modUser)}/status`, { accountStatus: modUser.dataset.modStatus, reason: '管理员权限调整' }); showToast('用户状态已更新'); await renderAdminPortal(); } catch (err) { showToast(err.message); }
        return;
      }
    }
  });
}

window.campusMarketApp = { state, navigate, portal: PORTAL, platform: PLATFORM, getMode: () => runtimeMode };
bootstrap();
