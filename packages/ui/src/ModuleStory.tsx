import { SourceGuidedStory } from "./SourceGuidedStory";
import { getSourceStoryDesign } from "./sourceStoryDesign";
import type { ReactNode } from "react";
import {
  Image,
  View,
  type ImageSourcePropType,
  type TextStyle,
} from "react-native";
import { T } from "./Text";
import { SourcePhoto } from "./SourcePhoto";
import { IllustrationBackdrop } from "./IllustrationBackdrop";
import { tokens } from "./tokens";
export const SOURCE_MODULES = [
  ["hero", "상품 소개"],
  ["summary", "상품 소개 보충"],
  ["composition", "상품 구성"],
  ["pieceCount", "수량 안내"],
  ["taste", "맛과 향"],
  ["specification", "규격"],
  ["sizePhoto", "크기 참고"],
  ["crossSectionPhoto", "속 모습"],
  ["qualityEvidence", "품질 확인"],
  ["productionProcess", "재배와 선별"],
  ["packagePhoto", "포장 모습"],
  ["delivery", "배송 안내"],
  ["storage", "보관 방법"],
  ["appearanceFaq", "생김새 안내"],
  ["support", "문의 안내"],
  ["farmStory", "농가 이야기"],
  ["farmPhotos", "농가 사진"],
  ["farmUpdates", "농가 소식"],
] as const;

export type StoryModule = {
  id: string;
  texts: { fieldKey: string; value: string }[];
  photos: { uri: string; alt: string }[];
  illustrationId?: string | null;
};
export type StoryEditing = {
  hiddenSectionIds: string[];
  revealedModuleId?: string | null;
  sectionControl: (id: string, title: string) => ReactNode;
  active: (id: string) => boolean;
  text: (module: StoryModule, index: number, style: TextStyle) => ReactNode;
  photos: (module: StoryModule, content: ReactNode) => ReactNode;
  wrap: (module: StoryModule, content: ReactNode) => ReactNode;
};
const illustrations: Record<string, ImageSourcePropType> = {
  "hand-citrus-small": require("../assets/source/outline-small.display.webp"),
  "hand-citrus-medium": require("../assets/source/outline-medium.display.webp"),
  "hand-citrus-large": require("../assets/source/outline-large.display.webp"),
};
const groups = [
  {
    id: "composition",
    title: "받으실 구성",
    modules: ["composition", "pieceCount"],
    icon: require("../assets/source/headings/composition.display.webp"),
  },
  {
    id: "taste",
    title: "맛과 크기",
    modules: ["taste", "specification", "sizePhoto", "crossSectionPhoto"],
    icon: require("../assets/source/headings/taste.display.webp"),
  },
  {
    id: "production",
    title: "품질과 생산 과정",
    modules: ["qualityEvidence", "productionProcess"],
    icon: require("../assets/source/headings/production.display.webp"),
  },
  {
    id: "packing",
    title: "포장과 배송",
    modules: ["packagePhoto", "delivery"],
    icon: require("../assets/source/headings/packing.display.webp"),
  },
  {
    id: "storage",
    title: "보관 방법",
    modules: ["storage"],
    icon: require("../assets/source/headings/storage.display.webp"),
  },
  {
    id: "faq",
    title: "구매 전 확인",
    modules: ["appearanceFaq", "support"],
    icon: require("../assets/source/headings/faq.display.webp"),
  },
  {
    id: "farm",
    title: "농가 이야기",
    modules: ["farmStory", "farmPhotos"],
    icon: require("../assets/source/headings/farm.display.webp"),
  },
  {
    id: "updates",
    title: "농가 소식",
    modules: ["farmUpdates"],
    icon: require("../assets/source/headings/updates.display.webp"),
  },
];
/** Reuse the story heading artwork for module selection controls. */
export function sourceModuleIcon(moduleId: string): ImageSourcePropType | undefined {
  return groups.find(group => group.modules.includes(moduleId))?.icon;
}
// 본문 16(기준표, DEV-293). 모듈마다 18·19·20으로 키우던 것은 16 하나로
const bodyStyle: TextStyle = { fontSize: 16, lineHeight: 26, color: "#242424" };
const heroTextStyle = (fieldKey: string): TextStyle => ({
  ...(fieldKey === "name"
    ? {
        fontSize: 28,
        lineHeight: 36,
        fontWeight: "600" as const,
        letterSpacing: -0.6,
        color: "#484848",
      }
    : bodyStyle),
  textAlign: "center",
});
const hasContent = (module: StoryModule) =>
  module.texts.some((text) => text.value.trim()) ||
  module.photos.length > 0 ||
  !!(module.illustrationId && illustrations[module.illustrationId]);

function Illustration({ id, inset = 16 }: { id: string; inset?: number }) {
  return (
    <View
      testID="source-size-panel"
      style={{
        gap: 8,
        marginTop: 16,
        marginHorizontal: -inset,
        paddingHorizontal: 16,
        paddingVertical: 32,
        overflow: "hidden",
      }}
    >
      <IllustrationBackdrop />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, aspectRatio: 1 }}>
          <Image
            source={illustrations[id]}
            accessibilityLabel="설명용 감귤 크기 일러스트"
            resizeMode="contain"
            style={{ width: "100%", height: "100%" }}
          />
        </View>
        <View style={{ width: 120, gap: 4 }}>
          <T
            weight="bold"
            center
            style={{
              fontSize: 28,
              lineHeight: 36,
              color: tokens.color.onAccent,
            }}
          >
            {
              {
                "hand-citrus-small": "소과",
                "hand-citrus-medium": "중과",
                "hand-citrus-large": "대과",
              }[id]
            }
          </T>
          <T
            style={{ fontSize: 13, lineHeight: 20 }}
            color={tokens.color.onAccent}
            center
          >
            {"기준 손 길이 18cm\n손끝~손목\n비교용 가정"}
          </T>
        </View>
      </View>
    </View>
  );
}

function ModuleSubheading({ children }: { children: string }) {
  return (
    <T accessibilityRole="header" weight="semibold" style={{ fontSize: 18, lineHeight: 26, color: "#555" }}>
      {children}
    </T>
  );
}

function ModuleBody({
  module,
  mediaUrl,
  inset = 16,
  editing,
}: {
  editing?: StoryEditing;
  module: StoryModule;
  mediaUrl: (uri: string) => string;
  inset?: number;
}) {
  const subheading = [
    "pieceCount",
    "specification",
    "sizePhoto",
    "crossSectionPhoto",
    "qualityEvidence",
    "productionProcess",
    "delivery",
    "appearanceFaq",
    "support",
  ].includes(module.id)
    ? SOURCE_MODULES.find(([id]) => id === module.id)?.[1]
    : null;
  const body = (
    <View testID={`source-module-${module.id}`} style={{ gap: 14 }}>
      {subheading ? <ModuleSubheading>{subheading}</ModuleSubheading> : null}
      {module.texts
        .filter((text) => editing || text.value.trim())
        .map((text, i) =>
          editing ? (
            <View key={`${text.fieldKey}-${i}`}>
              {editing.text(module, i, {
                ...bodyStyle,
                ...(module.id === "composition"
                  ? { fontWeight: "600" as const }
                  : {}),
              })}
            </View>
          ) : (
            <T
              key={`${text.fieldKey}-${i}`}
              style={[
                bodyStyle,
                module.id === "composition" && { fontWeight: "600" },
              ]}
            >
              {text.value}
            </T>
          ),
        )}
      {editing
        ? editing.photos(
            module,
            module.photos.map((photo, i) => (
              <SourcePhoto key={i} uri={mediaUrl(photo.uri)} alt={photo.alt} />
            )),
          )
        : module.photos.map((photo, i) => (
            <SourcePhoto viewable key={i} uri={mediaUrl(photo.uri)} alt={photo.alt} />
          ))}
      {module.illustrationId && illustrations[module.illustrationId] ? (
        <Illustration id={module.illustrationId} inset={inset} />
      ) : null}
    </View>
  );
  return editing ? editing.wrap(module, body) : body;
}

export function ModuleStory({
  content,
  mediaUrl = (uri: string) => uri,
  editing,
  design,
  reviewNotes,
  sectionAccessory,
  sectionFooter,
}: {
  /** DEV-452: owner-only control at the end of a section in the read-only page (e.g. the size picture choice). */
  sectionFooter?: (sectionId: string) => ReactNode;
  /**
   * DEV-452: small control at a section heading in the read-only page (e.g. "확인 2 · 고치기").
   * Gets the section id ("intro" for the cover) and its module ids. Not used while editing.
   */
  sectionAccessory?: (sectionId: string, moduleIds: string[], title: string) => ReactNode;
  design?: unknown;
  reviewNotes?: Readonly<Record<string, readonly string[]>>;
  editing?: StoryEditing;
  content: { modules: StoryModule[]; hiddenSectionIds?: string[] };
  mediaUrl?: (uri: string) => string;
}) {
  const sourceDesign = !editing && design !== undefined ? getSourceStoryDesign(content.modules, design) : null;
  if (sourceDesign) return <SourceGuidedStory content={content} design={sourceDesign} mediaUrl={mediaUrl} reviewNotes={reviewNotes} />;
  const hidden = editing?.hiddenSectionIds ?? content.hiddenSectionIds ?? [];
  const introHidden = hidden.includes("intro");
  const introDim =
    introHidden || !!(editing && !["hero", "summary"].some(editing.active));
  const filled = editing ? content.modules : content.modules.filter(hasContent);
  if (!filled.length) return null;
  const hero = filled.find((module) => module.id === "hero");
  const summary = filled.find((module) => module.id === "summary");
  const showHero = !introHidden || editing?.revealedModuleId === "hero";
  const showSummary = !introHidden || editing?.revealedModuleId === "summary";
  const introAccessory = !editing && sectionAccessory ? sectionAccessory("intro", ["hero", "summary"], "상품 소개") : null;
  const heroBody = hero && showHero ? <>
    <View style={{ paddingHorizontal: tokens.space.gutter }}>
      {editing ? editing.photos(hero, hero.photos.map((photo, i) => <SourcePhoto key={i} uri={mediaUrl(photo.uri)} alt={photo.alt} />))
        : hero.photos.map((photo, i) => <SourcePhoto viewable key={i} uri={mediaUrl(photo.uri)} alt={photo.alt} />)}
    </View>
    <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: 24, gap: 16 }}>
      {hero.texts.map((text, i) => {
        if (!editing && !text.value.trim()) return null;
        const showLabel = !!editing && text.fieldKey === "hero";
        return (
          <View key={text.fieldKey} style={showLabel ? { gap: 8 } : undefined}>
            {showLabel ? <ModuleSubheading>상품 소개</ModuleSubheading> : null}
            {editing ? editing.text(hero, i, heroTextStyle(text.fieldKey)) : !editing && introAccessory && hero.texts.findIndex((t) => t.value.trim()) === i ? (
              // DEV-452 (round 3): the button sits on the right of the heading row, like the other sections.
              <View style={{ justifyContent: "center", paddingHorizontal: 72 }}>
                <T center accessibilityRole={text.fieldKey === "name" ? "header" : "text"} style={heroTextStyle(text.fieldKey)}>
                  {text.value}
                </T>
                <View testID="intro-accessory" style={{ position: "absolute", right: 0, top: 0, bottom: 0, justifyContent: "center" }}>{introAccessory}</View>
              </View>
            ) : (
              <T center accessibilityRole={text.fieldKey === "name" ? "header" : "text"} style={heroTextStyle(text.fieldKey)}>
                {text.value}
              </T>
            )}
          </View>
        );
      })}
      {hero.illustrationId && illustrations[hero.illustrationId] ? <Illustration id={hero.illustrationId} inset={tokens.space.gutter} /> : null}
    </View>
  </> : null;
  return (
    <View
      testID="source-detail"
      style={{ backgroundColor: "#fff", paddingBottom: 24 }}
    >
      {(hero || summary) && (editing || !introHidden) ? (
        <View
          testID="source-cover"
          style={{ paddingTop: 12, paddingBottom: 18 }}
        >
          {editing ? <View style={{ position: "absolute", right: tokens.space.gutter, top: 0, zIndex: 1 }}>{editing.sectionControl("intro", "상품 소개")}</View> : null}
          {!editing && introAccessory && !(hero && showHero && hero.texts.some((t) => t.value.trim())) ? <View style={{ paddingHorizontal: tokens.space.gutter, flexDirection: "row", justifyContent: "flex-end" }}>{introAccessory}</View> : null}
          {showHero || showSummary ? (
            <>
              {hero && showHero ? (editing ? editing.wrap(hero, heroBody) : heroBody) : null}
              <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: hero ? 16 : 24, gap: 16 }}>
                {summary && showSummary ? (
                  <View
                    style={{
                      gap: 16,
                    }}
                  >
                    <ModuleBody
                      module={summary}
                      mediaUrl={mediaUrl}
                      inset={tokens.space.gutter}
                      editing={editing}
                    />
                  </View>
                ) : null}
              </View>
            </>
          ) : null}
        </View>
      ) : null}
      {groups.map((group) => {
        const modules = group.modules.flatMap((id) =>
          filled.filter((module) => module.id === id),
        );
        const isHidden = hidden.includes(group.id);
        const dim =
          isHidden || !!(editing && !group.modules.some(editing.active));
        const footer = !editing && !isHidden && sectionFooter ? sectionFooter(group.id) : null;
        if ((!modules.length && !footer) || (!editing && isHidden)) return null;
        return (
          <View
            key={group.id}
            testID={`source-section-${group.id}`}
            style={{ paddingHorizontal: tokens.space.gutter, paddingVertical: 20, gap: 16 }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              {group.icon ? (
                <Image
                  testID={`source-heading-icon-${group.id}`}
                  source={group.icon}
                  accessible={false}
                  aria-hidden
                  resizeMode="contain"
                  style={{
                    width: 36,
                    height: 36,
                    opacity: dim ? 0.35 : 1,
                  }}
                />
              ) : null}
              <T
                accessibilityRole="header"
                style={{
                  opacity: dim ? 0.35 : 1,
                  fontSize: 22,
                  lineHeight: 30,
                  fontWeight: "600",
                  color: "#555",
                  letterSpacing: -0.4,
                  flexShrink: 1,
                }}
              >
                {group.title}
              </T>
              <View
                style={{
                  opacity: dim ? 0.35 : 1,
                  height: 1,
                  minWidth: 12,
                  flexGrow: 1,
                  backgroundColor: "#bbb",
                }}
              />
              {editing?.sectionControl(group.id, group.title)}
              {!editing && sectionAccessory ? sectionAccessory(group.id, group.modules, group.title) : null}
            </View>
            {modules
              .filter((module) => !isHidden || module.id === editing?.revealedModuleId)
              .map((module) => (
                <ModuleBody
                  key={module.id}
                  module={module}
                  mediaUrl={mediaUrl}
                  editing={editing}
                />
              ))}
            {footer}
          </View>
        );
      })}
    </View>
  );
}
