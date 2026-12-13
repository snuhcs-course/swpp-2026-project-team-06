// SCR-01 / AC-06-4: independent horizontal news, farm and product feeds (DEV-532).
// AC-07-3(DEV-541): '제철 상품'은 판매 중·예약 시작 전·품절·판매 완료를 모두 받아 12개씩 펼친다.
import { farms, messaging, productPrices, type FarmCard } from "@farmclub/api";
import {
  BrandHeader,
  Button,
  FeedCarousel,
  IconButton,
  LegalFooter,
  NewsCard,
  Photo,
  Price,
  Screen,
  Scroll,
  Skeleton,
  SoldOutOverlay,
  StairMark,
  photoStatus,
  T,
  tokens,
  useAsync,
  closesText,
  fansText,
  md,
  reservedText,
} from "@farmclub/ui";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSession } from "../../lib/session";
import { useHomePricingBoundary } from "../../lib/usePricingBoundary";
import { useFocusedAsync } from "../../lib/useFocusedAsync";
import { needsWelcome } from "../../lib/welcome";

// DEV-525: 로그인하지 않은 첫 방문자는 홈 대신 환영 화면(/welcome)을 먼저 본다. 처음 그릴 때 한 번만 정한다
export default function Home() {
  const [welcome] = useState(needsWelcome);
  if (welcome) return <Redirect href="/welcome" />;
  return <HomeFeed />;
}

/** '제철 상품'을 처음에 보이는 개수이자 '상품 더 보기' 한 번에 더 펼치는 개수(DEV-541) */
const PAGE = 12;

function HomeFeed() {
  const router = useRouter();
  const [shown, setShown] = useState(PAGE);
  const { user, ready, requireLogin } = useSession();
  const home = useFocusedAsync(() => farms.home(), []);
  const pricingFresh = useHomePricingBoundary(home.data, home.reload);
  const news = useAsync(async () => {
    if (!home.data) return [];
    const pages = await Promise.all(
      home.data.farms.map((f) => messaging.farmNews(f.farmId, { limit: 3 })),
    );
    return pages
      .flatMap((p) => p.items)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12);
  }, [home.data, user?.userId]);
  const products = useAsync(
    () => productPrices(home.data?.recommended ?? []),
    [home.data],
  );
  const { width: windowWidth } = useWindowDimensions();
  // 2열 그리드: 좌우 여백 16, 사이 12(DEV-293)
  const cardWidth = Math.floor(
    (Math.min(windowWidth, tokens.maxWidth) - tokens.space.gutter * 2 - 12) / 2,
  );
  const gutter = tokens.space.gutter;
  // 농가 둘러보기: 한 화면에 4칸이 꽉 차게, 사이 12(DEV-532)
  const farmWidth = Math.floor(
    (Math.min(windowWidth, tokens.maxWidth) - gutter * 2 - 12 * 3) / 4,
  );
  return (
    <Screen>
      <BrandHeader
        title="farmclub"
        logo="wordmark"
        right={
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {/* DEV-528·531: 로그인하지 않았으면 가입·로그인 입구(환영 소개 화면). 뒤로로는 환영이 나오지 않으므로 여기서 찾게 한다 */}
            {ready && !user ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="로그인 또는 가입"
                onPress={() => router.push("/welcome")}
                style={{ minHeight: 48, minWidth: 48, paddingHorizontal: 8, justifyContent: "center" }}
              >
                <T variant="sub" weight="semibold" color={tokens.color.accent}>
                  로그인
                </T>
              </Pressable>
            ) : null}
            <IconButton
              icon="search"
              label="농가·상품 검색"
              onPress={() => router.push("/farms?focus=search")}
            />
          </View>
        }
      />
      <Scroll bottom={tokens.height.tabBarClearance} footer={<LegalFooter onOpen={(path) => router.push(path)} />}>
        <SectionHead
          title="농가 소식"
          link="전체"
          // DEV-531: 소식방 목록은 로그인이 필요하다. 탭처럼 관문 시트를 먼저(바로 넘어가면 로그인 화면이 갑자기 뜬다)
          onLink={() => requireLogin("tab", "/news", () => router.push("/news"))}
        />
        {home.error || news.error ? (
          <View style={{ paddingHorizontal: gutter, gap: 8 }}>
            <T muted>소식을 불러오지 못했어요</T>
            <Button
              label="다시 시도"
              variant="outline"
              onPress={() => {
                void home.reload();
                void news.reload();
              }}
            />
          </View>
        ) : null}
        {home.loading || news.loading ? (
          <Skeleton
            width={260}
            height={230}
            radius={tokens.radius.md}
            style={{ marginHorizontal: gutter }}
          />
        ) : (
          <FeedCarousel label="농가 소식 가로 목록">
            {news.data?.length ? (
              news.data.map((n) => (
                <NewsCard
                  key={n.broadcastId}
                  news={n}
                  onPress={() => router.push(`/farms/${n.farmId}`)}
                />
              ))
            ) : (
              <T muted>농가의 첫 소식을 기다려요</T>
            )}
          </FeedCarousel>
        )}
        {/* DEV-532: 농가 둘러보기. 동그란 사진·농가명·팬 N명, 누르면 농가 정보. 보일 농가가 없으면 섹션째 숨김 */}
        {home.data?.farms.length ? (
          <>
            <SectionHead
              title="농가 둘러보기"
              link="전체"
              onLink={() => router.push("/farms")}
            />
            <ScrollView
              horizontal
              accessibilityLabel="농가 둘러보기 가로 목록"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: gutter, gap: 12 }}
            >
              {home.data.farms.map((f) => (
                <FarmDot
                  key={f.farmId}
                  farm={f}
                  width={farmWidth}
                  onPress={() => router.push(`/farms/${f.farmId}/info`)}
                />
              ))}
            </ScrollView>
          </>
        ) : null}
        {/* DEV-541: 머리 오른쪽에 전체 개수 */}
        <SectionHead
          title="제철 상품"
          count={home.data?.recommended.length || undefined}
        />
        {/* 단계 가격 개념 상자: 홈에 하나, 지금 예약할 수 있는 상품이 없으면 숨김(AC-06-9, DEV-348 UX ②) */}
        {home.data?.recommended.some((p) => !p.soldOut) ? <StagePriceNote /> : null}
        {!pricingFresh && home.error ? (
          <View style={{ paddingHorizontal: gutter, gap: 8 }}>
            <T accessibilityRole="text">예약가를 다시 확인해 주세요.</T>
            <Button label="예약가 다시 확인" variant="outline" onPress={home.reload} />
          </View>
        ) : null}
        <View
          accessibilityLabel="제철 상품 목록"
          style={{
            paddingHorizontal: gutter,
            flexDirection: "row",
            flexWrap: "wrap",
            columnGap: 12,
            rowGap: 24,
          }}
        >
          {home.loading || !pricingFresh
            ? [0, 1].map((i) => (
                <Skeleton
                  key={i}
                  width={cardWidth}
                  height={cardWidth + 96}
                  radius={tokens.radius.md}
                />
              ))
            : ((products.loading ? null : products.data) ?? home.data?.recommended ?? []).slice(0, shown).map((p) => (
                <ProductCard
                  key={p.productId}
                  width={cardWidth}
                  product={p}
                  onPress={() => router.push(`/products/${p.productId}`)}
                />
              ))}
        </View>
        {home.data && home.data.recommended.length > shown ? (
          <View style={{ paddingHorizontal: gutter, paddingTop: 24 }}>
            <Button
              label={`상품 더 보기 · ${home.data.recommended.length - shown}개`}
              variant="outline"
              onPress={() => setShown((n) => n + PAGE)}
            />
          </View>
        ) : null}
        {home.data?.recommended.length === 0 ? (
          <T muted style={{ paddingHorizontal: gutter }}>
            현재 예약 가능한 상품이 없어요
          </T>
        ) : null}
      </Scroll>
    </Screen>
  );
}

/** 농가 둘러보기 한 칸(DEV-532 시안 B): 화면에 4칸이 꽉 차는 폭, 칸 폭만 한 동그란 사진(없으면 농가명 첫 글자), 농가명 12 semibold 한 줄, 팬 N명 12 보조(0명은 숨김, M-24) */
function FarmDot({
  farm,
  width,
  onPress,
}: {
  farm: FarmCard;
  width: number;
  onPress: () => void;
}) {
  const fans = fansText(farm.followerCount);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[farm.name, fans].filter(Boolean).join(", ")}
      onPress={onPress}
      style={{ width, alignItems: "center", gap: 6 }}
    >
      <Photo
        uri={farm.photo}
        width={width}
        height={width}
        radius={width / 2}
        kind="person"
        name={farm.name}
        alt={farm.name}
      />
      <View style={{ width, alignItems: "center" }}>
        <T variant="caption" weight="semibold" numberOfLines={1} center>
          {farm.name}
        </T>
        {fans ? (
          <T variant="caption" muted numberOfLines={1} center>
            {fans}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

/** 섹션 제목 18 굵게 + 오른쪽 '전체'(14 보조색), 베이스라인 맞춤 */
function SectionHead({
  title,
  link,
  onLink,
  count,
}: {
  title: string;
  link?: string;
  onLink?: () => void;
  /** 제목 오른쪽 ‘n개’(14 보조, DEV-541) */
  count?: number;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: tokens.touchTarget.min,
        paddingLeft: tokens.space.gutter,
        paddingRight: link ? 4 : tokens.space.gutter,
        paddingTop: tokens.space.lg,
        paddingBottom: 4,
      }}
    >
      <T variant="heading" accessibilityRole="header">
        {title}
      </T>
      {count ? (
        <T variant="sub" muted>
          {count}개
        </T>
      ) : null}
      {link && onLink ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${title} ${link}`}
          onPress={onLink}
          style={{
            minHeight: tokens.touchTarget.min,
            minWidth: tokens.touchTarget.min,
            paddingHorizontal: 12,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T variant="sub" muted>
            {link}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

type HomeProduct = {
  productId: string;
  farmName: string;
  name: string;
  photo: string | null;
  currentPrice: number | null;
  referencePrice?: number | null;
  /** 옵션이 여럿이고 카드 가격이 가장 싸면 ‘~’(productPrices, DEV-348) */
  priceFrom?: boolean;
  /** 같은 가격이 이어지는 기간 끝까지 남은 날(productPrices, DEV-348). 없으면 dDay */
  priceDDay?: number | null;
  soldOut: boolean;
  availability?: string;
  reservedCount: number;
  dDay: number | null;
  /** 품절이면 다음 예약 시작일(ProductCard.nextStageStartsAt, DEV-327). 예약 시작 전이면 여는 날(DEV-541) */
  nextStageStartsAt?: string | null;
  /** 판매 완료면 마지막 예약 마감일(DEV-541) */
  salesEndedAt?: string | null;
};

/** 2열 상품 카드: 사진 정사각 → 농가(14 보조) → 상품명 16 semibold → 가격 18 굵게(옵션이 여럿이면 ‘~’) + 취소선 14(DEV-293·DEV-348) → 이 가격 D-day → 예약 수(DEV-348).
 *  취소선은 마지막 기간 가격 앵커로 유지한다(DEV-348 11/17 PM 결정, UX ②의 제거안 취소) */
function ProductCard({
  width,
  product: p,
  onPress,
}: {
  width: number;
  product: HomeProduct;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${p.name} 상품 상세`}
      onPress={onPress}
      style={{ width, gap: 4 }}
    >
      {/* 사진 위 상태(AC-07-3): 품절·판매 완료는 진한 회색 막 + 가운데 글자, 예약 시작 전은 흰 알약(DEV-541). 판매 중은 없음 */}
      <SoldOutOverlay
        status={photoStatus(p.availability, p.soldOut)}
        height={width}
        style={{ marginBottom: 8 }}
      >
        <Photo
          uri={p.photo}
          resizeMode="contain"
          width={width}
          height={width}
          alt={p.name}
          kind="product"
        />
      </SoldOutOverlay>
      <T variant="sub" muted numberOfLines={1}>
        {p.farmName}
      </T>
      <T weight="semibold" numberOfLines={2}>
        {p.name}
      </T>
      {p.availability === "NOT_OPEN" || p.availability === "ENDED" ? (
        <WaitingLines product={p} />
      ) : (
        <PriceLines product={p} />
      )}
    </Pressable>
  );
}

/** 예약 시작 전·판매 완료 카드: 가격 자리에 날짜, 판매 완료는 그 아래 예약 수(0명이면 숨김). 가격은 보이지 않는다(AC-07-7, DEV-541) */
function WaitingLines({ product: p }: { product: HomeProduct }) {
  const ended = p.availability === "ENDED";
  const date = ended ? p.salesEndedAt : p.nextStageStartsAt;
  const count = ended ? reservedText(p.reservedCount) : "";
  return (
    <>
      <T weight="semibold" numberOfLines={1}>
        {date
          ? `${md(date)} ${ended ? "예약 마감" : "예약 시작"}`
          : ended
            ? "판매 완료"
            : "예약 시작 전"}
      </T>
      {count ? (
        <T variant="caption" muted numberOfLines={1}>
          {count}
        </T>
      ) : null}
    </>
  );
}

/** 판매 중·품절 카드의 가격 자리(DEV-327·DEV-348 그대로) */
function PriceLines({ product: p }: { product: HomeProduct }) {
  return (
    <>
      {/* 가격 18 굵게(옵션이 여럿이면 ‘~’) + 취소선 14 보조(DEV-348 디자인 값) */}
      <Price
        inline
        wrap
        current={p.currentPrice}
        from={!!p.priceFrom}
        reference={
          typeof p.referencePrice === "number" ? p.referencePrice : undefined
        }
        soldOut={p.soldOut}
        availability={p.availability}
      />
      <CardMeta
        reserved={p.reservedCount}
        dDay={p.soldOut ? null : (p.priceDDay ?? p.dDay)}
        next={p.soldOut ? p.nextStageStartsAt : null}
      />
    </>
  );
}

/** 카드 메타: 있는 줄만 두고, 다 비면 아무것도 없다(DEV-227, M-24). ‘이 가격 D-n’은 강조색 12 한 줄, 예약 수는 그 아래 보조색(DEV-348) */
function CardMeta({
  reserved,
  dDay,
  next,
}: {
  reserved: number;
  dDay: number | null;
  /** 품절 카드: 마감 대신 다음 예약 시작일(DEV-327, Figma '다음 예약 11월 20일부터') */
  next?: string | null;
}) {
  if (next)
    return (
      <T variant="caption" muted numberOfLines={1}>
        다음 예약 {md(next)}부터
      </T>
    );
  const closes = closesText(dDay);
  const count = reservedText(reserved);
  if (!closes && !count) return null;
  return (
    <View>
      {closes ? (
        <T
          variant="caption"
          weight="semibold"
          color={tokens.color.accent}
          numberOfLines={1}
        >
          {closes}
        </T>
      ) : null}
      {count ? (
        <T variant="caption" muted numberOfLines={1}>
          {count}
        </T>
      ) : null}
    </View>
  );
}

/** 제철 상품 위 개념 상자: 면색, 14/20 두 문장, 왼쪽 정적 계단 표식 28×20(DEV-268 UX ② · DEV-311 홈 통합안) */
function StagePriceNote() {
  return (
    <View
      testID="stage-price-note"
      style={{
        marginHorizontal: tokens.space.gutter,
        marginBottom: 16,
        padding: 16,
        borderRadius: tokens.radius.md,
        backgroundColor: tokens.color.surface,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <StairMark width={28} />
      <T variant="sub" style={{ flex: 1, minWidth: 0 }}>
        <T variant="sub" weight="bold">
          일찍 예약할수록 저렴해요.
        </T>{" "}
        예약한 때의 가격 그대로 받아요.
      </T>
    </View>
  );
}
