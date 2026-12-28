/**
 * Báo cáo quảng cáo của khách (#bao-cao-ads): thẻ từng TKQC, và báo cáo tháng (#bao-cao-ads/<act_…>)
 * bố cục giống tab trang tính: khối nạp ngân sách, bảng chi tiêu từng ngày, khối tổng.
 * Dữ liệu: adAccounts + adReports (Apps Script trong trang tính bot 3 ghi). Khách chỉ đọc.
 */
import { byId, h, icon } from "../ui/dom";
import type { AdAccount, AdReport } from "../ads/report";
import { dmy, my, splitTopups } from "../ads/report";
import {
  go,
  isVisible,
  lang,
  loadError,
  money,
  register,
  route,
  when,
} from "./ctx";
import { ensure, errors, isLoaded, on, reload, state } from "./store";
import { openAdTopup, recentTopups } from "./budget-topup";
import QRCode from "qrcode";
import { buildVietQr } from "../vietqr";
import { banks } from "../../data/banks";

const T = {
  vi: {
    balance: "Số dư",
    spendYesterday: "Chi tiêu hôm qua",
    spendToday: "Chi tiêu hôm nay",
    monthSpend: (m: string) => `Tổng chi tiêu tháng ${m}`,
    avg7: "TB 7 ngày",
    daysLeft: "Còn khoảng",
    days: (n: number) => `${n} ngày`,
    low: "Số dư thấp — nên nạp thêm",
    lowBanner: (names: string) =>
      `Số dư tài khoản quảng cáo sắp hết: ${names}. Nạp thêm để quảng cáo không bị dừng.`,
    open: "Xem báo cáo",
    updated: "Cập nhật",
    topupBlock: "Top up ngân sách ads",
    date: "Ngày",
    amount: "Số tiền",
    comment: "Comment",
    inbox: "Inbox",
    data: "Tổng data",
    cpd: "Giá / data",
    spend: "Chi tiêu",
    total: "Tổng",
    totalTopup: "Tổng tiền nạp",
    totalSpend: "Tổng chi tiêu",
    month: "Tháng",
    addBudget: "Nạp thêm ngân sách",
    noReport: "Chưa có báo cáo cho tháng này.",
    service: {
      ads: "Quảng cáo hiệu suất",
      "agency-account": "Tài khoản Agency BM2500",
      "ad-budget": "Nạp ngân sách quảng cáo",
    },
    notFound: "Không tìm thấy tài khoản quảng cáo này.",
    tableLabel: "Chi tiêu và kết quả từng ngày",
    account: "STK NHẬN TIỀN",
    qr: "MÃ QR",
    scan: "Quét mã để chuyển tiền đến",
    qrAlt: "Mã QR chuyển khoản nạp ngân sách quảng cáo",
    zoomIn: "Phóng to",
    zoomOut: "Thu nhỏ",
    fit: "Vừa màn hình",
    hint: "Chụm 2 ngón để phóng to, kéo để xem",
    tabs: "Các tài khoản quảng cáo",
    pickMonth: "Chọn tháng xem báo cáo",
    endBalance: "Số dư cuối tháng",
    monthTopup: (m: string) => `Tổng nạp tháng ${m}`,
    monthData: "Tổng data",
    monthTotalTopup: (m: string) => `Tổng tiền nạp tháng ${m}`,
    carryLine: (prev: string, carry: string, inMonth: string) => `Số dư tháng ${prev} chuyển sang ${carry} · Nạp trong tháng ${inMonth}`,
    sumTitle: (n: number, m: string) => `Tổng ${n} tài khoản quảng cáo · tháng ${m}`,
    sumBalance: "Số dư",
    rentService: "Thuê tài khoản quảng cáo",
  },
  en: {
    balance: "Balance",
    spendYesterday: "Spent yesterday",
    spendToday: "Spent today",
    monthSpend: (m: string) => `Total spend ${m}`,
    avg7: "7-day average",
    daysLeft: "Lasts about",
    days: (n: number) => `${n} day${n === 1 ? "" : "s"}`,
    low: "Low balance — top up soon",
    lowBanner: (names: string) =>
      `Ad account balance is running low: ${names}. Top up so your ads keep running.`,
    open: "View report",
    updated: "Updated",
    topupBlock: "Ad budget top-ups",
    date: "Date",
    amount: "Amount",
    comment: "Comments",
    inbox: "Messages",
    data: "Total leads",
    cpd: "Cost / lead",
    spend: "Spend",
    total: "Total",
    totalTopup: "Total topped up",
    totalSpend: "Total spend",
    month: "Month",
    addBudget: "Add ad budget",
    noReport: "No report for this month yet.",
    service: {
      ads: "Performance ads",
      "agency-account": "Agency ad account BM2500",
      "ad-budget": "Ad budget top-up",
    },
    notFound: "This ad account was not found.",
    tableLabel: "Daily spend and results",
    account: "ACCOUNT NO.",
    qr: "QR CODE",
    scan: "Scan to transfer to",
    qrAlt: "Bank transfer QR code for ad budget top-ups",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    fit: "Fit",
    hint: "Pinch to zoom, drag to scroll",
    tabs: "Ad accounts",
    pickMonth: "Choose a month",
    endBalance: "Month-end balance",
    monthTopup: (m: string) => `Total topped up ${m}`,
    monthData: "Total leads",
    monthTotalTopup: (m: string) => `Total topped up ${m}`,
    carryLine: (prev: string, carry: string, inMonth: string) => `Carried over from ${prev}: ${carry} · Topped up this month: ${inMonth}`,
    sumTitle: (n: number, m: string) => `All ${n} ad accounts · ${m}`,
    sumBalance: "Balance",
    rentService: "Ad account rental",
  },
}[lang];

const listView = byId("rpt-list-view");
const reportView = byId("rpt-view");
const cards = byId("rpt-cards");
const empty = byId("rpt-empty");
const box = byId("rpt-box");
const alert = byId("rpt-alert");
const num = (n: number) =>
  new Intl.NumberFormat(lang === "en" ? "en-US" : "vi-VN").format(n);

let month = "";
/** Tháng đang xem ở trang danh sách ("" = tháng mới nhất, số liệu trực tiếp) */
let listMonth = "";

const fact = (label: string, value: string, cls = "") =>
  h(
    "div",
    { class: `rpt-fact ${cls}` },
    h("dt", { text: label }),
    h("dd", { text: value }),
  );


/** Tháng trước của YYYY-MM, dạng nhãn ("11" / "11/2026"). */
const prevMonthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return "";
  const p = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  return monthLabel(p);
};

/** Khách thuê TKQC: tách "Tổng tiền nạp" thành số dư tháng trước chuyển sang + nạp trong tháng (chỉ hiện khi có số chuyển sang). */
const carryNote = (r: AdReport | undefined) => {
  if (!r) return null;
  const { carry, inMonth } = splitTopups(r);
  if (!carry) return null;
  return h("p", { class: "rpt-carry small muted", text: T.carryLine(prevMonthLabel(r.month), money(carry), money(inMonth)) });
};

/**
 * Dải tổng các TKQC thuê của khách cho tháng đang xem. Chỉ hiện khi MỌI TKQC trên trang đều là kiểu khách thuê,
 * cùng một khách chính, có từ 2 TKQC và TKQC nào cũng có số của tháng đó (không cộng thiếu, không cộng TKQC của
 * hai khách khác nhau mà người xem thêm cùng được xem). Khách báo cáo đầy đủ (kiểu cũ) không đổi gì.
 */
const summaryStrip = h("section", { class: "rpt-sum", "aria-live": "polite" });
const renderSummary = (m: string) => {
  const rows = state.adAccounts
    .map((a) => {
      if (!m || m === a.latest?.month) {
        const l = a.latest;
        return l ? { topup: l.totalTopup, spend: l.totalSpend, balance: l.balance } : null;
      }
      const r = state.adReports.find((x) => x.actId === a.id && x.month === m);
      return r ? { topup: r.totals.topup, spend: r.totals.spend, balance: r.totals.balance } : null;
    })
    .filter((x): x is { topup: number; spend: number; balance: number } => x !== null);
  const accs = state.adAccounts;
  summaryStrip.hidden =
    accs.length < 2 ||
    rows.length !== accs.length ||
    accs.some((a) => a.reportKind !== "rent") ||
    new Set(accs.map((a) => a.uid)).size !== 1;
  if (summaryStrip.hidden) return;
  const add = (k: "topup" | "spend" | "balance") => rows.reduce((x, r) => x + r[k], 0);
  const ml = monthLabel(m);
  summaryStrip.replaceChildren(
    h("h3", { class: "rpt-sum-title", text: T.sumTitle(rows.length, ml) }),
    h(
      "dl",
      { class: "rpt-sum-facts" },
      fact(T.totalTopup, money(add("topup"))),
      fact(T.totalSpend, money(add("spend"))),
      fact(T.sumBalance, money(add("balance")), "is-strong"),
    ),
  );
};

/** Thẻ một TKQC cho tháng đã qua: số liệu chốt của tab tháng đó. */
const pastCard = (a: AdAccount, m: string) => {
  const r = state.adReports.find((x) => x.actId === a.id && x.month === m);
  const head = h(
    "div",
    { class: "rpt-card-head" },
    h("span", { class: "icon-tile tone-violet", "aria-hidden": "true" }, icon("chart")),
    h(
      "div",
      { class: "rpt-card-name" },
      h("strong", { text: a.label || a.accountName }),
      h("span", { text: a.label ? a.accountName : T.service[a.service] }),
    ),
  );
  if (!r)
    return h(
      "li",
      {},
      h("div", { class: "rpt-card is-empty" }, head, h("p", { class: "muted small", text: T.noReport })),
    );
  const link = h(
    "a",
    { class: "rpt-card", href: "#", "data-glow": true },
    head,
    h(
      "p",
      { class: "rpt-card-balance" },
      h("small", { text: T.endBalance }),
      h("strong", { text: money(r.totals.balance) }),
    ),
    a.reportKind === "rent"
      ? h(
          "dl",
          { class: "rpt-facts rpt-facts--2" },
          fact(T.monthTotalTopup(monthLabel(m)), money(r.totals.topup)),
          fact(T.monthSpend(monthLabel(m)), money(r.totals.spend)),
        )
      : h(
          "dl",
          { class: "rpt-facts" },
          fact(T.monthSpend(monthLabel(m)), money(r.totals.spend)),
          fact(T.monthTopup(monthLabel(m)), money(r.totals.topup)),
          fact(T.monthData, num(r.totals.data)),
        ),
    a.reportKind === "rent" ? carryNote(r) : null,
    h(
      "p",
      { class: "rpt-card-foot" },
      h("span", { text: r.updatedAt ? `${T.updated} ${when(r.updatedAt)}` : "" }),
      h("span", { class: "stat-sub" }, T.open, icon("arrow")),
    ),
  );
  link.addEventListener("click", (e) => {
    e.preventDefault();
    month = m;
    go("ads", a.id);
  });
  return h("li", {}, link);
};

const accountCard = (a: AdAccount) => {
  if (listMonth && listMonth !== a.latest?.month) return pastCard(a, listMonth);
  const l = a.latest;
  const link = h(
    "a",
    {
      class: `rpt-card${l?.low ? " is-low" : ""}`,
      href: "#",
      "data-glow": true,
    },
    h(
      "div",
      { class: "rpt-card-head" },
      h(
        "span",
        { class: "icon-tile tone-violet", "aria-hidden": "true" },
        icon("chart"),
      ),
      h(
        "div",
        { class: "rpt-card-name" },
        h("strong", { text: a.label || a.accountName }),
        h("span", { text: a.label ? a.accountName : T.service[a.service] }),
      ),
    ),
    h(
      "p",
      { class: "rpt-card-balance" },
      h("small", { text: T.balance }),
      h("strong", { text: l ? money(l.balance) : "—" }),
    ),
    l?.low
      ? h("p", { class: "rpt-low" }, icon("bell"), h("span", { text: T.low }))
      : null,
    a.reportKind === "rent"
      ? h(
          "dl",
          { class: "rpt-facts" },
          fact(T.monthTotalTopup(l ? monthLabel(l.month) : ""), l ? money(l.totalTopup) : "—"),
          fact(T.monthSpend(l ? monthLabel(l.month) : ""), l ? money(l.totalSpend) : "—"),
          fact(T.spendToday, l ? money(l.spendToday) : "—"),
        )
      : h(
          "dl",
          { class: "rpt-facts" },
          fact(T.monthSpend(l ? monthLabel(l.month) : ""), l ? money(l.totalSpend) : "—"),
          fact(T.spendToday, l ? money(l.spendToday) : "—"),
          fact(T.spendYesterday, l ? money(l.spendYesterday) : "—"),
        ),
    a.reportKind === "rent" && l ? carryNote(state.adReports.find((x) => x.actId === a.id && x.month === l.month)) : null,
    h(
      "p",
      { class: "rpt-card-foot" },
      h("span", {
        text: l?.updatedAt ? `${T.updated} ${when(l.updatedAt)}` : "",
      }),
      h("span", { class: "stat-sub" }, T.open, icon("arrow")),
    ),
  );
  link.addEventListener("click", (e) => {
    e.preventDefault();
    month = "";
    go("ads", a.id);
  });
  return h("li", {}, link);
};

/** Hàng nút chọn tháng phía trên các thẻ (chỉ hiện khi có từ 2 tháng báo cáo trở lên). */
const monthBar = document.createElement("div");
monthBar.className = "rpt-months";
monthBar.setAttribute("role", "group");
monthBar.setAttribute("aria-label", T.pickMonth);
cards.before(monthBar);
cards.before(summaryStrip);
summaryStrip.hidden = true;

const renderMonths = () => {
  const ids = new Set(state.adAccounts.map((a) => a.id));
  const months = [
    ...new Set([
      ...state.adReports.filter((r) => ids.has(r.actId)).map((r) => r.month),
      ...state.adAccounts.map((a) => a.latest?.month ?? ""),
    ]),
  ]
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
    .sort((a, b) => b.localeCompare(a));
  if (listMonth && !months.includes(listMonth)) listMonth = "";
  monthBar.hidden = months.length < 2;
  const cur = listMonth || months[0];
  monthBar.replaceChildren(
    ...months.map((m) =>
      h("button", {
        type: "button",
        class: "rpt-month-btn",
        "aria-pressed": m === cur ? "true" : "false",
        text: `${T.month} ${my(m)}`,
        onclick: () => {
          listMonth = m === months[0] ? "" : m;
          renderList();
        },
      }),
    ),
  );
};

const renderList = () => {
  listView.hidden = false;
  reportView.hidden = true;
  if (!isLoaded("adAccounts")) return;
  empty.hidden = state.adAccounts.length > 0;
  renderMonths();
  const latestMonth = state.adAccounts.map((a) => a.latest?.month ?? "").sort().pop() ?? "";
  renderSummary(listMonth || latestMonth);
  cards.replaceChildren(...state.adAccounts.map(accountCard));
};

/* ---------- Báo cáo tháng: dựng lại đúng tab trang tính (màu, khối, viền) ---------- */

const td = (
  text: string,
  cls = "",
  attrs: Record<string, string | number> = {},
) => h("td", { class: cls, text, ...attrs });
const th = (
  text: string,
  cls = "",
  attrs: Record<string, string | number> = {},
) => h("th", { class: cls, text, scope: "col", ...attrs });

/** Dòng chữ xanh dương trên cùng của tab (ghi chú chuyển khoản + cảm ơn), "[ ADS-NOLIMIT.AGENCY ]" tô xanh lá. */
const banner = (note: string) => {
  const lines = note
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!lines.length) return null;
  return h(
    "div",
    { class: "xl-note" },
    ...lines.map((line) => {
      const m = /^(.*?)(ADS-NOLIMIT\.AGENCY)(.*)$/i.exec(line);
      return m
        ? h("p", {}, m[1], h("span", { class: "xl-brand", text: m[2] }), m[3])
        : h("p", { text: line });
    }),
  );
};

/** Mọi ngày của tháng YYYY-MM (giống cột ngày trên trang tính). */
/** "2026-11" → "11" (vi) / "11/2026" (en) cho nhãn "Tổng chi tiêu tháng …" */
const monthLabel = (ym: string) => (/^\d{4}-\d{2}$/.test(ym) ? (lang === "en" ? `${ym.slice(5, 7)}/${ym.slice(0, 4)}` : String(Number(ym.slice(5, 7)))) : "");

const monthDays = (ym: string): string[] => {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return [];
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);
};

/** Hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
const todayVn = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

const topupTable = (r: AdReport) => {
  // Báo cáo mới: hiện đúng từng dòng như trang tính (ô trống thì để trống, có "0 đ" thì ghi 0đ).
  const exact = r.topups.some((t) => t.date && t.blank !== undefined);
  const labels = r.topups.filter((t) => !t.date);
  const byDate = new Map<string, number>();
  r.topups.filter((t) => t.date).forEach((t) => byDate.set(t.date, (byDate.get(t.date) ?? 0) + t.amount));
  const today = todayVn();
  const rows = [
    ...labels.map((t) =>
      h("tr", { class: t.amount < 0 ? "xl-red" : "xl-g1" }, td(t.label, "xl-label"), td(money(t.amount))),
    ),
    ...(exact
      ? r.topups
          .filter((t) => t.date)
          .map((t) => h("tr", {}, td(dmy(t.date), "xl-date"), td(t.blank ? "" : money(t.amount))))
      : []),
    // Báo cáo cũ: ngày đã qua không nạp ghi 0đ; hôm nay và các ngày tới chỉ ghi khi có nạp.
    ...(exact ? [] : monthDays(r.month)).map((d) => {
      const amt = byDate.get(d) ?? 0;
      const text = amt !== 0 ? money(amt) : d < today ? money(0) : "";
      return h("tr", {}, td(dmy(d), "xl-date"), td(text));
    }),
  ];
  return h(
    "table",
    { class: "xl-t xl-topup" },
    h("caption", { class: "visually-hidden", text: T.topupBlock }),
    h(
      "thead",
      {},
      h(
        "tr",
        {},
        th(T.topupBlock.toUpperCase(), "xl-g1 xl-title", { colspan: 2 }),
      ),
      h(
        "tr",
        {},
        th(T.date.toUpperCase(), "xl-g2"),
        th(T.amount.toUpperCase(), "xl-g2"),
      ),
    ),
    h("tbody", {}, ...rows),
  );
};

/** Khách thuê TKQC: bảng ngày chỉ có NGÀY + CHI TIÊU (giống tab trang tính của khách thuê). */
const daysTableRent = (r: AdReport) =>
  h(
    "div",
    { class: "xl-scroll", tabindex: 0, role: "region", "aria-label": T.tableLabel },
    h(
      "table",
      { class: "xl-t xl-days xl-days--rent" },
      h(
        "thead",
        {},
        h("tr", {}, th(`NAME TKQC : ${r.accountName}`, "xl-g2 xl-name", { colspan: 2 })),
        h("tr", {}, th(T.date.toUpperCase(), "xl-g2 xl-daycol", { rowspan: 2 }), th(T.spend.toUpperCase(), "xl-g2")),
        h("tr", { class: "xl-y" }, td(money(r.totals.spend))),
      ),
      h(
        "tbody",
        {},
        ...(r.dayDates.length ? r.dayDates : monthDays(r.month)).map((date) => {
          const d = r.days.find((x) => x.date === date);
          return h(
            "tr",
            {},
            h("th", { scope: "row", class: "xl-date xl-daycol", text: dmy(date) }),
            td(d ? money(d.spend) : ""),
          );
        }),
      ),
    ),
  );

const daysTable = (r: AdReport) => {
  if (state.adAccounts.find((a) => a.id === r.actId)?.reportKind === "rent") return daysTableRent(r);
  const cols = [T.comment, T.inbox, T.data, T.cpd, T.spend].map((x) =>
    x.toUpperCase(),
  );
  const t = r.totals;
  return h(
    "div",
    {
      class: "xl-scroll",
      tabindex: 0,
      role: "region",
      "aria-label": T.tableLabel,
    },
    h(
      "table",
      { class: "xl-t xl-days" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          th(`NAME TKQC : ${r.accountName}`, "xl-g2 xl-name", { colspan: 6 }),
        ),
        h(
          "tr",
          {},
          th(T.date.toUpperCase(), "xl-g2 xl-daycol", { rowspan: 2 }),
          ...cols.map((c) => th(c, "xl-g2")),
        ),
        h(
          "tr",
          { class: "xl-y" },
          td(num(t.comment)),
          td(num(t.inbox)),
          td(num(t.data)),
          td(money(t.cpd)),
          td(money(t.spend)),
        ),
      ),
      h(
        "tbody",
        {},
        ...(r.dayDates.length ? r.dayDates : monthDays(r.month)).map((date) => {
          const d = r.days.find((x) => x.date === date);
          return h(
            "tr",
            {},
            h("th", { scope: "row", class: "xl-date xl-daycol", text: dmy(date) }),
            td(d ? num(d.comment) : ""),
            td(d ? num(d.inbox) : ""),
            td(d ? num(d.data) : ""),
            td(d ? money(d.cpd) : ""),
            td(d ? money(d.spend) : ""),
          );
        }),
      ),
    ),
  );
};

/** Tên ngân hàng trên trang tính ("MB BANK") → mã BIN VietQR. */
const binOf = (name: string): string => {
  const key = (x: string) => x.toUpperCase().replace(/NG[AÂ]N H[AÀ]NG|BANK|\s|-/g, "");
  const k = key(name);
  return banks.find((b) => key(b.short) === k || key(b.short).startsWith(k) || k.startsWith(key(b.short)))?.bin ?? "";
};

const sideBlock = (r: AdReport) => {
  const p = state.payment;
  const sum = h(
    "table",
    { class: "xl-t xl-sum" },
    h(
      "tbody",
      {},
      h(
        "tr",
        { class: "xl-g1" },
        h("th", { scope: "row", text: T.totalTopup.toUpperCase() }),
        td(money(r.totals.topup)),
      ),
      h(
        "tr",
        { class: "xl-y" },
        h("th", { scope: "row", text: T.totalSpend.toUpperCase() }),
        td(money(r.totals.spend)),
      ),
      h(
        "tr",
        { class: "xl-g1" },
        h("th", { scope: "row", text: T.balance.toUpperCase() }),
        td(money(r.totals.balance)),
      ),
    ),
  );
  // Khối ngân hàng lấy đúng như trang tính (vd. MB BANK · TRAN VAN NHAT · 1112289999); báo cáo cũ dùng Cài đặt thanh toán.
  const src = r.bank
    ? {
        name: r.bank.name,
        holder: r.bank.holder,
        account: r.bank.account,
        bin: p && p.accountNumber === r.bank.account ? p.bankBin : binOf(r.bank.name),
      }
    : p
      ? { name: p.bankName, holder: p.accountName, account: p.accountNumber, bin: p.bankBin }
      : null;
  if (!src) return h("div", { class: "xl-side" }, sum);
  const qr = h("div", { class: "xl-qr", role: "img", "aria-label": T.qrAlt });
  try {
    const payload = buildVietQr({ bin: src.bin, account: src.account });
    void QRCode.toString(payload, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 1,
      color: { dark: "#000000ff", light: "#ffffffff" },
    }).then((svg: string) => {
      // SVG do thư viện tạo từ chuỗi VietQR (không chứa dữ liệu người dùng dạng HTML)
      qr.innerHTML = svg;
      qr.querySelector("svg")?.setAttribute("aria-hidden", "true");
    });
  } catch {
    /* thiếu thông tin ngân hàng hợp lệ: bỏ QR */
  }
  const bank = h(
    "table",
    { class: "xl-t xl-bank" },
    h(
      "tbody",
      {},
      h("tr", { class: "xl-bk" }, td(src.name.toUpperCase()), td(src.holder.toUpperCase())),
      h("tr", { class: "xl-bk" }, td(T.account), td(src.account)),
      h("tr", { class: "xl-bk" }, td(T.qr, "", { colspan: 2 })),
      h(
        "tr",
        {},
        h(
          "td",
          { colspan: 2, class: "xl-qrcell" },
          h(
            "div",
            { class: "xl-qrcard" },
            h(
              "div",
              { class: "xl-qrcard-head" },
              h("strong", { text: src.holder.toUpperCase() }),
              h("span", { text: src.account }),
            ),
            qr,
            h("div", { class: "xl-qrcard-foot", text: "VietQR · napas 247" }),
          ),
        ),
      ),
    ),
  );
  return h("div", { class: "xl-side" }, sum, bank);
};

const sheetView = (r: AdReport) =>
  h(
    "div",
    { class: "xl" },
    banner(r.note),
    h(
      "div",
      { class: "xl-grid" },
      topupTable(r),
      h("div", { class: "xl-days-wrap" }, daysTable(r)),
      sideBlock(r),
    ),
  );

/* ---------- Khung xem kiểu ứng dụng Trang tính: phóng to/thu nhỏ, cuộn, tab tài khoản ở chân ---------- */

const ZKEY = "adsnl-xv-zoom";
const CANVAS_REM = 74;
let zoom = 0; // 0 = chưa đặt → vừa màn hình
const readZoom = () => {
  try {
    const z = Number(localStorage.getItem(ZKEY));
    return z >= 0.3 && z <= 2 ? z : 0;
  } catch {
    return 0;
  }
};
const saveZoom = (z: number) => {
  try {
    localStorage.setItem(ZKEY, String(z));
  } catch {
    /* trình duyệt chặn bộ nhớ: bỏ qua */
  }
};

const viewer = (r: AdReport, actId: string) => {
  // Thu nhỏ bằng transform (cả báo cáo co lại như một bức ảnh, bố cục không đổi).
  // Không dùng CSS zoom: Safari iPhone co bảng nhưng không co cột cố định/QR → đè lên nhau.
  const canvas = h("div", { class: "xv-canvas" }, sheetView(r));
  const sizer = h("div", { class: "xv-sizer" }, canvas);
  const view = h(
    "div",
    {
      class: "xv-view",
      tabindex: 0,
      role: "region",
      "aria-label": T.tableLabel,
    },
    sizer,
  );
  let cur = 1;
  const resize = () => {
    sizer.style.width = `${canvas.offsetWidth * cur}px`;
    sizer.style.height = `${canvas.offsetHeight * cur}px`;
  };
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  const label = h("span", { class: "xv-zoom", "aria-live": "polite" });
  const canvasPx = () =>
    CANVAS_REM *
    parseFloat(getComputedStyle(document.documentElement).fontSize || "16");
  const fit = () =>
    Math.max(0.3, Math.min(1, (view.clientWidth - 2) / canvasPx()));
  const apply = (z: number, keep?: { x: number; y: number }) => {
    const old = cur;
    const nz = Math.round(Math.max(0.3, Math.min(2, z)) * 100) / 100;
    cur = nz;
    canvas.style.transform = `scale(${nz})`;
    resize();
    label.textContent = `${Math.round(nz * 100)}%`;
    if (keep) {
      // giữ điểm đang nhìn (giữa 2 ngón tay / giữa khung) đứng yên khi đổi cỡ
      const k = nz / old;
      view.scrollLeft = (view.scrollLeft + keep.x) * k - keep.x;
      view.scrollTop = (view.scrollTop + keep.y) * k - keep.y;
    }
    zoom = nz;
  };
  const center = () => ({
    x: view.clientWidth / 2,
    y: Math.min(view.clientHeight, 300) / 2,
  });
  const btn = (text: string, aria: string, run: () => void) =>
    h("button", { type: "button", "aria-label": aria, text, onclick: run });
  const bar = h(
    "div",
    { class: "xv-bar" },
    btn("−", T.zoomOut, () => {
      apply(zoom - 0.1, center());
      saveZoom(zoom);
    }),
    label,
    btn("+", T.zoomIn, () => {
      apply(zoom + 0.1, center());
      saveZoom(zoom);
    }),
    btn(T.fit, T.fit, () => {
      apply(fit());
      view.scrollLeft = 0;
      saveZoom(0);
    }),
    btn("100%", "100%", () => {
      apply(1, center());
      saveZoom(1);
    }),
    h("span", { class: "xv-hint", text: T.hint }),
  );

  // Chụm 2 ngón để phóng to/thu nhỏ trong khung (không phóng cả trang web)
  let pinch: { d: number; z: number; x: number; y: number } | null = null;
  const dist = (t: TouchList) =>
    Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  view.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        const rect = view.getBoundingClientRect();
        pinch = {
          d: dist(e.touches),
          z: zoom,
          x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left,
          y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top,
        };
      }
    },
    { passive: true },
  );
  view.addEventListener(
    "touchmove",
    (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      apply(pinch.z * (dist(e.touches) / pinch.d), { x: pinch.x, y: pinch.y });
    },
    { passive: false },
  );
  view.addEventListener("touchend", (e) => {
    if (pinch && e.touches.length < 2) {
      pinch = null;
      saveZoom(zoom);
    }
  });
  // Ctrl + lăn chuột trên máy tính
  view.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const rect = view.getBoundingClientRect();
      apply(zoom * (e.deltaY < 0 ? 1.1 : 0.9), {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
      saveZoom(zoom);
    },
    { passive: false },
  );

  const tabs = h(
    "nav",
    { class: "xv-tabs", "aria-label": T.tabs },
    ...state.adAccounts.map((acc) => {
      const rep =
        state.adReports.find(
          (x) => x.actId === acc.id && x.month === r.month,
        ) ?? state.adReports.find((x) => x.actId === acc.id);
      const name = (rep?.tab || acc.label || acc.accountName).trim();
      return h("button", {
        type: "button",
        class: "xv-tab",
        "aria-current": acc.id === actId ? "page" : null,
        text: name,
        title: name,
        onclick: () => go("ads", acc.id),
      });
    }),
  );

  requestAnimationFrame(() => {
    const saved = zoom || readZoom();
    apply(saved || fit());
  });
  return h("div", { class: "xv" }, bar, view, tabs);
};

const renderReport = (actId: string) => {
  listView.hidden = true;
  reportView.hidden = false;
  if (!isLoaded("adAccounts") || !isLoaded("adReports")) return;
  const a = state.adAccounts.find((x) => x.id === actId);
  if (!a) {
    box.replaceChildren(h("p", { class: "muted", text: T.notFound }));
    return;
  }
  const reports = state.adReports.filter((r) => r.actId === actId);
  if (!month || !reports.some((r) => r.month === month))
    month = reports[0]?.month ?? "";
  const r = reports.find((x) => x.month === month);

  const select = h(
    "select",
    { class: "rpt-month", "aria-label": T.month },
    ...reports.map((x) =>
      h("option", { value: x.month, text: `${T.month} ${my(x.month)}` }),
    ),
  );
  (select as HTMLSelectElement).value = month;
  select.addEventListener("change", () => {
    month = (select as HTMLSelectElement).value;
    renderReport(actId);
  });
  const low = a.latest?.low && r?.month === a.latest.month;

  const parts: (Node | null)[] = [
    h(
      "div",
      { class: "rpt-head" },
      h(
        "div",
        {},
        h("h2", { class: "sub-title", text: a.label || a.accountName }),
        h("p", {
          class: "muted small",
          text: a.reportKind === "rent" ? `${a.accountName} · ${T.rentService}` : `${a.accountName} · ${T.service[a.service]}`,
        }),
      ),
      reports.length > 1
        ? select
        : reports.length
          ? h("span", { class: "chip", text: `${T.month} ${my(month)}` })
          : null,
    ),
    low
      ? h("p", { class: "rpt-low" }, icon("bell"), h("span", { text: T.low }))
      : null,
    r ? viewer(r, actId) : h("p", { class: "muted", text: T.noReport }),
    r
      ? h(
          "div",
          { class: "rpt-foot" },
          h(
            "button",
            {
              type: "button",
              class: "btn btn-primary",
              onclick: () => void openAdTopup(a),
            },
            icon("plus"),
            T.addBudget,
          ),
          r.updatedAt
            ? h("p", {
                class: "muted small",
                text: `${T.updated} ${when(r.updatedAt)}`,
              })
            : null,
        )
      : null,
    recentTopups(a),
  ];
  box.replaceChildren(...parts.filter((x): x is Node => x !== null));
};

const render = () => {
  const err = errors.get("adAccounts") ?? errors.get("adReports");
  if (err) {
    loadError(alert, err, () => void reload("adAccounts", "adReports"));
    return;
  }
  alert.replaceChildren();
  const sub = route().sub;
  if (sub) renderReport(sub);
  else renderList();
};

byId("rpt-back").addEventListener("click", (e) => {
  e.preventDefault();
  go("ads");
});

on(["adAccounts", "adReports", "payment", "adTopups"], () => {
  if (isVisible("ads")) render();
  renderBanner();
});

/** Banner đỏ ở Tổng quan khi có TKQC số dư thấp. */
const renderBanner = () => {
  const slot = document.getElementById("ov-low-balance");
  if (!slot) return;
  const low = state.adAccounts.filter((a) => a.latest?.low);
  slot.hidden = low.length === 0;
  if (!low.length) return;
  const btn = h(
    "button",
    {
      type: "button",
      class: "btn btn-sm btn-primary",
      onclick: () => go("ads", low.length === 1 ? low[0].id : ""),
    },
    T.open,
  );
  slot.replaceChildren(
    icon("bell"),
    h("p", {
      text: T.lowBanner(low.map((a) => a.label || a.accountName).join(", ")),
    }),
    btn,
  );
};

register("ads", {
  enter() {
    render();
    void ensure("adAccounts", "adReports", "payment", "adTopups", "adTopupSettings");
  },
});
