import { useEffect, useState, type ReactNode } from "react";
import { Image, Linking, Platform, Pressable, Text, View, type TextStyle } from "react-native";
import type { StoryModule } from "./ModuleStory";
import { ViewablePhoto } from "./PrivatePhotos";
import { SOURCE_STORY_THEME as theme, type SourceStoryDesign, type SourceStoryMedia, type SourceStorySection } from "./sourceStoryDesign";
import { tokens } from "./tokens";
import { sourceCountSupplement, sourceMediaPresentation, sourceOptionParts, sourceTextPresentation, type TextPresentation } from "./sourceStoryPresentation";

const webType = Platform.OS === "web" ? { wordBreak: "keep-all", overflowWrap: "anywhere" } as TextStyle : {};
const body: TextStyle = { fontFamily: tokens.fontFamily, fontSize: 17, lineHeight: 30, letterSpacing: -0.25, ...webType };
const icons = {
  intro: require("../assets/source/headings/composition.display.webp"),
  composition: require("../assets/source/headings/composition.display.webp"),
  taste: require("../assets/source/headings/taste.display.webp"),
  production: require("../assets/source/headings/production.display.webp"),
  packing: require("../assets/source/headings/packing.display.webp"),
  storage: require("../assets/source/headings/storage.display.webp"),
  faq: require("../assets/source/headings/faq.display.webp"),
  farm: require("../assets/source/headings/farm.display.webp"),
  updates: require("../assets/source/headings/updates.display.webp"),
};
const titles = { intro: "상품 소개", composition: "받으실 구성", taste: "맛과 크기", production: "재배와 선별", packing: "포장과 배송", storage: "보관 방법", faq: "구매 전 확인", farm: "농가 이야기", updates: "농가 소식" };

type EditText = (module: StoryModule, index: number, style: TextStyle) => ReactNode;
type ReviewActions = (reference: string) => ReactNode;
type ReviewNotes = Readonly<Record<string, readonly string[]>>;
function ReviewNote({ textRef, notes, actions }: { textRef: string; notes?: ReviewNotes; actions?: ReviewActions }) {
  const messages = notes?.[textRef];
  if (!messages?.length) return null;
  return <View testID={`source-review-note-${textRef}`} style={{ padding: 12, gap: 5, backgroundColor: "#FFF3CD", borderColor: "#D7B762", borderWidth: 1, borderRadius: 8 }}>
    <Text style={[body, { color: "#614500", fontSize: 14, lineHeight: 22, fontWeight: "700" }]}>공개 전 확인이 필요해요</Text>
    {messages.map((message, index) => <Text key={index} style={[body, { color: "#614500", fontSize: 14, lineHeight: 22 }]}>{message}</Text>)}
    {actions?.(textRef)}
  </View>;
}

/** Keep the complete source region visible; even small source images stay at native width. */
function SourceMedia({ id, media, mediaUrl, hideCaption, boundCaption, reviewNotes, editCaption, tools, reviewActions }: { id: string; media: SourceStoryMedia; mediaUrl: (uri: string) => string; hideCaption: boolean; boundCaption?: { moduleId: string; textIndex: number; value: string }; reviewNotes?: ReviewNotes; editCaption?: ReactNode; tools?: ReactNode; reviewActions?: ReviewActions }) {
  const uri = mediaUrl(media.uri);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setFailed(false); setExpanded(false); }, [uri]);
  if (media.kind === "comparison" && !expanded) return <Pressable
    testID={`source-guide-toggle-${id}`} accessibilityRole="button" accessibilityState={{ expanded: false }}
    onPress={() => setExpanded(true)} style={{ padding: 20, gap: 6, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.paper }}>
    <Text style={[body, { color: theme.ink, fontWeight: "700" }]}>크기 비교 그림 보기 ↗</Text>
    <Text style={[body, { fontSize: 14, lineHeight: 22, color: theme.muted }]}>원문 그림으로 크기를 비교해 보세요</Text>
  </Pressable>;
  const image = <Image source={{ uri }} accessibilityLabel={media.alt} resizeMode="contain"
    onError={() => setFailed(true)}
    style={{ width: "100%", aspectRatio: media.width / media.height }} />;
  return <View testID={`source-guided-media-${id}`} style={{ width: "100%", maxWidth: Math.min(media.width, media.treatment === "mark" ? 104 : media.treatment === "inset" ? 320 : media.width), alignSelf: "center", gap: 10, backgroundColor: theme.paper }}>
    {failed ? <View style={{ minHeight: 96, padding: 20, backgroundColor: theme.cream, justifyContent: "center" }}>
      <Text style={[body, { color: theme.ink }]}>사진을 불러올 수 없어요</Text>
      <Text style={[body, { color: theme.muted }]}>{media.alt}</Text>
    </View> : <ViewablePhoto uri={uri}>{image}</ViewablePhoto>}
    {tools}
    {editCaption ?? (boundCaption ? <Text testID={`source-caption-${id}`} nativeID={`sg-text-${boundCaption.moduleId}-${boundCaption.textIndex}`} style={[body, { color: theme.ink, paddingHorizontal: 16, paddingBottom: 12 }]}>{boundCaption.value}</Text> : null)}
    {boundCaption ? <ReviewNote textRef={`${boundCaption.moduleId}:${boundCaption.textIndex}`} notes={reviewNotes} actions={reviewActions} /> : null}
    {media.sourceRef ? <View style={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>{media.sourceRef.pages.map(page => <Pressable key={page} accessibilityRole="link" testID={`source-link-${id}-${page}`} onPress={() => Linking.openURL(`${mediaUrl(media.sourceRef!.uri)}#page=${page}`)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={[body, { fontSize: 14, color: theme.muted, textDecorationLine: "underline" }]}>원문 {page}쪽 ↗</Text></Pressable>)}</View> : null}
    {media.caption && !hideCaption ? <Text style={[body, { color: theme.ink, paddingHorizontal: 20 }]}>{media.caption}</Text> : null}
    {media.kind === "comparison" ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: true }} onPress={() => setExpanded(false)} style={{ padding: 12, minHeight: 48 }}><Text style={[body, { fontSize: 14, color: theme.muted, textAlign: "center" }]}>크기 비교 그림 접기</Text></Pressable> : null}
  </View>;
}

/** Existing saved photos remain visible, with honest load failure and native bounds. */
function SavedPhoto({ uri, alt }: { uri: string; alt: string }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false); setSize(null);
    Image.getSize(uri, (width, height) => { if (alive) setSize({ width, height }); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [uri]);
  if (failed) return <Text style={[body, { color: theme.muted, backgroundColor: theme.paper, padding: 12 }]}>사진을 불러올 수 없어요 · {alt}</Text>;
  if (!size) return <Text style={[body, { color: theme.muted, backgroundColor: theme.paper, padding: 12 }]}>사진 불러오는 중…</Text>;
  return <ViewablePhoto uri={uri}><Image source={{ uri }} accessibilityLabel={alt} resizeMode="contain" onError={() => setFailed(true)}
    style={{ width: "100%", maxWidth: size.width, aspectRatio: size.width / size.height, alignSelf: "center" }} /></ViewablePhoto>;
}

function SavedModule({ module, section, mediaUrl, presentation, supplement, captionRefs, renderAfterText, reviewNotes, editText, reviewActions }: { reviewActions?: ReviewActions; editText?: EditText; module: StoryModule; section: SourceStorySection; mediaUrl: (uri: string) => string; presentation: Map<string, TextPresentation>; supplement?: StoryModule; captionRefs: ReadonlySet<string>; renderAfterText?: (moduleId: string, textIndex: number) => ReactNode; reviewNotes?: ReviewNotes }) {
  const accent = section.tone === "accent";
  const options = section.layout === "options" && module.id === "composition";
  const hero = section.layout === "hero" && module.id === "hero";
  const values = module.texts.map((text, index) => ({ text, index, parts: options ? sourceOptionParts(text.value) : null })).filter(({ text, index }) => text.value.trim() && !captionRefs.has(`${module.id}:${index}`) && !presentation.get(`${module.id}:${index}`)?.duplicateOf);
  if (!values.length && !module.photos.length) return null;
  return <View testID={`source-module-${module.id}`} style={{ gap: 18 }}>
    <View style={options ? { flexDirection: "row", flexWrap: "wrap", gap: 12 } : { gap: hero ? 18 : 20 }}>
      {values.map(({ text, index, parts }) => <View key={`${text.fieldKey}-${index}`} testID={options ? `source-option-card-${index}` : undefined} style={options ? {
        flexBasis: parts ? "46%" : "100%", flexGrow: 1, minWidth: 142, padding: 16, borderWidth: 1, borderColor: theme.border,
        backgroundColor: theme.paper, borderRadius: 16, borderTopWidth: 4, borderTopColor: theme.accent,
      } : { gap: 18 }}>
        {editText?.(module, index, { ...body, color: accent ? theme.accentInk : theme.ink, ...(hero ? { fontSize: 34, lineHeight: 44, fontWeight: "800" as const } : {}) }) ?? <Text nativeID={`sg-text-${module.id}-${index}`}
          accessibilityRole={hero && (text.fieldKey === "name" || index === 0) ? "header" : "text"}
          style={[body, { color: accent ? theme.accentInk : theme.ink },
            hero && (text.fieldKey === "name" || index === 0) ? { fontSize: 34, lineHeight: 44, fontWeight: "800", letterSpacing: -1.1 } : null]}>
          {parts ? <><Text style={{ fontSize: 16, lineHeight: 29, fontWeight: "600" }}>{parts.prefix}</Text><Text style={{ fontSize: 28, lineHeight: 38, fontWeight: "800", color: theme.accent }}>{parts.weight}</Text>{parts.rows.map((row, i) => <Text key={i} style={{ fontSize: 16, lineHeight: 29, fontWeight: "400" }}>{"\n"}{row}</Text>)}</> : text.value}
        </Text>}
        <ReviewNote textRef={`${module.id}:${index}`} notes={reviewNotes} actions={reviewActions} />
        {supplement ? <SavedModule module={supplement} section={{ ...section, layout: "prose" }} mediaUrl={mediaUrl} presentation={presentation} captionRefs={captionRefs} renderAfterText={renderAfterText} reviewNotes={reviewNotes} editText={editText} reviewActions={reviewActions} /> : null}
        {renderAfterText?.(module.id, index)}
      </View>)}
    </View>
    {module.photos.map((photo, index) => <SavedPhoto key={`${photo.uri}-${index}`} uri={mediaUrl(photo.uri)} alt={photo.alt} />)}
  </View>;
}

/** Read-only, explicitly supplied local plan. This is deliberately not a page builder or API adapter. */
export function SourceGuidedStory({ content, design, mediaUrl = uri => uri, reviewNotes, editText, mediaTools, reviewActions }: {
  reviewActions?: ReviewActions;
  editText?: EditText;
  mediaTools?: (id: string) => ReactNode;
  content: { modules: StoryModule[]; hiddenSectionIds?: string[] };
  design: SourceStoryDesign;
  mediaUrl?: (uri: string) => string;
  reviewNotes?: ReviewNotes;
}) {
  const hidden = content.hiddenSectionIds ?? [];
  const moduleMap = new Map(content.modules.map(module => [module.id, module]));
  const sections = design.sections.filter(section => !hidden.includes(section.group) && (
    section.mediaIds.length || section.moduleIds.some(id => {
      const module = moduleMap.get(id);
      return module && (module.texts.some(text => text.value.trim()) || module.photos.length || module.illustrationId);
    })
  ));
  if (!sections.length) return null;
  const orderedModules = sections.flatMap(s => s.moduleIds.map(id => moduleMap.get(id)).filter((m): m is StoryModule => !!m));
  const mediaPresentation = sourceMediaPresentation({ ...design, sections });
  const captionRefs = new Set(sections.flatMap(s => s.mediaIds.filter(id => mediaPresentation.get(id)).flatMap(id => {
    const ref = design.media[id].captionRef;
    return ref ? [`${ref.moduleId}:${ref.textIndex}`] : [];
  })));
  const protectedRefs = new Set([...captionRefs, ...sections.flatMap(s => s.mediaIds.filter(id => mediaPresentation.get(id)).flatMap(id => {
    const ref = design.media[id].afterTextRef;
    return ref ? [`${ref.moduleId}:${ref.textIndex}`] : [];
  }))]);
  const presentation = sourceTextPresentation(orderedModules, protectedRefs);
  const renderedText = new Set(orderedModules.flatMap(m => m.texts.map(t => t.value.trim().replace(/\s+/g, " "))));
  return <View testID="source-guided-story" style={{ width: "100%", maxWidth: 480, alignSelf: "center", backgroundColor: theme.paper }}>
    {sections.filter(s => s.mediaIds.some(id => mediaPresentation.get(id)) || s.moduleIds.some(id => {
      const m = moduleMap.get(id);
      return m && (m.photos.length || m.texts.some((t, i) => t.value.trim() && !presentation.get(`${id}:${i}`)?.duplicateOf));
    })).map((section) => {
      const accent = section.tone === "accent";
      const hero = section.layout === "hero";
      const figure = section.layout === "figure";
      const backgroundColor = accent ? theme.accent : section.tone === "cream" ? theme.cream : theme.paper;
      const renderMedia = (id: string) => <SourceMedia key={id} id={id} media={design.media[id]} mediaUrl={mediaUrl} tools={mediaTools?.(id)} reviewActions={reviewActions} editCaption={editText && design.media[id].captionRef ? editText(moduleMap.get(design.media[id].captionRef!.moduleId)!, design.media[id].captionRef!.textIndex, { ...body, color: theme.ink }) : undefined} reviewNotes={reviewNotes} boundCaption={design.media[id].captionRef ? {
        ...design.media[id].captionRef!, value: moduleMap.get(design.media[id].captionRef!.moduleId)!.texts[design.media[id].captionRef!.textIndex].value,
      } : undefined} hideCaption={!!design.media[id].caption && renderedText.has(design.media[id].caption!.trim().replace(/\s+/g, " "))} />;
      const media = section.mediaIds.filter(id => mediaPresentation.get(id) && !design.media[id].afterTextRef).map(renderMedia);
      const renderAfterText = (moduleId: string, textIndex: number) => section.mediaIds.filter(id => {
        const ref = design.media[id].afterTextRef;
        return mediaPresentation.get(id) && ref?.moduleId === moduleId && ref.textIndex === textIndex;
      }).map(renderMedia);
      const composition = section.layout === "options" ? moduleMap.get("composition") : undefined;
      const count = section.moduleIds.includes("pieceCount") ? moduleMap.get("pieceCount") : undefined;
      const supplement = composition?.texts.length === 1 && sourceOptionParts(composition.texts[0].value) && count && !count.photos.length && count.texts.length > 0 && count.texts.every(t => sourceCountSupplement(t.value)) ? count : undefined;
      return <View key={section.id} testID={`source-guided-section-${section.id}`} style={{ backgroundColor }}>
        {hero && media.length ? <View style={{ paddingHorizontal: 24 }}>{media}</View> : null}
        <View style={{ paddingHorizontal: 24, paddingTop: hero ? 32 : 42, paddingBottom: hero ? 40 : 42, gap: 26 }}>
          {!hero || section.title ? <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Image source={icons[section.group]} accessible={false} style={{ width: 34, height: 34 }} resizeMode="contain" />
            <Text accessibilityRole="header" style={[body, { flexShrink: 1, fontSize: 25, lineHeight: 34, fontWeight: "800", letterSpacing: -0.7, color: accent ? theme.accentInk : theme.ink }]}>{section.title ?? titles[section.group]}</Text>
            <View testID="source-heading-divider" accessible={false} style={{ flex: 1, minWidth: 24, height: 1, backgroundColor: accent ? theme.accentInk : "#B8B3AA", opacity: 0.8 }} />
          </View> : null}
          {!hero && !figure ? media : null}
          {figure && media.length ? <View style={{ paddingVertical: 14, backgroundColor: theme.paper }}>{media}</View> : null}
          {section.moduleIds.map(id => {
            const module = moduleMap.get(id);
            if (supplement && id === "pieceCount") return null;
            return module ? <SavedModule key={id} module={module} section={section} mediaUrl={mediaUrl} presentation={presentation} captionRefs={captionRefs} renderAfterText={renderAfterText} reviewNotes={reviewNotes} editText={editText} reviewActions={reviewActions} supplement={id === "composition" ? supplement : undefined} /> : null;
          })}
        </View>
      </View>;
    })}
  </View>;
}
