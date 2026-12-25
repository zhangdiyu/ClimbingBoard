// 选线地址经 Boardsesh 各布局的 40° 列表核对。角度供筛选线路，实际墙角以现场为准。
// https://www.boardsesh.com/boards
// https://settercloset.com/en-ca/pages/kb-board-sizes
// https://tensionclimbing.com/pages/faqs
// https://moonclimbing.com/index.php/using-your-moonboard
// MoonBoard Mini 的目录也显示 25°，但厂商对两代 Mini 都只列出 40°。
(function () {
  'use strict';
  const adjustable = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70];
  const layouts = [
    {
      id: 'ko', brand: 'kilter', title: 'Original 12×12',
      note: '主板呈正方形，宽约 3.66 米，底部另有踢脚板。',
      path: 'kilter/original/12x12/screw_bolt', angles: adjustable.slice()
    },
    {
      id: 'k16', brand: 'kilter', title: 'Original 16×12',
      note: '加宽版，宽约 4.88 米，底部有踢脚板。',
      path: 'kilter/original/16x12-super-wide/screw_bolt', angles: adjustable.slice()
    },
    {
      id: 'k8', brand: 'kilter', title: 'Original 8×12',
      note: '窄版，宽约 2.44 米，带踢脚板。注意与 Homewall 区分。',
      path: 'kilter/original/8x12-home/screw_bolt', angles: adjustable.slice()
    },
    {
      id: 'k14', brand: 'kilter', title: 'Original 12×14',
      note: '加高版，宽约 3.66 米，主板斜长约 4.27 米。',
      path: 'kilter/original/12x14-commercial/screw_bolt', angles: adjustable.slice()
    },
    {
      id: 'kh', brand: 'kilter', title: 'Homewall 10×12 Full Ride',
      note: '宽约 3.05 米，主点和辅助点齐全，底部有踢脚板。',
      path: 'kilter/homewall/10x12-full-ride/main-kicker_main_aux-kicker_aux', angles: adjustable.slice()
    },
    {
      id: 'tm', brand: 'tension', title: 'TB2 Mirror 12×12',
      note: '木点和树脂点混排，左右镜像，宽约 3.66 米。',
      path: 'tension/two-mirror/12-high-x-12-wide/wood_plastic', angles: adjustable.slice()
    },
    {
      id: 'ts', brand: 'tension', title: 'TB2 Spray 12×12',
      note: '木点和树脂点混排，左右不对称，宽约 3.66 米。',
      path: 'tension/two-spray/12-high-x-12-wide/wood_plastic', angles: adjustable.slice()
    },
    {
      id: 't1', brand: 'tension', title: 'TB1 Original 全板',
      note: '全木岩点，左右对称。全板含 A、B、C 和脚点组。',
      path: 'tension/original/full-wall-rows-kb1-kb2-1-18-columns-a-k/set-c_set-b_set-a_foot-set',
      angles: adjustable.slice()
    },
    {
      id: 'tm8', brand: 'tension', title: 'TB2 Mirror 8×12',
      note: '窄版，宽约 2.44 米。木点与树脂点左右对称。',
      path: 'tension/two-mirror/12-high-x-8-wide/wood_plastic', angles: adjustable.slice()
    },
    {
      id: 'tm16', brand: 'tension', title: 'TB2 Mirror 16×12',
      note: '加宽镜像版，宽约 4.88 米，含两侧扩展岩点。',
      path: 'tension/two-mirror/12-high-x-16-wide/wood-expansion_wood_plastic-expansion_plastic',
      angles: adjustable.slice()
    },
    {
      id: 'ts16', brand: 'tension', title: 'TB2 Spray 16×12',
      note: '加宽版，宽约 4.88 米，左右岩点不对称。',
      path: 'tension/two-spray/12-high-x-16-wide/wood_plastic', angles: adjustable.slice()
    },
    {
      id: 'm16', brand: 'moon', title: '2016',
      note: '主板是黄、黑、白三色岩点，没有木点。',
      path: 'moonboard/2016/standard-11x18-grid/original-school-holds_hold-set-b_hold-set-a',
      angles: [25, 40]
    },
    {
      id: 'm17', brand: 'moon', title: 'Masters 2017',
      note: '黄、黑、白之外，还有红色岩点和木点。',
      path: 'moonboard/masters-2017/standard-11x18-grid/wooden-holds_screw_original-school-holds_hold-set-c_hold-set-b_hold-set-a',
      angles: [25, 40]
    },
    {
      id: 'm19', brand: 'moon', title: 'Masters 2019',
      note: '黄、黑、白搭配三组木点，没有 2017 版的红点。',
      path: 'moonboard/masters-2019/standard-11x18-grid/wooden-holds-c_wooden-holds-b_wooden-holds_screw_original-school-holds_hold-set-b_hold-set-a',
      angles: [25, 40]
    },
    {
      id: 'm24', brand: 'moon', title: '2024',
      note: '全高板，主板是天蓝色岩点和原木色岩点。',
      path: 'moonboard/2024/standard-11x18-grid/wooden-holds-c_wooden-holds-b_wooden-holds_hold-set-f_hold-set-e_hold-set-d',
      angles: [25, 40]
    },
    {
      id: 'mm20', brand: 'moon', title: 'Mini 2020',
      note: '矮板，黄色岩点搭配三组木点，没有蓝点。',
      path: 'moonboard/mini-moonboard-2020/standard-11x18-grid/wooden-holds-c_wooden-holds-b_wooden-holds_original-school-holds',
      angles: [40]
    },
    {
      id: 'mm25', brand: 'moon', title: 'Mini 2025',
      note: '矮板，黄点和木点之间还有天蓝色岩点。',
      path: 'moonboard/mini-moonboard-2025/standard-11x18-grid/wooden-holds-c_wooden-holds-b_original-school-holds_hold-set-f',
      angles: [40]
    }
  ];

  // 2026-12-25 核对公开目录。空 layout 表示未核实具体布局或缺少配套选线页。
  // 分馆地址补充来源：
  // https://www.amap.com/place/B0L0BLUNAX
  // https://bestclimbingwalls.com/climbing-walls/benchmark-30
  // https://www.yeschool.cn/shanghai/articles/20261221-all
  // https://bestclimbingwalls.com/climbing-walls/banana-kerry-centre
  const gyms = [
    {
      name: '嘿抱 · 万象城', area: '闵行 · 吴中路1599号 L3',
      brand: 'kilter', layout: 'ko', source: 'https://www.boardsesh.com/gym/heybouldering-3a8a83',
      note: 'Original 12×12，带踢脚板。请按墙上显示的角度选线。'
    },
    {
      name: 'Beta Boulders · 徐汇', area: '徐汇 · 天等路400号',
      brand: 'kilter', layout: '', source: 'https://boardlordz.com/gym/895',
      note: '旧目录列为 Original 12×12，现页面未列板型，请现场确认。'
    },
    {
      name: 'Benchmark 3.0 · 荟聚', area: '长宁 · 金钟路788号 L3',
      brand: 'tension', layout: 'ts', source: 'https://boardlordz.com/gym/318',
      note: '目录列为 TB2 Spray 12×12，左右不对称。请核对分馆。'
    },
    {
      name: 'Acme Climbing 189', area: '普陀 · 长寿路189弄 5F',
      brand: 'kilter', layout: 'ko', source: 'https://www.boardsesh.com/gym/acme-climbing-189-e7de99',
      note: '岩馆维护的目录列为 Original 12×12，带踢脚板。'
    },
    {
      name: '粉抱 · PINK BOULDERING', area: '普陀 · 宁夏路777号',
      brand: 'tension', layout: 'tm', source: 'https://boardlordz.com/gym/260',
      note: '目录列为 TB2 Mirror 12×12，可调角度。'
    },
    {
      name: '香蕉攀岩 · Kerry Plus', area: '静安 · 嘉里合集',
      brand: 'tension', layout: 'tm', source: 'https://boardlordz.com/gym/293',
      note: '目录标注「上海嘉里城」Kerry Plus，TB2 Mirror 12×12。请先核对分馆。'
    },
    {
      name: 'Beta Boulders · 静安', area: '静安 · 昌化路667号',
      brand: 'kilter', layout: 'k8', source: 'https://boardlordz.com/gym/623',
      note: '目录列为 Original 8×12 窄板，请注意与徐汇店区分。'
    },
    {
      name: 'Climbing Factory', area: '上海 · 分馆待核对',
      brand: 'moon', layout: '', source: 'https://boardlordz.com/gym/37527',
      note: '目录仅列出 MoonBoard，未注明年份。请看岩点颜色与墙边标牌。'
    }
  ];

  window.CATALOG = { layouts, gyms };
}());
