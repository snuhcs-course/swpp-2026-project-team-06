// DEV-518 · DEV-523 베타 전 이름표·이동: 소식은 채팅 탭 밖 /news, 채팅 탭은 1:1만 + 상품 문의 시작,
// 입력칸 위 ‘누가 봐요’ 한 줄, AI 1:1 방 ‘24시간 상담’ 칩, 판매 줄 강조·주의 띠 정보 아이콘.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const chats = read("apps/consumer/src/app/(tabs)/chats/index.tsx");
const news = read("apps/consumer/src/app/(tabs)/news/index.tsx");
const room = read("apps/consumer/src/app/(tabs)/chats/[farmId].tsx");
const support = read("apps/consumer/src/app/(tabs)/chats/support.tsx");
const home = read("apps/consumer/src/app/(tabs)/index.tsx");
const tabs = read("apps/consumer/src/app/(tabs)/_layout.tsx");
const sheet = read("apps/consumer/src/lib/InquiryStartSheet.tsx");
const farmRoom = read("apps/consumer/src/lib/FarmRoom.tsx");
const newsRoom = read("packages/ui/src/NewsRoom.tsx");
const thread = read("packages/ui/src/ChatThread.tsx");
const header = read("packages/ui/src/Messenger.tsx");
const notice = read("packages/ui/src/ChatNotice.tsx");

test("DEV-518 the chat tab lists 1:1 chats only, with no news-room tab", () => {
  assert.doesNotMatch(chats, /ChatTabs|messaging\.rooms|소식방/);
  assert.match(chats, /messaging\.chats/);
});

test("DEV-518 old /chats?view=news links land on the news list", () => {
  assert.match(chats, /if \(view === "news"\) return <Redirect href="\/news" \/>/);
  assert.match(read("server/app/engagement/service.py"), /"\/news"/);
  assert.doesNotMatch(read("server/app/engagement/service.py"), /chats\?view=news/);
});

test("DEV-518 home ‘농가 소식’ 전체 opens the news list behind the login gate, not the chat tab", () => {
  assert.match(home, /requireLogin\("tab", "\/news", \(\) => router\.push\("\/news"\)\)/);
  assert.doesNotMatch(home, /chats\?view=news/);
});

test("DEV-518 the news list reads the farm rooms and opens each room; the home tab stays highlighted", () => {
  assert.match(news, /messaging\.rooms/);
  assert.match(news, /router\.push\(`\/news\/\$\{room\.farmId\}`\)/);
  assert.match(news, /HeaderBar title="농가 소식"/);
  assert.match(tabs, /current === "farms" \|\| current === "products" \|\| current === "news"/);
  assert.doesNotMatch(tabs, /t\.name === "chats" && current === "news"/);
});

test("DEV-518 the chat header icon opens the product inquiry sheet for followed farms", () => {
  assert.match(chats, /icon="chatPlus" label="상품 문의 시작"/);
  assert.match(chats, /<InquiryStartSheet visible=\{starting\}/);
  assert.match(sheet, /farms\.following/);
  assert.match(sheet, /어떤 상품을 물어볼까요\?/);
  // 상품 화면 ‘채팅하기’와 같은 경로
  assert.match(sheet, /pathname: "\/chats\/\[farmId\]", params: \{ farmId: p\.farmId, start: "1", productId: p\.productId \}/);
});

test("DEV-518 inquiry sheet filter matches product or farm name ignoring spaces", async () => {
  // 시트 파일은 RN을 불러와 바로 import할 수 없다. 거르기 함수 본문만 떼어 돌린다
  const body = sheet.slice(sheet.indexOf("export function filterProducts"), sheet.indexOf("export function InquiryStartSheet"));
  const js = body.replace("export function", "function").replace(/: ProductCard\[\]/g, "").replace(/: string/g, "");
  const filterProducts = new Function(`${js}; return filterProducts;`)();
  const list = [
    { name: "하우스 감귤 5kg", farmName: "강씨네 귤밭" },
    { name: "노지 감귤 10kg", farmName: "한라네 과수원" },
  ];
  assert.equal(filterProducts(list, "").length, 2);
  assert.deepEqual(filterProducts(list, "하우스감귤").map((p) => p.farmName), ["강씨네 귤밭"]);
  assert.deepEqual(filterProducts(list, "한라네").map((p) => p.name), ["노지 감귤 10kg"]);
  assert.equal(filterProducts(list, "한라봉").length, 0);
});

test("DEV-518 consumer composers say who sees the message before sending", () => {
  // 1:1·운영팀 방은 둘만의 대화라 ‘누가 봐요’ 한 줄을 두지 않는다(소식방에만)
  assert.doesNotMatch(room, /AUDIENCE_|AudienceLine/);
  assert.doesNotMatch(support, /AUDIENCE_|AudienceLine/);
  assert.doesNotMatch(thread, /AudienceLine/);
  assert.match(newsRoom, /!producer \? <AudienceLine text=\{AUDIENCE_FARM\} \/> : null/);
  // 소비자 소식방 자리 글자는 ‘메시지 입력’(농가 이름 답장 문구 없앰)
  assert.match(newsRoom, /: "메시지 입력"/);
  assert.doesNotMatch(newsRoom, /`\$\{farmName\}에 답장`/);
});

test("DEV-518 DEV-350 only AI rooms show the ‘24시간 상담’ chip, and only after the chat loads", () => {
  assert.match(room, /const aiBadge = page && replyMode === "AI" \? "24시간 상담" : undefined;/);
  assert.match(room, /badge=\{aiBadge\}/);
  // 설명 문장(AI가 먼저 안내해요 / AI 안내가 꺼져 있어요)과 ‘농가 보기’ 글자 버튼은 없앴다
  assert.doesNotMatch(room, /AI가 등록된 정보로 먼저 안내해요|AI 안내가 꺼져 있어요|label="농가 보기"/);
  assert.match(header, /testID="header-badge"/);
});

test("DEV-523 the consumer sale row is accent-tinted and the notice band is a muted info strip", () => {
  assert.match(farmRoom, /<RoomShelf\s+key=\{farmId\}\s+accent/);
  assert.match(newsRoom, /backgroundColor: accent \? tokens\.color\.accentSoft : tokens\.color\.surface/);
  assert.match(newsRoom, /color=\{accent \? tokens\.color\.accentPressed : undefined\}>\{head\}/);
  assert.match(notice, /<Icon name="info" size=\{16\} color=\{tokens\.color\.textMuted\} \/>/);
  assert.match(notice, /<T variant="caption" muted>\{CHAT_NOTICE_BAND\}<\/T>/);
});

test("DEV-518 the inquiry sheet reports a load failure instead of saying there are no followed farms", () => {
  const sheet = readFileSync(new URL("../apps/consumer/src/lib/InquiryStartSheet.tsx", import.meta.url), "utf8");
  // 팔로우 첫 페이지 최대 20곳만 읽는다
  assert.match(sheet, /farms\.following\(\{ limit: FARM_LIMIT \}\)/);
  // 상세를 하나도 못 읽으면 오류(다시 시도), 팔로우 0곳과 상품 0개 안내를 나눈다
  assert.match(sheet, /details\.every\(\(d\) => d === null\)\) throw/);
  assert.match(sheet, /farmCount === 0 \? "팔로우한 농가와 채팅할 수 있어요" : "팔로우한 농가에 아직 상품이 없어요"/);
  // 닫으면 검색어를 비운다
  assert.match(sheet, /if \(!visible\) setQuery\(""\)/);
});
