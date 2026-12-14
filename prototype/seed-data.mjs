// Shared seed data and constants for 校园集市 (Campus Secondhand Trading Platform)
// Aligned with 题目一：校园二手交易平台 & 需求分析报告 FR01-FR12

export const CATEGORIES = [
  '教材书籍',
  '数码电子',
  '生活用品',
  '体育器材',
  '服饰出行',
  '学习文具'
];

export const CONDITIONS = [
  '全新',
  '九成新',
  '八成新',
  '七成新及以下'
];

export const CAMPUS_LOCATIONS = [
  { id: 'lib-north', name: '图书馆北门', zone: '核心教学区', tip: '监控全覆盖 · 人流充足 · 推荐首选面交点', x: 46, y: 34 },
  { id: 'canteen-1', name: '一食堂广场', zone: '生活服务区', tip: '午晚高峰便捷交接 · 遮雨连廊可用', x: 26, y: 58 },
  { id: 'dorm-north', name: '北苑宿舍区', zone: '北苑生活区', tip: '宿管大厅外侧 · 适合大件宿舍用品自提', x: 74, y: 24 },
  { id: 'main-building', name: '教学主楼A座', zone: '核心教学区', tip: '课间顺路取教材 · 一楼大厅座椅区', x: 52, y: 66 },
  { id: 'gym-east', name: '东区体育馆', zone: '运动休闲区', tip: '体育器材可现场试手验货', x: 80, y: 62 },
  { id: 'info-hall', name: '信息楼大厅', zone: '工科学部区', tip: '数码电子产品便于插电开机验机', x: 24, y: 28 }
];

export const REVIEW_TAGS = [
  '描述相符',
  '守时靠谱',
  '沟通顺畅',
  '成色极佳',
  '爽快成交',
  '热情友好'
];

export function createSeedData() {
  const baseTime = new Date('2026-12-06T10:00:00+08:00').getTime();
  const iso = (offsetMinutes) => new Date(baseTime + offsetMinutes * 60000).toISOString();

  return {
    users: [
      {
        id: 'u1',
        username: 'xiaolin',
        nickname: '小林',
        password: 'demo1234',
        studentId: '20251465',
        studentMasked: '2025****65',
        department: '软件学院 · 25级',
        verified: true,
        role: 'student',
        accountStatus: 'active',
        createdAt: iso(-20000)
      },
      {
        id: 'u2',
        username: 'xiaochen',
        nickname: '小陈',
        password: 'demo1234',
        studentId: '20251485',
        studentMasked: '2025****85',
        department: '计算机学院 · 25级',
        verified: true,
        role: 'student',
        accountStatus: 'active',
        createdAt: iso(-19000)
      },
      {
        id: 'u4',
        username: 'azhe',
        nickname: '阿哲',
        password: 'demo1234',
        studentId: '20251576',
        studentMasked: '2025****76',
        department: '电子信息学院 · 24级',
        verified: true,
        role: 'student',
        accountStatus: 'active',
        createdAt: iso(-18000)
      },
      {
        id: 'u3',
        username: 'guest',
        nickname: '访客同学',
        password: 'demo1234',
        studentId: null,
        studentMasked: null,
        department: '未绑定院系',
        verified: false,
        role: 'student',
        accountStatus: 'active',
        createdAt: iso(-5000)
      },
      {
        id: 'u_admin',
        username: 'admin',
        nickname: '校园管理员',
        password: 'admin1234',
        studentId: '10000001',
        studentMasked: '教工****01',
        department: '校后勤与平台治理中心',
        verified: true,
        role: 'admin',
        accountStatus: 'active',
        createdAt: iso(-30000)
      }
    ],
    products: [
      {
        id: 'p1',
        sellerId: 'u2',
        title: '数据结构教材（严蔚敏 C语言版）',
        category: '教材书籍',
        priceCents: 2800,
        originalPriceCents: 5900,
        condition: '九成新',
        campusLocation: '图书馆北门',
        description: '课程原版教材，含少量工整铅笔重点批注，无缺页无水渍，附赠自己整理的期中期末考点速记纸。图书馆北门随时可当面翻看。',
        visualKey: 'book-ds',
        images: [],
        status: 'active',
        views: 86,
        createdAt: iso(-180),
        updatedAt: iso(-180)
      },
      {
        id: 'p2',
        sellerId: 'u2',
        title: '双模无线机械键盘（87键茶轴）',
        category: '数码电子',
        priceCents: 8500,
        originalPriceCents: 19900,
        condition: '八成新',
        campusLocation: '信息楼大厅',
        description: '支持蓝牙5.0与2.4G双模切换，宿舍敲代码静音茶轴不扰舍友，全键功能正常无连击，外壳边角轻微使用痕迹，配原装Type-C线。',
        visualKey: 'keyboard',
        images: [],
        status: 'active',
        views: 142,
        createdAt: iso(-260),
        updatedAt: iso(-260)
      },
      {
        id: 'p3',
        sellerId: 'u1',
        title: '尤尼克斯入门碳素羽毛球拍双拍套装',
        category: '体育器材',
        priceCents: 6000,
        originalPriceCents: 16800,
        condition: '九成新',
        campusLocation: '东区体育馆',
        description: '双拍含拍包，刚换过防滑手胶，24磅线张力完好，适合体育课与日常锻炼。东区体育馆门口可以现场挥拍检查。',
        visualKey: 'badminton',
        images: [],
        status: 'active',
        views: 64,
        createdAt: iso(-320),
        updatedAt: iso(-320)
      },
      {
        id: 'p4',
        sellerId: 'u4',
        title: '米家国AA级护眼折叠台灯 1S',
        category: '生活用品',
        priceCents: 7900,
        originalPriceCents: 17900,
        condition: '九成新',
        campusLocation: '北苑宿舍区',
        description: '无蓝光无频闪，支持色温亮度无极旋钮调节，专注模式适合宿舍熬夜赶实验报告。换了屏幕挂灯故出，电源适配器齐全。',
        visualKey: 'lamp',
        images: [],
        status: 'active',
        views: 118,
        createdAt: iso(-420),
        updatedAt: iso(-420)
      },
      {
        id: 'p5',
        sellerId: 'u4',
        title: '索尼 WH-1000XM4 头戴降噪耳机',
        category: '数码电子',
        priceCents: 88000,
        originalPriceCents: 189900,
        condition: '九成新',
        campusLocation: '信息楼大厅',
        description: '自习室与图书馆神器，主动降噪效果极佳，续航30小时左右。含原装收纳盒、音频线与充电线，可现场连手机验货。',
        visualKey: 'headphone',
        images: [],
        status: 'active',
        views: 215,
        createdAt: iso(-520),
        updatedAt: iso(-520)
      },
      {
        id: 'p6',
        sellerId: 'u2',
        title: '捷安特 ATX620 校园通勤山地车',
        category: '服饰出行',
        priceCents: 52000,
        originalPriceCents: 139800,
        condition: '八成新',
        campusLocation: '一食堂广场',
        description: '26寸铝合金车架，21速变速顺滑，刚在南门车行调过刹车并上油，附送U型防盗锁与前车篮。早八跨校区上课必备。',
        visualKey: 'bike',
        images: [],
        status: 'active',
        views: 193,
        createdAt: iso(-640),
        updatedAt: iso(-640)
      },
      {
        id: 'p7',
        sellerId: 'u4',
        title: '高数+线代+概率论期末真题辅导全套',
        category: '教材书籍',
        priceCents: 3500,
        originalPriceCents: 9600,
        condition: '全新',
        campusLocation: '教学主楼A座',
        description: '多买了一套全新未拆封，含历年校考模拟卷与详细解析册，适合大一大二复习冲刺。教学主楼A座下课顺手带给你。',
        visualKey: 'book-math',
        images: [],
        status: 'active',
        views: 97,
        createdAt: iso(-720),
        updatedAt: iso(-720)
      },
      {
        id: 'p8',
        sellerId: 'u1',
        title: 'Kindle Paperwhite 11代 8GB 墨水屏',
        category: '数码电子',
        priceCents: 56000,
        originalPriceCents: 106800,
        condition: '九成新',
        campusLocation: '图书馆北门',
        description: '6.8英寸暖光可调屏幕，全程带磁吸休眠壳使用，屏幕无划痕无亮点，已退出账号恢复出厂设置，送磁吸保护套。',
        visualKey: 'tablet',
        images: [],
        status: 'active',
        views: 164,
        createdAt: iso(-860),
        updatedAt: iso(-860)
      },
      {
        id: 'p9',
        sellerId: 'u4',
        title: '床上加宽折叠学习桌（带卡槽水杯架）',
        category: '生活用品',
        priceCents: 3200,
        originalPriceCents: 7500,
        condition: '九成新',
        campusLocation: '北苑宿舍区',
        description: '60×40cm加宽桌面，放15.6寸笔记本加鼠标仍有富余，防滑脚垫稳固不晃动。北苑楼下自提可少3元。',
        visualKey: 'desk',
        images: [],
        status: 'active',
        views: 71,
        createdAt: iso(-980),
        updatedAt: iso(-980)
      },
      {
        id: 'p10',
        sellerId: 'u1',
        title: '罗技 MX Master 3S 静音蓝牙鼠标',
        category: '数码电子',
        priceCents: 36000,
        originalPriceCents: 69900,
        condition: '九成新',
        campusLocation: '信息楼大厅',
        description: '电磁滚轮顺滑静音，支持同时配对3台设备一键切换，适合写代码与做PPT。附原装Logi Bolt接收器与充电线。',
        visualKey: 'keyboard',
        images: [],
        status: 'active',
        views: 128,
        createdAt: iso(-1040),
        updatedAt: iso(-1040)
      },
      {
        id: 'p11',
        sellerId: 'u2',
        title: '卡西欧 fx-991CN X 中文科学计算器',
        category: '学习文具',
        priceCents: 6500,
        originalPriceCents: 13900,
        condition: '九成新',
        campusLocation: '教学主楼A座',
        description: '太阳能+纽扣电池双供电，矩阵运算、方程求解与统计回归功能齐全，工科高数大物考试必备，按键回弹清脆。',
        visualKey: 'tablet',
        images: [],
        status: 'active',
        views: 83,
        createdAt: iso(-1120),
        updatedAt: iso(-1120)
      },
      {
        id: 'p_hist_1',
        sellerId: 'u2',
        title: '大学英语四六级词汇闪过与真题套装',
        category: '教材书籍',
        priceCents: 2200,
        originalPriceCents: 6800,
        condition: '九成新',
        campusLocation: '图书馆北门',
        description: '上学期已高分通过六级，资料几乎全新无乱画，已在本平台顺利完成校内面交。',
        visualKey: 'book-ds',
        images: [],
        status: 'sold',
        views: 109,
        createdAt: iso(-4320),
        updatedAt: iso(-2800)
      }
    ],
    wants: [
      {
        id: 'w1',
        ownerId: 'u2',
        title: '求购宿舍可折叠护眼台灯',
        category: '生活用品',
        budgetCents: 4000,
        campusLocation: '北苑宿舍区',
        description: '宿舍学习使用，希望光线稳定、无频闪、支持USB或插电，预算40元以内，北苑或图书馆附近面交均可。',
        status: 'active',
        createdAt: iso(-240)
      },
      {
        id: 'w2',
        ownerId: 'u1',
        title: '求购《软件工程导论》或《UML与模式应用》教材',
        category: '教材书籍',
        budgetCents: 3000,
        campusLocation: '教学主楼A座',
        description: '软件工程专业课程需要，正版无缺页即可，有学长学姐的课堂笔记加分！',
        status: 'active',
        createdAt: iso(-400)
      },
      {
        id: 'w3',
        ownerId: 'u4',
        title: '急求二手27寸便携显示器或宿舍外接屏',
        category: '数码电子',
        budgetCents: 45000,
        campusLocation: '信息楼大厅',
        description: '写课程大作业双屏刚需，希望无坏点无漏光，支持HDMI或Type-C一线连，信息楼可现场插笔记本测试。',
        status: 'active',
        createdAt: iso(-600)
      }
    ],
    orders: [
      {
        id: 'o_hist_1',
        productId: 'p_hist_1',
        buyerId: 'u4',
        sellerId: 'u2',
        titleSnapshot: '大学英语四六级词汇闪过与真题套装',
        priceCents: 2200,
        meetupLocation: '图书馆北门',
        buyerNote: '周三下午四点半图书馆北门石阶见',
        status: 'completed',
        cancelRequested: false,
        cancelRequestReason: null,
        cancelReason: null,
        createdAt: iso(-3000),
        confirmedAt: iso(-2960),
        completedAt: iso(-2800),
        cancelledAt: null
      }
    ],
    reviews: [
      {
        id: 'rev_hist_1',
        orderId: 'o_hist_1',
        reviewerId: 'u4',
        targetId: 'u2',
        rating: 5,
        tags: ['描述相符', '守时靠谱', '沟通顺畅'],
        body: '教材保存得特别干净，学长还提前5分钟到了图书馆北门，顺便分享了不少备考经验，五星好评！',
        hidden: false,
        createdAt: iso(-2780)
      },
      {
        id: 'rev_hist_2',
        orderId: 'o_hist_1',
        reviewerId: 'u2',
        targetId: 'u4',
        rating: 5,
        tags: ['爽快成交', '守时靠谱'],
        body: '买家非常守时，现场确认完马上就完成了收货确认，交易很省心。',
        hidden: false,
        createdAt: iso(-2760)
      }
    ],
    conversations: [
      {
        id: 'conv_hist_1',
        userA: 'u2',
        userB: 'u4',
        contextType: 'product',
        contextId: 'p_hist_1',
        createdAt: iso(-3050),
        updatedAt: iso(-2990)
      }
    ],
    messages: [
      {
        conversationId: 'conv_hist_1',
        senderId: 'u4',
        body: '同学你好，这套英语真题里面有写过答案吗？',
        attachedProductId: null,
        readByRecipient: true,
        createdAt: iso(-3050)
      },
      {
        conversationId: 'conv_hist_1',
        senderId: 'u2',
        body: '基本空白没涂写，只有前两套做了少量铅笔标记，随时可以在图书馆北门当面翻看。',
        attachedProductId: null,
        readByRecipient: true,
        createdAt: iso(-3010)
      },
      {
        conversationId: 'conv_hist_1',
        senderId: 'u4',
        body: '太好了，那我直接下单，下午四点半图书馆北门见！',
        attachedProductId: null,
        readByRecipient: true,
        createdAt: iso(-2990)
      }
    ],
    reports: [
      {
        id: 'rep_demo_1',
        reporterId: 'u4',
        objectType: 'product',
        objectId: 'p2',
        objectTitle: '双模无线机械键盘（87键茶轴）',
        reason: '希望管理员核实商品成色描述与配件清单是否完整。',
        status: 'pending',
        actionTaken: null,
        resolution: null,
        handledBy: null,
        createdAt: iso(-90),
        resolvedAt: null
      }
    ]
  };
}
