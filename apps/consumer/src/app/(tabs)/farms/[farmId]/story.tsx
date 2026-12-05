// DEV-534: 우리 밭 이야기 — 농가가 생산자 앱 '농가 상세 페이지 편집'에서 쓴 글(detailContent)을
// 상품 상세의 이야기와 같은 모양(DetailStory)으로 보인다. 농가 정보의 '더 보기'에서 연다. 뒤로는 농가 정보.
import { farms } from "@farmclub/api";
import { DetailStory, HeaderBar, Notice, Screen, Scroll, tokens } from "@farmclub/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { useSession } from "../../../../lib/session";
import { LoadError } from "../../../../lib/views";
import { goBackOr } from "../../../../lib/nav";
import { useFocusedAsync } from "../../../../lib/useFocusedAsync";

export default function FarmStory() {
  const { farmId } = useLocalSearchParams<{ farmId: string }>();
  const router = useRouter();
  const { user } = useSession();
  const farm = useFocusedAsync(() => farms.get(farmId), [farmId, user?.userId]);
  const story = farm.data?.detailContent;
  return (
    <Screen>
      <HeaderBar title="우리 밭 이야기" onBack={() => goBackOr(router, `/farms/${farmId}/info`)} />
      <Scroll bottom={tokens.height.tabBarClearance}>
        {farm.error ? <LoadError error={farm.error} onRetry={farm.reload} /> : null}
        {farm.data ? (
          <View testID="farm-story">
            {story?.blocks.length ? (
              <DetailStory content={story} title={`${farm.data.name} · ${farm.data.region}`} />
            ) : (
              <View style={{ padding: tokens.space.gutter }}>
                <Notice title="아직 쓴 이야기가 없어요" body={farm.data.intro} />
              </View>
            )}
          </View>
        ) : null}
      </Scroll>
    </Screen>
  );
}
