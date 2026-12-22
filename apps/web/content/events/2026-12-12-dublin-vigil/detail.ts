import type { EventDetail } from "../../../src/lib/event-detail";

const BASE = "/events/2026-12-12-dublin-vigil";
const COMMONS = (n: string) => ({
  author: "瑞丽江的河水",
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  sourceUrl: `https://commons.wikimedia.org/wiki/File:Dublin_Justice_For_Jacky_Jie_Cai_Liang_-_2026-12-12_${n}.jpg`,
});
const VOLUNTEER = { author: "SCCI 志愿者" };

export const detail: EventDetail = {
  slug: "2026-12-12-dublin-vigil",
  hero: { src: `${BASE}/hero.jpg`, width: 2000, height: 1333, credit: COMMONS("13") },
  images: {
    "poster-1": { src: `${BASE}/poster-1.jpg`, width: 810, height: 1080 },
    "poster-2": { src: `${BASE}/poster-2.jpg`, width: 762, height: 1080 },
    "hazel-chu": { src: `${BASE}/hazel-chu-speech.jpg`, width: 1400, height: 934, credit: VOLUNTEER },
    c08: { src: `${BASE}/cover.jpg`, width: 1600, height: 1067, credit: COMMONS("08") },
    c02: { src: `${BASE}/gallery-c02.jpg`, width: 1067, height: 1600, credit: COMMONS("02") },
    w05: { src: `${BASE}/gallery-w05.jpg`, width: 1600, height: 1068, credit: VOLUNTEER },
    c18: { src: `${BASE}/gallery-c18.jpg`, width: 1600, height: 1067, credit: COMMONS("18") },
    c21: { src: `${BASE}/gallery-c21.jpg`, width: 1600, height: 1067, credit: COMMONS("21") },
    w02: { src: `${BASE}/gallery-w02.jpg`, width: 1600, height: 1068, credit: VOLUNTEER },
    w08: { src: `${BASE}/gallery-w08.jpg`, width: 1600, height: 1068, credit: VOLUNTEER },
  },
  posters: ["poster-1", "poster-2"],
  inline: ["hazel-chu"],
  gallery: ["c08", "c02", "w05", "c18", "c21", "w02", "w08"],
  loadBody: async (locale) => (await import(`./body/${locale}.mdx`)).default,
  text: {
    "zh-Hans": {
      heroAlt: "奥康奈尔街 GPO 前聚集的人群与横幅",
      media: [
        {
          href: "https://www.independent.ie/county/dublin/hundreds-gather-outside-gpo-to-protest-over-killing-of-chinese-chef-as-a-result-of-new-york-subway-attack/a/166110738.html",
          title:
            "Hundreds gather outside GPO to protest over killing of Chinese chef as a result of New York subway attack",
          source: "Irish Independent",
        },
      ],
      social: [
        {
          href: "https://www.instagram.com/p/Dg3On25DYui/",
          title: "官方帖子",
          source: "Instagram",
        },
        {
          href: "https://www.instagram.com/p/Dg3qhd3N5Hn/",
          title: "这一次，我们不再孤单",
          source: "Instagram",
        },
        {
          href: "https://www.instagram.com/reel/Dg51uEduMAP/",
          title: "朱颂霏（Hazel Chu）发布的集会视频",
          source: "Instagram",
        },
      ],
      archive: [
        {
          href: "https://commons.wikimedia.org/wiki/Category:Justice_For_Jacky_Jie_Cai_Liang_-_Dublin",
          title: "自由授权的集会照片",
          source: "Wikimedia Commons",
          note: "CC BY-SA 4.0",
        },
        {
          href: "https://drive.google.com/drive/folders/1AktwDPtUrgUPwtSyXHQGT7z3jBT8dyVy",
          title: "原图与视频素材",
          source: "Google Drive",
          note: "版权归各拍摄者所有",
        },
        { href: null, title: "Instagram 直播录像（约 1 小时 20 分钟）", source: "Instagram" },
      ],
      thanks: [
        { name: "朱颂霏（Hazel Chu）", role: "前都柏林市长" },
        { name: "Oisín O'Connor", role: "都柏林市议员" },
        { name: "Gearóid Murphy", role: "科克市议员" },
        { name: "爱尔兰华人室内合唱团", role: "录制应援歌曲" },
        { name: "UCD 孔子学院管弦乐团", role: "联合发表声明" },
        { name: "爱尔兰警方（An Garda Síochána）", role: "全程协助" },
        { name: "所有志愿者、摄影者与张贴海报的店家" },
      ],
      images: {
        "poster-1": { alt: "悼念集会召集海报一" },
        "poster-2": { alt: "悼念集会召集海报二（作者署名见海报）" },
        "hazel-chu": {
          alt: "朱颂霏手持话筒在集会上发言，身后是举着标语的人群",
          caption: "前都柏林市长朱颂霏（Hazel Chu）在集会上发言",
        },
        c08: { alt: "人们举着鲜花和标语，背景是 GPO", caption: "鲜花与标语，背景是 GPO" },
        c02: {
          alt: "参与者举着「WE ALL BLEED THE SAME COLOUR」和「STOP ASIAN HATE」标语",
          caption: "「We all bleed the same colour」",
        },
        w05: { alt: "参与者手持扩音器发言", caption: "现场发言" },
        c18: { alt: "朱颂霏与举着标语的参与者站在一起", caption: "朱颂霏与参与者" },
        c21: {
          alt: "「NO MORE SILENCE, FIGHT ANTI-ASIAN HATE」横幅，前方地上摆满鲜花",
          caption: "「No more silence」",
        },
        w02: {
          alt: "地上的鲜花、蜡烛、梁杰财的照片与标语，其中一块写着「WE DESERVE TO MAKE IT HOME SAFELY」",
          caption: "「We deserve to make it home safely」",
        },
        w08: { alt: "参与者举着梁杰财的照片和「Asian Lives Matter」标语", caption: "举起梁杰财的照片" },
      },
      posterCredit: "前期召集海报",
      elegy: {
        title: "悼词",
        lines: [
          "庖下烟火，暖千里之家；",
          "车中长夜，作不归之人。",
          "故园慈母犹倚门，重洋稚子盼父还。",
          "我亦异乡之客，君痛如在己身。",
          "持一花，秉一烛，聚于尔兰京邑；",
          "不以恨报恨，不以暴易暴。",
          "但祈暗夜有灯，行人皆得归家。",
          "君其安息，魂兮归来。",
        ],
      },
      epigraph: {
        quote: "民吾同胞，物吾与也",
        source: "张载《西铭》",
        gloss: "天下百姓都是我的同胞，世间万物都是我的同伴。",
        image: {
          src: `${BASE}/epigraph-seal.png`,
          width: 1668,
          height: 236,
          credit: "篆字：崇羲篆體（季旭昇）",
          creditUrl: "https://xiaoxue.iis.sinica.edu.tw/chongxi/",
          license: "CC BY-ND 3.0 TW",
          licenseUrl: "https://creativecommons.org/licenses/by-nd/3.0/tw/",
        },
      },
    },
  },
};
