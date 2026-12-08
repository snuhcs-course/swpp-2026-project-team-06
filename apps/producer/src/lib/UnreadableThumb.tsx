// DEV-594: the small picture next to a material the composer could not read.
// A light copy (DEV-341) exists once the material was prepared; material that failed before that
// (IMAGE_LIMIT, INVALID_IMAGE …) has only the uploaded file, so a photo is drawn from it. When nothing can
// be drawn (text, a PDF without pages, HEIC in a browser that cannot show it) the kind of file is shown.
import { sourceOriginalImage, type SourceAsset, type SourceBatch } from "@farmclub/api";
import { Icon, T, tokens } from "@farmclub/ui";
import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { sourcePhotoUrl } from "./sourcePhoto";

const SIZE = 48;

export function unreadableThumbSource(source: Pick<SourceAsset, "mime" | "pageCount" | "productPhoto">) {
  if (source.mime === "text/plain") return "none" as const;
  if (source.pageCount || source.productPhoto) return "copy" as const;
  return source.mime.startsWith("image/") ? ("original" as const) : ("none" as const);
}

export function UnreadableThumb({ batch, source }: { batch: Pick<SourceBatch, "id" | "targets">; source: SourceAsset }) {
  const [uri, setUri] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      url = "";
    setUri("");
    setFailed(false);
    const from = unreadableThumbSource(source);
    if (from === "none") return;
    const original = () => sourceOriginalImage(batch.id, source);
    // A photo whose light copy cannot be fetched falls back to the uploaded file.
    (from === "copy"
      ? sourcePhotoUrl(batch, source, "thumb").catch((e) => {
          if (source.mime.startsWith("image/") && !source.productPhoto) return original();
          throw e;
        })
      : original())
      .then((u) => {
        url = u;
        if (active) setUri(u);
        else if (u.startsWith("blob:")) URL.revokeObjectURL(u);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, [batch.id, source.id, source.revision, source.pageCount]);
  const box = { width: SIZE, height: SIZE, borderRadius: 8, overflow: "hidden" as const, backgroundColor: tokens.color.surface };
  if (uri && !failed)
    return (
      <View style={box}>
        <Image testID="reading-blocked-thumb" accessibilityLabel={`${source.filename} 미리보기`} source={{ uri }}
          onError={() => setFailed(true)} resizeMode="cover" style={{ width: SIZE, height: SIZE }} />
      </View>
    );
  return (
    <View testID="reading-blocked-kind" style={[box, { alignItems: "center", justifyContent: "center", gap: 2 }]}>
      <Icon name={source.mime.startsWith("image/") ? "photo" : "page"} size={20} strokeWidth={1.5} color={tokens.color.textMuted} />
      <T variant="caption" muted style={{ fontSize: 10 }}>
        {source.mime === "application/pdf" ? "PDF" : source.mime === "text/plain" ? "글" : "사진"}
      </T>
    </View>
  );
}
