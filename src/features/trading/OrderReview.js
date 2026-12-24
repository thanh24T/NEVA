import React from "react";
import { View, ScrollView, useWindowDimensions } from "react-native";
import { ArrowDownRight, ArrowUpRight, ArrowRight } from "lucide-react-native";
import { B, T, Logo, row, spread, bg, border, muted, white } from "../../ui";
import { money, green, red } from "../../ui/format";
import { orderMargin, execution } from "../../../shared/trading";

const usd = (v) => (v < 0 ? "−" : "") + "$" + money(Math.abs(v));
const delta = (v) => (v > 0 ? "+" : "") + usd(v);
const position = (n) =>
  n
    ? (n > 0 ? "Long " : "Short ") + Math.abs(n).toLocaleString("en-US")
    : "Không có";
function Line({ name, value, color = white }) {
  return (
    <View style={{ ...spread, flexWrap: "wrap", gap: 4 }}>
      <T s={13} c={muted}>
        {name}
      </T>
      <T s={13} f="bold" c={color}>
        {value}
      </T>
    </View>
  );
}
export default function OrderReview({
  a,
  order,
  account,
  margin,
  free,
  ready,
  fresh,
  submit,
  edit,
}) {
  const narrow = useWindowDimensions().width < 380;
  const { n, sign, leverage } = order,
    old = account.positions[a.id],
    size = old?.size || 0;
  const price = execution(a, sign);
  const { opened, delta: cost } = orderMargin(old, sign, n, price, leverage);
  const next = size + n * sign,
    closed = n - opened;
  const realized = closed ? (price - old.avg) * closed * Math.sign(size) : 0;
  const available = free - cost + (a.p - price) * sign * n;
  const action = !size
    ? "Mở vị thế"
    : !next
      ? "Đóng vị thế"
      : size * next < 0
        ? "Đảo vị thế"
        : closed
          ? "Giảm vị thế"
          : "Tăng vị thế";
  const side = sign > 0 ? "Mua" : "Bán",
    color = sign > 0 ? green : red,
    Icon = sign > 0 ? ArrowUpRight : ArrowDownRight;
  const issue = !fresh
    ? "Đang chờ báo giá mới."
    : opened && available < 0
      ? "Không đủ ký quỹ. Hãy sửa lệnh."
      : "";
  const disabled = !ready || !!issue;
  const rows = [
    ["Vị thế", position(size), position(next)],
    ["Tổng ký quỹ", usd(margin), usd(margin + cost)],
    ["Khả dụng", usd(free), usd(available)],
  ];
  return (
    <>
      <ScrollView
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ gap: 14, paddingBottom: 2 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ ...spread, gap: 8 }}>
          <View style={{ ...row, gap: 10, flex: 1 }}>
            <Logo a={a} size={38} />
            <View style={{ flex: 1, gap: 2 }}>
              <T s={18} f="heavy">
                {a.id}
                {a.perp ? " · PERP" : ""}
              </T>
              <T s={12} c={muted}>
                {a.name}
              </T>
            </View>
          </View>
          <View
            style={{
              ...row,
              paddingHorizontal: 10,
              paddingVertical: 7,
              gap: 4,
              borderRadius: 7,
              backgroundColor: color + "1a",
            }}
          >
            <Icon size={16} color={color} />
            <T f="bold" c={color}>
              {side}
            </T>
          </View>
        </View>
        <View
          style={{
            backgroundColor: bg,
            borderRadius: 10,
            padding: 14,
            gap: 10,
          }}
        >
          <View style={{ ...spread, flexWrap: "wrap", gap: 6 }}>
            <T c={muted} s={13}>
              Giá trị lệnh
            </T>
            <T s={narrow ? 19 : 23} f="heavy">
              {usd(price * n)}
            </T>
          </View>
          <View
            style={{
              ...row,
              borderTopWidth: 1,
              borderColor: border,
              paddingTop: 11,
            }}
          >
            {[
              ["Số hợp đồng", n.toLocaleString("en-US")],
              [
                a.perp ? (sign > 0 ? "Giá Ask" : "Giá Bid") : "Giá IEX",
                usd(price),
              ],
              ["Đòn bẩy", Number(leverage.toFixed(4)) + "×"],
            ].map(([label, value], i) => (
              <View
                key={label}
                style={{
                  flex: 1,
                  gap: 4,
                  alignItems: ["flex-start", "center", "flex-end"][i],
                }}
              >
                <T s={narrow ? 11 : 12} c={muted}>
                  {label}
                </T>
                <T f="bold" s={narrow ? 13 : 15} c={i === 2 ? color : white}>
                  {value}
                </T>
              </View>
            ))}
          </View>
        </View>
        <View style={{ gap: 9 }}>
          <Line name="Loại lệnh" value="Thị trường" />
          <Line name="Tác động" value={action} />
          {!!closed && !!opened && (
            <Line
              name="Khối lượng"
              value={"Đóng " + closed + " HĐ, mở " + opened + " HĐ"}
            />
          )}
          <Line name="Thay đổi ký quỹ" value={delta(cost)} />
          {!!closed && (
            <Line
              name="Lãi/lỗ trước phí"
              value={delta(realized)}
              color={realized < 0 ? red : green}
            />
          )}
        </View>
        <View
          style={{
            gap: 10,
            borderTopWidth: 1,
            borderColor: border,
            paddingTop: 12,
          }}
        >
          {[["Tài khoản", "Hiện tại", "Dự kiến"], ...rows].map(
            ([label, before, after], i) => (
              <View key={label} style={{ ...row, gap: 4 }}>
                <T
                  s={narrow ? 11 : 12}
                  f={i ? "medium" : "bold"}
                  c={i ? muted : white}
                  style={{ flex: 0.94 }}
                >
                  {label}
                </T>
                <T
                  s={narrow ? 11 : 12}
                  c={muted}
                  style={{ flex: 1.1, textAlign: "right" }}
                >
                  {before}
                </T>
                {i === 0 ? (
                  <View style={{ width: 12 }} />
                ) : (
                  <ArrowRight size={12} color={muted} />
                )}
                <T
                  s={narrow ? 11 : 12}
                  f="bold"
                  c={
                    !i
                      ? muted
                      : i === 1 && next
                        ? next > 0
                          ? green
                          : red
                        : i === 3 && free < cost
                          ? red
                          : white
                  }
                  style={{ flex: 1.12, textAlign: "right" }}
                >
                  {after}
                </T>
              </View>
            ),
          )}
        </View>
        {order.exits && (
          <>
            <Line
              name="Chốt lời"
              value={order.exits.tp ? usd(order.exits.tp) : "—"}
              color={green}
            />
            <Line
              name="Cắt lỗ"
              value={order.exits.sl ? usd(order.exits.sl) : "—"}
              color={red}
            />
          </>
        )}
        {!!(old?.tp || old?.sl) && (
          <T s={12} c={muted}>
            {size * next > 0
              ? "Giữ TP/SL cho toàn bộ vị thế còn lại."
              : "Hủy TP/SL của vị thế cũ."}
          </T>
        )}
        <T s={12} c={issue ? "#ffc367" : muted} style={{ lineHeight: 18 }}>
          {issue ||
            (a.perp
              ? "Khớp thử theo Bid/Ask mới nhất trên XYZ. Ký quỹ cô lập, chưa tính phí và trượt giá."
              : "Đóng vị thế cũ theo giá IEX mới nhất khi xác nhận.")}
        </T>
      </ScrollView>
      <View style={{ ...row, gap: 10 }}>
        <B
          on={ready ? edit : undefined}
          style={{
            borderWidth: 1,
            borderColor: border,
            paddingVertical: 13,
            flex: 1,
          }}
        >
          <T f="bold" s={13}>
            Sửa lệnh
          </T>
        </B>
        <B
          label={"Xác nhận " + side.toLowerCase()}
          on={disabled ? undefined : submit}
          style={{
            backgroundColor: disabled ? border : color,
            flex: 1.7,
            paddingVertical: 14,
          }}
        >
          <T f="heavy" c={disabled ? muted : bg} s={13}>
            {ready ? "Xác nhận " + side.toLowerCase() : "Đang xử lý…"}
          </T>
        </B>
      </View>
    </>
  );
}
