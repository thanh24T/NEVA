import React, { useState } from "react";
import {
  View,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Check, ChevronDown, Layers, Search, X } from "lucide-react-native";
import { B, T, Logo, border, muted, spread, row, panel, input } from "../../ui";
import { green } from "../../ui/format";
import { stocks } from "../../../shared/instruments";
import logos from "../../ui/logos.json";

function Mark({ id }) {
  if (!id) return <Layers size={17} color={muted} />;
  return (
    <Logo
      size={logos[id] ? 21 : 29}
      a={stocks.find((s) => s.id === id) || { id, color: "#34475b" }}
    />
  );
}
export default function TradeSymbolPicker({ history, value, on }) {
  const [visible, setVisible] = useState(false),
    [query, setQuery] = useState("");
  const { width, height } = useWindowDimensions();
  const phone = width < 600;
  const counts = new Map([["", 0]]);
  for (const f of history) {
    if (!counts.has(f.id)) counts.set(f.id, 0);
    if (f.kind === "Funding") continue;
    counts.set("", counts.get("") + 1);
    counts.set(f.id, (counts.get(f.id) || 0) + 1);
  }
  const matches = [...counts].filter(([id]) =>
    id.toUpperCase().includes(query.trim().toUpperCase()),
  );
  const close = () => {
    setVisible(false);
    setQuery("");
  };
  return (
    <>
      <B
        label="Chọn mã phân tích"
        on={() => setVisible(true)}
        style={{
          ...spread,
          minHeight: 38,
          paddingHorizontal: 11,
          minWidth: phone ? 0 : 154,
          borderColor: value ? green : border,
          borderWidth: 1,
          maxWidth: "100%",
        }}
      >
        <Mark id={value} />
        <T s={13} f="bold" style={{ flexShrink: 1 }}>
          {value || "Tất cả mã"}
        </T>
        <ChevronDown size={15} color={muted} />
      </B>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: phone ? "flex-end" : "center",
            backgroundColor: "rgba(3,8,15,0.72)",
          }}
        >
          <Pressable
            accessible={false}
            onPress={close}
            style={{ position: "absolute", inset: 0 }}
          />
          <View
            style={{
              backgroundColor: panel,
              borderColor: border,
              borderWidth: 1,
              width: phone ? "100%" : 400,
              maxHeight: height * 0.77,
              borderRadius: 16,
              padding: 16,
              gap: 12,
              paddingBottom: phone ? 28 : 16,
            }}
          >
            <View style={spread}>
              <T f="bold" s={17}>
                Chọn mã giao dịch
              </T>
              <B label="Đóng danh sách mã" on={close}>
                <X color={muted} size={19} />
              </B>
            </View>
            {counts.size > 6 && (
              <View style={{ ...row, ...inputBox }}>
                <Search size={17} color={muted} />
                <TextInput
                  accessibilityLabel="Tìm mã đã giao dịch"
                  placeholder="Tìm mã đã giao dịch"
                  placeholderTextColor={muted}
                  value={query}
                  onChangeText={setQuery}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={{ ...input, flex: 1, fontSize: 14, borderWidth: 0 }}
                />
              </View>
            )}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 4 }}
            >
              {matches.map(([id, count]) => (
                <B
                  key={id || "all"}
                  label={"Lọc theo " + (id || "tất cả mã")}
                  active={id === value}
                  style={{ minHeight: 48, paddingHorizontal: 12, gap: 10 }}
                  on={() => {
                    on(id);
                    close();
                  }}
                >
                  <View style={{ width: 30, alignItems: "center" }}>
                    <Mark id={id} />
                  </View>
                  <T f="bold" style={{ flex: 1 }}>
                    {id || "Tất cả mã"}
                  </T>
                  <T s={12} c={muted}>
                    {count} lệnh
                  </T>
                  <View style={{ width: 18 }}>
                    {id === value && <Check color={green} size={18} />}
                  </View>
                </B>
              ))}
              {!matches.length && (
                <T c={muted} style={{ padding: 12 }}>
                  Không tìm thấy mã đã giao dịch.
                </T>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
const inputBox = {
  backgroundColor: input.backgroundColor,
  borderColor: border,
  borderWidth: 1,
  borderRadius: 9,
  paddingLeft: 12,
};
