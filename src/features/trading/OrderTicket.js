import {
  orderMargin,
  validLeverage,
  execution,
  liquidation,
} from "../../../shared/trading";
import React from "react";
import { View, TextInput } from "react-native";
import { Minus, Plus, ShieldCheck } from "lucide-react-native";
import {
  T,
  B,
  Action,
  row,
  spread,
  input,
  bg,
  white,
  muted,
  border,
  tint,
} from "../../ui";
import { tone, green, red } from "../../ui/format";
import { surface, rule, usd, signed, count, amber, Pair } from "./TradingUI";
import { ExitLevels } from "./ExitLevels";

function Ticket({
  exits,
  deskWeb,
  a,
  side,
  direction,
  qty,
  quantity,
  leverageText,
  setLeverageText,
  msg,
  note,
  ask,
  account,
  free,
}) {
  const color = tone(side),
    n = Number(qty),
    size = account.positions[a.id]?.size || 0,
    leverage = Number(leverageText.replace(",", ".")),
    old = account.positions[a.id];
  const price = execution(a, side);
  const {
    opened,
    delta: cost,
    after,
  } = orderMargin(old, side, n, price, leverage);
  const nextSize = size + n * side;
  const liq = liquidation({
    perp: a.perp,
    size: nextSize,
    margin: after,
    avg: !opened
      ? old?.avg
      : opened === Math.abs(nextSize)
        ? price
        : ((old?.avg || 0) * Math.abs(size) + price * n) / Math.abs(nextSize),
  });
  const valid = !opened || validLeverage(leverage);
  function adjust(value) {
    setLeverageText(value);
    note("");
  }
  function change(q) {
    quantity(
      String(q)
        .replace(/[^0-9]/g, "")
        .slice(0, 6),
    );
    note("");
  }
  return (
    <View
      style={{
        ...surface,
        ...(deskWeb
          ? { gap: 9, padding: 14, borderRadius: 8, flex: 1 }
          : { gap: 12 }),
        justifyContent: "space-between",
      }}
    >
      <View style={spread}>
        <T s={17} f="bold">
          Đặt lệnh {a.id}
        </T>
        <T s={12} c={amber}>
          Trade Demo
        </T>
      </View>
      <View
        style={{ ...row, backgroundColor: bg, borderRadius: 8, padding: 3 }}
      >
        {["Mua / Long", "Bán / Short"].map((t, i) => (
          <B
            key={t}
            on={() => {
              direction(i ? -1 : 1);
              note("");
            }}
            style={{
              flex: 1,
              backgroundColor: side === (i ? -1 : 1) ? color + "2a" : bg,
              paddingVertical: deskWeb ? 7 : 10,
            }}
          >
            <T f="bold" c={side === (i ? -1 : 1) ? color : muted}>
              {t}
            </T>
          </B>
        ))}
      </View>
      <Pair name="Khả dụng" value={usd(free)} />
      <Pair
        name={
          a.perp ? (side > 0 ? "Giá mua · Ask" : "Giá bán · Bid") : "Giá IEX"
        }
        value={usd(price)}
      />
      {old?.perp && (
        <Pair
          name="Thanh lý hiện tại"
          value={usd(liquidation(old))}
          color={amber}
        />
      )}
      <View
        style={{
          ...row,
          backgroundColor: bg,
          borderColor: border,
          borderWidth: 1,
          borderRadius: 9,
          padding: 3,
        }}
      >
        <B label="Giảm số lượng" on={() => change(Math.max(1, n - 1))}>
          <Minus size={18} color={white} />
        </B>
        <TextInput
          accessibilityLabel="Số hợp đồng"
          style={{
            ...input,
            minWidth: 0,
            width: 0,
            flex: 1,
            padding: 6,
            borderWidth: 0,
            textAlign: "center",
          }}
          keyboardType="number-pad"
          value={qty}
          onChangeText={change}
        />
        <T s={12} c={muted}>
          HĐ
        </T>
        <B label="Tăng số lượng" on={() => change(Math.min(100000, n + 1))}>
          <Plus size={18} color={white} />
        </B>
      </View>
      <View style={{ ...row, gap: 6 }}>
        {[1, 5, 10, 25, 50].map((q) => (
          <B
            key={q}
            style={{
              flex: 1,
              padding: 6,
              backgroundColor: n === q ? tint : "#202d3d",
            }}
            on={() => change(q)}
          >
            <T s={12} c={n === q ? green : white}>
              {q}
            </T>
          </B>
        ))}
      </View>
      <View
        style={{ ...rule, gap: deskWeb ? 7 : 10, paddingTop: deskWeb ? 8 : 12 }}
      >
        <View style={spread}>
          <T f="bold" s={14}>
            Đòn bẩy
          </T>
          <View
            style={{
              ...row,
              backgroundColor: bg,
              borderColor: valid ? border : red,
              borderWidth: 1,
              borderRadius: 8,
              paddingRight: 10,
            }}
          >
            <TextInput
              accessibilityLabel="Đòn bẩy"
              keyboardType="decimal-pad"
              selectTextOnFocus
              value={leverageText}
              onChangeText={(v) => {
                if (/^\d*[.,]?\d*$/.test(v)) adjust(v);
              }}
              placeholder="Nhập"
              placeholderTextColor={muted}
              style={{
                ...input,
                textAlign: "right",
                borderWidth: 0,
                width: 82,
                padding: 8,
                color: valid ? green : red,
                fontFamily: "bold",
              }}
            />
            <T c={muted}>×</T>
          </View>
        </View>
        <View style={{ ...row, gap: 5 }}>
          {[1, 2, 5, 10, 20].map((l) => (
            <B
              key={l}
              label={"Đòn bẩy " + l + "×"}
              on={() => adjust(String(l))}
              style={{
                flex: 1,
                paddingHorizontal: 0,
                paddingVertical: deskWeb ? 6 : 8,
                borderWidth: 1,
                borderColor: leverage === l ? green : border,
                backgroundColor: leverage === l ? tint : bg,
              }}
            >
              <T s={13} f="bold" c={leverage === l ? green : muted}>
                {l}×
              </T>
            </B>
          ))}
        </View>
        {!valid ? (
          <T s={12} c={red}>
            Nhập đòn bẩy từ 1×.
          </T>
        ) : !opened && n > 0 ? (
          <T s={12} c={muted}>
            Giảm vị thế theo ký quỹ hiện có.
          </T>
        ) : (
          validLeverage(leverage) && (
            <Pair name="Ký quỹ mỗi HĐ" value={usd(price / leverage)} />
          )
        )}
      </View>
      {a.perp && <ExitLevels model={exits} />}
      <View
        style={{ ...rule, gap: deskWeb ? 6 : 9, paddingTop: deskWeb ? 8 : 12 }}
      >
        <Pair name="Giá trị lệnh" value={usd(price * n)} />
        {valid && Number.isFinite(liq) && (
          <Pair name="Thanh lý dự kiến" value={usd(liq)} color={amber} />
        )}
        <Pair
          name="Thay đổi ký quỹ"
          value={valid ? signed(cost) + " USD" : "—"}
        />
        <Pair
          name="Vị thế sau lệnh"
          value={count(size + n * side) + " HĐ"}
          color={tone(size + n * side)}
        />
      </View>
      <Action title="Xem lại lệnh" color={color} on={() => ask()} />
      {!!msg && (
        <T s={13} c={red}>
          {msg}
        </T>
      )}
      {!!size && (
        <B on={() => ask(-Math.sign(size), Math.abs(size))}>
          <T c={white}>Đóng vị thế ({size})</T>
        </B>
      )}
      <View style={{ ...row, gap: 6 }}>
        <ShieldCheck color={muted} size={15} />
        <T s={11} c={muted}>
          Mô phỏng, không dùng tiền thật
        </T>
      </View>
    </View>
  );
}

export { Ticket };
