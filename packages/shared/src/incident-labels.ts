import type { County } from "./geo";
import type {
  AgeBand,
  Gender,
  Injury,
  PerpetratorAge,
  PerpetratorCount,
  TimeOfDay,
  YesNoUnknown,
} from "./incidents";
import type { AdminLocale } from "./permissions";

/**
 * Names of the fixed incident options in the back-office languages (SPEC-0007 §4, §7.3).
 * Shared by the admin pages and the CSV export, so both always say the same thing.
 */

export interface IncidentLabels {
  counties: Record<County, string>;
  timeOfDay: Record<TimeOfDay, string>;
  yesNoUnknown: Record<YesNoUnknown, string>;
  reported: Record<YesNoUnknown, string>;
  injury: Record<Injury, string>;
  perpetratorCount: Record<PerpetratorCount, string>;
  perpetratorAge: Record<PerpetratorAge, string>;
  ageBand: Record<AgeBand, string>;
  gender: Record<Gender, string>;
}

/** English county names. */
export const COUNTY_NAMES_EN: Record<County, string> = {
  carlow: "Carlow",
  cavan: "Cavan",
  clare: "Clare",
  cork: "Cork",
  donegal: "Donegal",
  dublin: "Dublin",
  galway: "Galway",
  kerry: "Kerry",
  kildare: "Kildare",
  kilkenny: "Kilkenny",
  laois: "Laois",
  leitrim: "Leitrim",
  limerick: "Limerick",
  longford: "Longford",
  louth: "Louth",
  mayo: "Mayo",
  meath: "Meath",
  monaghan: "Monaghan",
  offaly: "Offaly",
  roscommon: "Roscommon",
  sligo: "Sligo",
  tipperary: "Tipperary",
  waterford: "Waterford",
  westmeath: "Westmeath",
  wexford: "Wexford",
  wicklow: "Wicklow",
};

/** Chinese name with the English one, which volunteers see on maps and signs. */
const withEnglish = (zh: Record<County, string>) =>
  Object.fromEntries(
    Object.entries(zh).map(([k, v]) => [k, `${v}（${COUNTY_NAMES_EN[k as County]}）`]),
  ) as Record<County, string>;

const AGE_BANDS_TEXT = {
  "0_12": "0–12",
  "13_17": "13–17",
  "18_25": "18–25",
  "26_35": "26–35",
  "36_50": "36–50",
  "51_67": "51–67",
} as const;

export const INCIDENT_LABELS: Record<AdminLocale, IncidentLabels> = {
  "zh-Hans": {
    counties: withEnglish({
      carlow: "卡洛",
      cavan: "卡文",
      clare: "克莱尔",
      cork: "科克",
      donegal: "多尼戈尔",
      dublin: "都柏林",
      galway: "戈尔韦",
      kerry: "凯里",
      kildare: "基尔代尔",
      kilkenny: "基尔肯尼",
      laois: "莱伊什",
      leitrim: "利特里姆",
      limerick: "利默里克",
      longford: "朗福德",
      louth: "劳斯",
      mayo: "梅奥",
      meath: "米斯",
      monaghan: "莫纳亨",
      offaly: "奥法利",
      roscommon: "罗斯康芒",
      sligo: "斯莱戈",
      tipperary: "蒂珀雷里",
      waterford: "沃特福德",
      westmeath: "西米斯",
      wexford: "韦克斯福德",
      wicklow: "威克洛",
    }),
    timeOfDay: {
      morning: "上午（6–12 点）",
      afternoon: "下午（12–18 点）",
      evening: "晚上（18–24 点）",
      night: "深夜（0–6 点）",
      unknown: "不详",
    },
    yesNoUnknown: { yes: "有", no: "没有", unknown: "不详" },
    reported: { yes: "已报警", no: "未报警", unknown: "不详" },
    injury: {
      none: "没有受伤",
      superficial: "无需就医的皮外伤",
      self_treated: "轻微受伤，自行到药房买药处理",
      medical: "需要就医（看全科医生或急诊）",
      hospitalised: "需要住院",
      unknown: "不详",
    },
    perpetratorCount: { one: "1 人", two_three: "2–3 人", four_plus: "4 人及以上", unknown: "不详" },
    perpetratorAge: { adult: "成年人", minor: "未成年人", both: "两者都有", unknown: "不详" },
    ageBand: { ...AGE_BANDS_TEXT, "68_plus": "68 及以上", unknown: "年龄不详" },
    gender: { female: "女", male: "男", other: "其他", unknown: "性别不详" },
  },
  "zh-Hant": {
    counties: withEnglish({
      carlow: "卡洛",
      cavan: "卡文",
      clare: "克萊爾",
      cork: "科克",
      donegal: "多尼戈爾",
      dublin: "都柏林",
      galway: "戈爾韋",
      kerry: "凱里",
      kildare: "基爾代爾",
      kilkenny: "基爾肯尼",
      laois: "萊伊什",
      leitrim: "利特里姆",
      limerick: "利默里克",
      longford: "朗福德",
      louth: "勞斯",
      mayo: "梅奧",
      meath: "米斯",
      monaghan: "莫納亨",
      offaly: "奧法利",
      roscommon: "羅斯康芒",
      sligo: "斯萊戈",
      tipperary: "蒂珀雷里",
      waterford: "沃特福德",
      westmeath: "西米斯",
      wexford: "韋克斯福德",
      wicklow: "威克洛",
    }),
    timeOfDay: {
      morning: "上午（6–12 點）",
      afternoon: "下午（12–18 點）",
      evening: "晚上（18–24 點）",
      night: "深夜（0–6 點）",
      unknown: "不詳",
    },
    yesNoUnknown: { yes: "有", no: "沒有", unknown: "不詳" },
    reported: { yes: "已報警", no: "未報警", unknown: "不詳" },
    injury: {
      none: "沒有受傷",
      superficial: "無需就醫的皮外傷",
      self_treated: "輕微受傷，自行到藥局買藥處理",
      medical: "需要就醫（看家庭醫師或急診）",
      hospitalised: "需要住院",
      unknown: "不詳",
    },
    perpetratorCount: { one: "1 人", two_three: "2–3 人", four_plus: "4 人以上", unknown: "不詳" },
    perpetratorAge: { adult: "成年人", minor: "未成年人", both: "兩者都有", unknown: "不詳" },
    ageBand: { ...AGE_BANDS_TEXT, "68_plus": "68 以上", unknown: "年齡不詳" },
    gender: { female: "女", male: "男", other: "其他", unknown: "性別不詳" },
  },
  en: {
    counties: COUNTY_NAMES_EN,
    timeOfDay: {
      morning: "Morning (6–12)",
      afternoon: "Afternoon (12–18)",
      evening: "Evening (18–24)",
      night: "Night (0–6)",
      unknown: "Unknown",
    },
    yesNoUnknown: { yes: "Yes", no: "No", unknown: "Unknown" },
    reported: { yes: "Reported", no: "Not reported", unknown: "Unknown" },
    injury: {
      none: "Not injured",
      superficial: "Superficial, no treatment needed",
      self_treated: "Minor, treated with pharmacy medicine",
      medical: "Needed medical care (GP or A&E)",
      hospitalised: "Admitted to hospital",
      unknown: "Unknown",
    },
    perpetratorCount: { one: "1", two_three: "2–3", four_plus: "4 or more", unknown: "Unknown" },
    perpetratorAge: { adult: "Adults", minor: "Minors", both: "Both", unknown: "Unknown" },
    ageBand: { ...AGE_BANDS_TEXT, "68_plus": "68+", unknown: "age unknown" },
    gender: { female: "female", male: "male", other: "other", unknown: "gender unknown" },
  },
};

/** "26–35 女", "age unknown male" — one victim in a list or export. */
export const victimLabel = (l: IncidentLabels, v: { ageBand: AgeBand; gender: Gender }) =>
  `${l.ageBand[v.ageBand]} ${l.gender[v.gender]}`;
