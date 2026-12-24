import { stocks } from "../../shared/instruments";
import AppDialog from "./AppDialog";
import Profile, { Avatar } from "../features/account/Profile";
import { Market } from "../features/market/MarketScreen";
import RiskScreen from "../features/risk/RiskScreen";
import NewsScreen from "../features/news/NewsScreen";
import { NewsStrip } from "../features/news/NewsStrip";
import { useNews } from "../features/news/useNews";
import React, { useState } from "react";
import { View, ScrollView, useWindowDimensions, Platform } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useEquitySearch } from "../features/market/useEquitySearch";
import { Star, Search, Info } from "lucide-react-native";
import { useMarket } from "../features/market/useMarket";
import { green, money } from "../ui/format";
import {
  T,
  B,
  Logo,
  Action,
  Change,
  row,
  spread,
  box,
  muted,
  border,
  panel,
} from "../ui";
import { Trade } from "../features/trading/Desk";
import { Portfolio } from "../features/trading/Portfolio";
import { Ticker } from "../features/trading/MarketStrip";
import Navigation, { tabs } from "./Navigation";
import ChartPanel from "./ChartPanel";
import { useAccount } from "../features/account/useAccount";
import { useOrderTicket } from "../features/trading/useOrderTicket";
import { portfolioSnapshot } from "../features/trading/portfolioSnapshot";
import CloseNotice from "../features/trading/CloseNotice";
const messages = {
  missing_keys: "Chưa cấu hình khóa Alpaca",
  offline: "Mất kết nối máy chủ giá",
  connecting: "Đang kết nối Alpaca",
  rejected: "Alpaca từ chối kết nối",
  loading: "Đang tải giá IEX",
  online: "Alpaca IEX",
};
export default function Home({ user, logout }) {
  const [riskAsset, setRiskAsset] = useState(
    stocks.find((s) => s.id === "MSFT"),
  );

  const { width: w, height: h } = useWindowDimensions(),
    mobile = w < 760,
    stack = w < 1000,
    pad = mobile ? 15 : 24;
  const [page, go] = useState(0),
    [id, select] = useState("NVDA"),
    [r, range] = useState(0),
    [line, setLine] = useState(false),
    [big, expand] = useState(false),
    [modal, show] = useState(""),
    [query, search] = useState(""),
    [msg, note] = useState(""),
    [tick, refresh] = useState(0);
  const scroll = React.useRef();
  const news = useNews();
  const [article, selectArticle] = useState(null);
  const lastEquity = React.useRef("NVDA");
  const jump = (p, story = null, equity = null) => {
    if (page === 0) lastEquity.current = id;
    if (p === 0 && page !== 0) select(equity || lastEquity.current);
    if (p === 4) selectArticle(story);
    go(p);
    expand(false);
    note("");
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const { portfolio, account, watch, ready, mutate, syncFailed } = useAccount(
    user,
    page,
  );
  const equitySearch = modal === "search" && page !== 1 && page !== 3;
  const { directory, directoryError, results } = useEquitySearch(
    equitySearch,
    query,
  );
  const legacy = (key) =>
    !!account.positions[key]?.size && !account.positions[key].perp;
  const perp = page === 1 && !legacy(id);
  const deskWeb = page === 1 && !mobile && !big && Platform.OS === "web";
  const { feed, perps, xyzReady, data, status, error } = useMarket(
    id,
    r,
    tick,
    perp,
    page === 0 ? id : null,
  );
  const {
    spots,
    hasContract,
    all,
    a,
    live,
    fresh,
    positions,
    priced,
    pnl,
    margin,
    balance,
    free,
  } = portfolioSnapshot({
    watch,
    id,
    directory,
    feed,
    perps,
    legacy,
    page,
    perp,
    status,
    account,
  });
  const pick = (s) => {
    if (page === 3) {
      setRiskAsset(s);

      search("");
      show("");
      jump(3);
      return;
    }
    select(s.id);
    show("");
    search("");
    jump(page >= 2 ? 0 : page, null, s.id);
  };
  const toggle = (s) =>
    mutate("watch", { id: s.id }).catch(() => show("storage"));
  const {
    exits,
    receipt,
    setReceipt,
    qty,
    quantity,
    leverageText,
    setLeverageText,
    side,
    direction,
    order,
    ask,
    submit,
  } = useOrderTicket({
    version: portfolio.version,
    account,
    id,
    ready,
    fresh,
    a,
    perp,
    pnl,
    show,
    note,
    mutate,
  });
  const nav = <Navigation {...{ mobile, w, page, jump }} />;
  const stockRow = (s, searching = false) => (
    <B
      key={s.id}
      on={() => pick(s)}
      style={{
        ...row,
        paddingVertical: 11,
        paddingHorizontal: 10,
        gap: 10,
        backgroundColor: s.id === id ? "#1a3034" : "transparent",
        borderRadius: 10,
      }}
    >
      <Logo a={s} size={34} />
      <View style={{ flex: 1, gap: 3 }}>
        <T f="bold">{s.id}</T>
        <T s={11} c={muted}>
          {s.name}
        </T>
      </View>
      <T f="bold" s={14}>
        {s.p ? money(s.p) : "—"}
      </T>
      {searching &&
      (!s.perp || stocks.some((x) => x.id === s.id) || directory?.has(s.id)) ? (
        <B label="Theo dõi" on={() => toggle(s)}>
          <Star
            size={19}
            color={watch.includes(s.id) ? "#ffc457" : muted}
            fill={watch.includes(s.id) ? "#ffc457" : "none"}
          />
        </B>
      ) : (
        <Change a={s} pill />
      )}
    </B>
  );
  const chart = (
    <ChartPanel
      layout={{ deskWeb, mobile, stack, big, w, h }}
      instrument={{ a, id, perp, directory, watch, xyzReady, hasContract }}
      controls={{ r, range, line, expand, setLine, side }}
      {...{ page, show, toggle, jump, data, error }}
    />
  );
  const desk = {
    exits,
    chart,
    big,
    stack: deskWeb ? false : stack,
    h,
    w,
    deskWeb,
    account,
    balance,
    pnl,
    margin,
    free,
    a,
    all: spots,
    watch,
    positions,
    side,
    direction,
    qty,
    quantity,
    leverageText,
    setLeverageText,
    msg,
    note,
    ask,
    open: (s) => {
      if (s) select(s.id);
      jump(1);
    },
  };
  const frame = {
    width: "100%",
    maxWidth: 1800,
    paddingHorizontal: mobile ? 10 : 20,
    alignSelf: "center",
  };
  return (
    <>
      <View style={{ borderBottomWidth: 1, borderColor: border }}>
        <View style={{ ...frame, ...spread, height: mobile ? 60 : 74 }}>
          <B on={() => jump(0)} style={{ padding: 0, gap: 9 }}>
            <Svg width={34} height={33} viewBox="0 0 36 34">
              <Path
                fill={green}
                d="M1 32V10L9 2v22zM12 2h7l6 12V7l8-6v30h-7L12 10z"
              />
              <Path fill="#2aa58f" d="M12 15l8 12-8 6z" />
            </Svg>
            <T f="heavy" s={25} style={{ letterSpacing: -1 }}>
              Neva
            </T>
          </B>
          {!mobile && nav}
          <View style={{ ...row, gap: mobile ? 10 : 18 }}>
            <B
              label="Tìm kiếm"
              on={() => show("search")}
              style={{
                backgroundColor: panel,
                borderColor: border,
                borderWidth: 1,
                paddingHorizontal: 12,
                height: 39,
              }}
            >
              <Search color={muted} size={18} />
              {w > 1140 && (
                <T c={muted} s={13} style={{ width: 150 }}>
                  {page === 1 ? "Tìm hợp đồng..." : "Tìm mã cổ phiếu..."}
                </T>
              )}
            </B>
            <B
              label="Hồ sơ cá nhân"
              on={() => show("account")}
              style={{ padding: 2, borderRadius: 24 }}
            >
              <Avatar email={user.email} profile={portfolio.profile} />
            </B>
          </View>
        </View>
      </View>
      <NewsStrip
        frame={frame}
        mobile={mobile}
        items={news.items}
        open={(story) => jump(4, story)}
      />
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          paddingBottom: deskWeb || page === 4 ? 12 : 36,
        }}
      >
        <View
          style={{
            ...frame,
            gap: deskWeb ? 9 : 12,
            paddingTop: deskWeb ? 9 : 14,
          }}
        >
          {page === 4 ? (
            <NewsScreen
              news={news}
              watch={watch}
              go={pick}
              selected={article}
              select={(story) => jump(4, story)}
            />
          ) : (
            <>
              {page !== 0 && (
                <View style={{ ...spread, flexWrap: "wrap", gap: 6 }}>
                  {page === 1 && !mobile ? (
                    <View style={{ flex: 1, marginRight: 16 }}>
                      <Ticker
                        all={all.filter((s) => s.p > 0)}
                        pick={pick}
                        selected={id}
                      />
                    </View>
                  ) : (
                    <T
                      s={mobile ? 21 : 27}
                      f="bold"
                      style={{ letterSpacing: -0.65 }}
                    >
                      {page === 3 ? "Giám sát bất thường" : tabs[page]}
                    </T>
                  )}
                  {page === 3 ? (
                    <View style={{ ...row, gap: 7 }}>
                      <View
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 4,
                          backgroundColor: green,
                        }}
                      />
                      <T s={12} c={muted}>
                        Sau phiên
                      </T>
                    </View>
                  ) : (
                    <B on={() => show("info")} style={{ padding: 3 }}>
                      <View
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 5,
                          backgroundColor: live ? green : "#f7bf61",
                        }}
                      />
                      <T s={12} c={muted}>
                        {perp ? "XYZ · Hyperliquid" : messages[status]}
                      </T>
                      <Info color={muted} size={15} />
                    </B>
                  )}
                </View>
              )}
              {page === 1 && a.time && (!deskWeb || !fresh()) && (
                <T c={fresh() ? muted : "#ffc367"} s={12}>
                  {perp
                    ? "Mark · XYZ"
                    : live
                      ? "IEX"
                      : "Đã ngắt kết nối · Giá cuối"}{" "}
                  · {id} · {new Date(a.time).toLocaleString("vi-VN")}{" "}
                  {!fresh() ? " · Tạm khóa đặt lệnh" : ""}
                </T>
              )}
              {page === 3 ? (
                <RiskScreen
                  key={riskAsset.id}
                  asset={riskAsset}
                  chooseAsset={() => show("search")}
                  quotes={all}
                  select={setRiskAsset}
                  live={live}
                />
              ) : page === 1 && perp && (!xyzReady || !hasContract) ? (
                <View style={{ ...box, padding: 20, gap: 14 }}>
                  <T>
                    {xyzReady
                      ? id +
                        " chưa có hợp đồng vĩnh cửu đang hoạt động trên XYZ."
                      : "Đang đồng bộ danh mục hợp đồng XYZ…"}
                  </T>
                  <Action title="Chọn hợp đồng" on={() => show("search")} />
                </View>
              ) : (page === 1 || page === 2) &&
                (!priced ||
                  (page === 1 &&
                    !(a.p > 0 && a.ask > 0 && a.bid > 0) &&
                    perp)) ? (
                <View style={{ ...box, padding: 20, gap: 14 }}>
                  <T>Đang chờ báo giá để định giá vị thế và hợp đồng…</T>
                  <Action title="Chọn mã" on={() => show("search")} />
                </View>
              ) : !feed && !perp && page !== 0 && page !== 2 ? (
                <View style={{ ...box, padding: 22, gap: 16 }}>
                  <T f="bold" s={19}>
                    Chưa có giá thị trường
                  </T>
                  <T c={muted}>
                    {status === "missing_keys"
                      ? "Thêm khóa Alpaca vào .env trên máy chủ và khởi động lại API."
                      : "Kiểm tra kết nối và máy chủ giá (npm run api)."}
                  </T>
                  <Action title="Kết nối lại" on={() => refresh(tick + 1)} />
                </View>
              ) : page === 2 ? (
                <Portfolio {...desk} syncFailed={syncFailed} />
              ) : page === 1 ? (
                <Trade {...desk} />
              ) : (
                <Market {...desk} {...{ id, pick, toggle }} />
              )}
            </>
          )}
        </View>
      </ScrollView>
      {mobile && nav}
      {receipt && (
        <CloseNotice
          fill={receipt}
          mobile={mobile}
          dismiss={() => setReceipt(null)}
        />
      )}
      {modal === "account" && (
        <Profile
          email={user.email}
          portfolio={portfolio}
          close={() => show("")}
          save={(body) => mutate("profile", body)}
          logout={logout}
          value={!priced ? null : balance}
          goPortfolio={() => {
            show("");
            jump(2);
          }}
        />
      )}
      <AppDialog
        {...{ modal, show, page }}
        lookup={{
          query,
          search,
          results,
          spots,
          all,
          stockRow,
          equitySearch,
          directory,
          directoryError,
        }}
        review={{ a, perp, order, account, margin, free, ready, submit, fresh }}
        source={{ message: messages[status], reload: () => refresh(tick + 1) }}
      />
    </>
  );
}
