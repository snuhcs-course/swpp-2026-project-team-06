import { T, tokens } from "@farmclub/ui";
import { INFORMATION_LABELS, type PublicationInformationInput } from "@farmclub/api";
import { useContext, useEffect, useRef } from "react";
import { Pressable, TextInput, View } from "react-native";
import { FieldFeedback, FieldFeedbackContext } from "./FieldFeedback";

const categories = [["CITRUS", "감귤류"], ["SWEET_POTATO", "고구마"], ["OTHER", "기타"]] as const;
/** FB-06: explicit facts stay editable privately; no inferred defaults or automatic confirmation. */
export function PublicationInformationEditor({ value, onChange, disabled, legacy }: {
  value: PublicationInformationInput;
  onChange: (value: PublicationInformationInput) => void;
  disabled: boolean;
  legacy: boolean;
}) {
  const feedback = useContext(FieldFeedbackContext);
  const inputs = useRef<Record<string, { focus?: () => void } | null>>({});
  const first = Object.keys(feedback.fields)[0];
  const focusAttempt = feedback.attempt ?? feedback.fields;
  useEffect(() => {
    if (!first?.startsWith("publicationInformation.")) return;
    const timer = setTimeout(() => inputs.current[first]?.focus?.(), 0);
    return () => clearTimeout(timer);
  }, [focusAttempt]);
  const change = (key: keyof PublicationInformationInput, next: string | boolean | null) => {
    feedback.clear("publicationInformation." + key);
    onChange({ ...value, [key]: next, ...(key === "confirm" ? {} : { confirm: false }) });
  };
  const message = (field: string) => feedback.fields[field]
    ? <View accessibilityRole="alert"><T variant="caption" color={tokens.color.error}>{feedback.fields[field]}</T></View> : null;
  const field = (key: "categoryOtherLabel" | "qualitySummary" | "packagingSummary" | "measuredBrixOn", max: number,
    placeholder: string, multiline = false) => {
    const path = "publicationInformation." + key, label = INFORMATION_LABELS[path];
    return <FieldFeedback field={path} outline={false}>
      <View style={{ gap: 6 }}>
        <T variant="sub" weight="semibold">{label}{key === "measuredBrixOn" ? " (선택)" : " *"}</T>
        <TextInput ref={node => { inputs.current[path] = node; }} accessibilityLabel={label}
          aria-invalid={!!feedback.fields[path]} value={value[key] ?? ""} onChangeText={text => change(key, [...text].slice(0, max).join("") || null)}
          editable={!disabled} multiline={multiline} placeholder={placeholder}
          placeholderTextColor={tokens.color.textMuted}
          style={{ fontFamily: tokens.fontFamily, fontSize: 16, color: tokens.color.text,
            minHeight: multiline ? 92 : 44, textAlignVertical: "top", padding: 12,
            backgroundColor: disabled ? tokens.color.surface : tokens.color.background,
            borderWidth: feedback.fields[path] ? 2 : 1,
            borderColor: feedback.fields[path] ? tokens.color.error : tokens.color.textMuted,
            borderRadius: tokens.radius.sm }} />
        {message(path)}
        {multiline ? <T variant="caption" muted>{[...(value[key] ?? "")].length}/1,000자</T> : null}
      </View>
    </FieldFeedback>;
  };
  return <View testID="publication-information-editor" style={{ gap: 20 }}>
    <T variant="heading">판매 전 확인할 정보</T>
    {legacy ? <T variant="caption" muted>기존 상품은 정보를 보완할 수 있어요. 보완 전에도 기존 판매 상태는 유지돼요.</T> : null}
    <FieldFeedback field="publicationInformation.categoryCode" outline={false}>
      <View style={{ gap: 8 }}>
        <T variant="sub" weight="semibold">품목 분류 *</T>
        <View accessibilityRole="radiogroup" accessibilityLabel="품목 분류" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {categories.map(([code, label], index) => <Pressable key={code} accessibilityRole="radio"
            ref={node => { if (index === 0) inputs.current["publicationInformation.categoryCode"] = node; }}
            accessibilityLabel={label} aria-checked={value.categoryCode === code} accessibilityState={{ checked: value.categoryCode === code, disabled }}
            disabled={disabled} onPress={() => change("categoryCode", code)}
            style={{ minHeight: 44, paddingVertical: 10, paddingHorizontal: 16, borderWidth: 1,
              borderColor: value.categoryCode === code ? tokens.color.accent : tokens.color.textMuted,
              backgroundColor: value.categoryCode === code ? tokens.color.surface : tokens.color.background,
              borderRadius: tokens.radius.sm }}>
            <T weight={value.categoryCode === code ? "bold" : "regular"}>{value.categoryCode === code ? "✓ " : ""}{label}</T>
          </Pressable>)}
        </View>
        {message("publicationInformation.categoryCode")}
      </View>
    </FieldFeedback>
    {value.categoryCode === "OTHER" ? field("categoryOtherLabel", 100, "실제 작물명을 적어 주세요.") : null}
    {field("qualitySummary", 1000, value.categoryCode === "SWEET_POTATO"
      ? "실제로 확인한 크기·선별·식감·용도 중 한 가지 이상을 적어 주세요."
      : "실제로 확인한 크기·선별·용도 등 한 가지 이상을 적어 주세요.", true)}
    {field("packagingSummary", 1000, "상자·완충재·담는 방식 등 실제 구성을 적어 주세요.", true)}
    {field("measuredBrixOn", 10, "YYYY-MM-DD")}
    <T variant="caption" muted>당도는 선택이에요. 새 측정 당도를 적었다면 실제 측정일을 적어 주세요. 등록일로 대신하지 않아요. 자료의 예상값은 측정값으로 자동 확정하지 않아요.</T>
    <FieldFeedback field="publicationInformation.confirm" outline={false}>
      <View style={{ gap: 8 }}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel="상품 사실 직접 확인"
          ref={node => { inputs.current["publicationInformation.confirm"] = node; }}
          aria-checked={!!value.confirm} accessibilityState={{ checked: !!value.confirm, disabled }} disabled={disabled}
          onPress={() => change("confirm", !value.confirm)}
          style={{ flexDirection: "row", gap: 10, minHeight: 44, paddingVertical: 8 }}>
          <T weight="bold">{value.confirm ? "☑" : "☐"}</T>
          <T variant="sub" style={{ flex: 1 }}>상품명·품목·원산지·품질·포장·보관·당도·운임 정보를 직접 확인했어요.</T>
        </Pressable>
        {message("publicationInformation.confirm")}
        <T variant="caption" muted>관련 사실을 바꾸면 다시 확인해 주세요. 임시 저장은 확인 전에도 할 수 있어요.</T>
      </View>
    </FieldFeedback>
  </View>;
}
