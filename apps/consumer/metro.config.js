// 소비자 앱 Metro 설정. Expo 기본값에 한 가지만 더한다.
// - PostHog 네이티브 플러그인(@posthog/react-native-plugin)은 생산자 앱에만 설치·링크한다(세션 리플레이, DEV-588).
//   npm workspaces가 루트 node_modules로 끌어올려서, 막지 않으면 posthog-react-native의 선택적 require가
//   소비자 번들에도 플러그인 JS를 넣는다. 소비자 빌드에는 네이티브 모듈이 없어 그 JS를 부르면 "not linked" 오류가 난다.
//   여기서 해석을 실패시키면 Metro가 선택적 의존성(try 안의 require)으로 처리해, 설치하지 않았을 때와 같아진다.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

const PRODUCER_ONLY = /^@posthog\/react-native-plugin(\/|$)/;
const upstream = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (PRODUCER_ONLY.test(moduleName)) {
    throw new Error(`${moduleName} is producer-only (DEV-588)`);
  }
  return (upstream || context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
