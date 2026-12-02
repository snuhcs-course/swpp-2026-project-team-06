import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { ViewablePhoto } from "./PrivatePhotos";
import { T } from "./Text";
import { tokens } from "./tokens";

export type StoryBlock =
  | { id: string; type: "text"; title: string; body: string }
  | { id: string; type: "image"; uri: string; alt: string };
export function StoryImage({ uri, alt, viewable = false }: { uri: string; alt: string; viewable?: boolean }) {
  const [ratio, setRatio] = useState(1);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    Image.getSize(
      uri,
      (w, h) => {
        if (alive && w && h) setRatio(w / h);
      },
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [uri]);
  if (failed) return (
    <View style={{ padding: tokens.space.gutter, backgroundColor: tokens.color.surface }}>
      <T muted center>
        {alt || "상세 사진"} · 사진을 불러오지 못했어요
      </T>
    </View>
  );
  const image = (
    <Image
      source={{ uri }}
      accessibilityLabel={alt}
      onError={() => setFailed(true)}
      style={{ width: "100%", aspectRatio: ratio }}
      resizeMode="contain"
    />
  );
  return viewable ? <ViewablePhoto uri={uri}>{image}</ViewablePhoto> : image;
}
export function DetailStory({
  content,
  fallback,
  title = "상세 이야기",
}: {
  content?: { blocks: StoryBlock[] };
  fallback?: string;
  title?: string;
}) {
  const blocks = content?.blocks.length
    ? content.blocks
    : fallback?.trim()
      ? [{ id: "intro", type: "text" as const, title: "", body: fallback }]
      : [];
  if (!blocks.length) return null;
  return (
    <View style={{ paddingTop: 32, paddingBottom: 24, gap: 28 }}>
      <View
        style={{
          marginHorizontal: tokens.space.gutter,
          borderTopWidth: 1,
          borderColor: tokens.color.border,
          paddingTop: 28,
        }}
      >
        <T variant="heading" weight="bold">
          {title}
        </T>
      </View>
      {blocks.map((b) =>
        b.type === "image" ? (
          <View key={b.id} style={{ paddingHorizontal: tokens.space.gutter }}>
            <StoryImage viewable uri={b.uri} alt={b.alt} />
          </View>
        ) : (
          <View
            key={b.id}
            style={{ paddingHorizontal: tokens.space.gutter, gap: 12, paddingVertical: 8 }}
          >
            {b.title ? (
              <T variant="title" accessibilityRole="header">
                {b.title}
              </T>
            ) : null}
            {b.body ? (
              <T variant="body" style={{ lineHeight: 26 }}>
                {b.body}
              </T>
            ) : null}
          </View>
        ),
      )}
    </View>
  );
}
