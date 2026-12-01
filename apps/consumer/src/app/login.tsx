// SCR-05 로그인 — 카카오(ADR 0003)·아이디·비밀번호(DEV-363, 운영자가 만든 계정, 카카오가 켜지면 접어 둠 DEV-378)·개발/Mock 테스트 계정 선택(ADR 0009) — design: scr-05
import { auth, isMock, type TestAccount } from "@farmclub/api";
import {
  BrandLogo,
  Button,
  EmptyState,
  LegalFooter,
  HeaderBar,
  IdLoginSection,
  Notice,
  Radio,
  Screen,
  Scroll,
  Skeleton,
  T,
  ro,
  safe,
  tokens,
  useAsync,
  withTimeout,
} from "@farmclub/ui";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";

import { startKakaoLogin } from "../lib/kakaoStart";
import { accountGatePath, useSession } from "../lib/session";
import { isStatus } from "../lib/views";

// 소비자 앱은 소비자 계정만(ADR 0010). 서버가 ?app=consumer로 거르지만 화면에서도 한 번 더 거른다.
const consumerOnly = (list: TestAccount[] | null) =>
  list?.filter((a) => a.role === "CONSUMER") ?? null;

// 시드 계정은 개발 빌드·명시적 Mock에서만 쓴다(AC-01-34). release 실서버 앱은 목록도 요청하지 않는다.
const testLoginAvailable = __DEV__ || isMock;

/**
 * DEV-527: 로그인·가입 입구는 환영 화면이다. 탭·관문 시트·내 정보·주문서 등은 지금처럼 `/login`을 열고,
 * 여기서 `next`·`from`을 들고 `/welcome`으로 보낸다. 이 화면은 아이디·비밀번호 화면(`id`, 환영의 ‘아이디로 로그인’)과
 * 강제 로그아웃 재로그인(`reason=signedout`)일 때만 그린다.
 */
export default function Login() {
  const { next, from, id, reason } = useLocalSearchParams<{
    next?: string;
    from?: string;
    id?: string;
    reason?: string;
  }>();
  if (id === undefined && reason !== "signedout")
    return (
      <Redirect
        href={{
          pathname: "/welcome",
          params: { ...(next ? { next } : {}), ...(from ? { from } : {}) },
        }}
      />
    );
  return <LoginForm />;
}

function LoginForm() {
  const { next, reason, from, id } = useLocalSearchParams<{
    next?: string;
    reason?: string;
    from?: string;
    /** 1이면 아이디 로그인을 처음부터 펼친다(웹 심사·평가 안내용 보조 주소, DEV-378) */
    id?: string;
  }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  // 조합형 로고는 생산자 SCR-19(DEV-85)와 같은 자리, 폭 150(DEV-311 결정 ⑤). 좁은 폭에서는 제목 칸 196px(‘예약을 이어 가요’ 177px + 여유)을 남기고 줄인다
  const logoWidth = Math.min(150, Math.max(96, width - 236));
  // 관문 시트에서 예약으로 왔으면 제목이 예약을 이어 간다고 말한다(DEV-268 UX ⑤, DEV-356). 그 밖의 진입은 지금 제목 그대로
  const title =
    from === "reserve" ? "로그인하고\n예약을 이어 가요" : "로그인하고\n계속해요";
  const { refresh, resume: pending, clearResume } = useSession();
  // 이어서 할 행동은 관문 시트에서 온 로그인(from)만 쓴다. 관문 로그인을 브라우저 뒤로로 나가면 행동이 남는데,
  // 나중에 직접 연 로그인(내 정보 버튼·로그인 풀림 등)이 그 행동을 이어 붙이지 않게 지운다(DEV-222, 결정 25)
  const resume = from ? pending : null;
  useEffect(() => {
    if (!from) clearResume();
  }, [from, clearResume]);
  const { data: all, error, reload } = useAsync(
    () => testLoginAvailable ? auth.testAccounts() : Promise.resolve([]),
    [],
  );
  // 카카오 로그인 사용 여부(ADR 0003). 꺼져 있으면 버튼을 숨긴다
  // 설정 조회가 5초를 넘으면 "설정 못 읽음"과 같게 아이디 칸을 펼친 채 그린다(DEV-378, 응답이 멈춰 빈 화면이 남지 않게)
  const kakao = useAsync(() => withTimeout(auth.kakaoConfig()), []);
  const data = consumerOnly(all);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 고정 하단 바는 테스트 계정 목록이 있을 때만 둔다. 그 높이만큼 스크롤 아래를 비운다(DEV-283)
  const [barHeight, setBarHeight] = useState(170);
  const [failed, setFailed] = useState<string | null>(null);
  const kakaoOn = !!kakao.data?.enabled;
  const showTest = testLoginAvailable &&
    (isMock || !!kakao.error || (!!kakao.data && !kakaoOn));
  // 아이디 로그인(DEV-378): 카카오 설정을 받은 뒤에만 그린다(켜졌으면 접힘 + 링크, 꺼짐·못 읽음이면 펼친 채 링크 없음).
  // 운영 모양(테스트 목록 없음)에서는 링크를 사업자 정보 칸 바로 위에 두고 남는 높이는 링크 위로 보낸다. 테스트 목록이 있으면 목록 위 본문에
  const kakaoReady = !!kakao.data || !!kakao.error;
  const idAtFooter = kakaoOn && !showTest;
  const idSection = (placement: "footer" | "flow") => (
    <IdLoginSection
      collapsible={kakaoOn}
      defaultOpen={id === "1"}
      placement={placement}
      onLogin={passwordLogin}
      disabled={busy}
      style={{
        paddingHorizontal: tokens.space.gutter,
        paddingTop: placement === "flow" ? tokens.space.lg : 0,
      }}
    />
  );

  useEffect(() => {
    if (data && !picked) setPicked(data[0]?.userId ?? null);
  }, [data, picked]);

  const account = data?.find((a) => a.userId === picked);

  async function login() {
    if (!picked) return;
    setBusy(true);
    setFailed(null);
    try {
      await auth.testLogin(picked);
      await refresh();
      // 관문에서 왔으면 누른 화면으로 돌아가 그 화면이 행동을 잇는다(resume). 아니면 next로
      if (resume && router.canGoBack()) router.back();
      else router.replace((next && next.startsWith("/") && !next.startsWith("//") ? next : "/") as never);
    } catch {
      setFailed("로그인하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  // 앱 안 경로만(`//다른-사이트`는 막는다)
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  // 아이디·비밀번호 로그인(DEV-363). 임시 비밀번호면 비밀번호 변경, 약관 동의 전이면 온보딩(SCR-06)으로.
  // 실패는 폼이 보인다(틀리면 한 문구, 잠기면 남은 분)
  async function passwordLogin(username: string, password: string) {
    setFailed(null);
    const res = await auth.passwordLogin(username, password);
    await refresh();
    // 관문(임시 비밀번호·동의 전)은 세션이 옮긴다(여기서도 옮기면 같은 화면이 두 번 쌓인다)
    if (accountGatePath(res.user)) return;
    if (resume && router.canGoBack()) router.back();
    else router.replace(target as never);
  }

  // 카카오로 시작하기(FEAT-01 I2). 환영 화면(DEV-525)과 같은 함수(lib/kakaoStart.ts)
  async function kakaoLogin() {
    const cfg = kakao.data;
    if (!cfg?.enabled || busy) return;
    setFailed(null);
    setBusy(true);
    try {
      const started = await startKakaoLogin({ config: cfg, target, resume, refresh, router });
      if (started === "unsupported")
        setFailed("이 브라우저에서는 카카오 로그인을 쓸 수 없어요. 아이디로 로그인해 주세요.");
    } catch {
      setFailed("카카오 로그인에 실패했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <HeaderBar
        close
        onBack={() => {
          // 닫기: 원래 화면으로, 행동은 실행하지 않는다
          clearResume();
          // 서버가 로그인을 풀어 온 로그인(401·WRONG_APP)을 닫으면 로그아웃처럼 환영 화면(DEV-525)
          if (reason === "signedout") {
            if (router.canDismiss()) router.dismissAll();
            router.replace("/welcome");
          } else if (router.canGoBack()) router.back();
          else router.replace("/");
        }}
      />
      <Scroll
        bottom={showTest ? barHeight : safe("bottom", 16)}
        footerGap={idAtFooter ? tokens.space.md : undefined}
        footer={
          idAtFooter ? (
            <View>
              {idSection("footer")}
              <LegalFooter onOpen={(path) => router.push(path)} />
            </View>
          ) : (
            <LegalFooter onOpen={(path) => router.push(path)} />
          )
        }
      >
        <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: 8, gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <T
              variant="title"
              accessibilityRole="header"
              style={{ flex: 1, minWidth: 0 }}
            >
              {title}
            </T>
            <BrandLogo variant="full" width={logoWidth} />
          </View>
          {reason === "signedout" ? (
            <Notice
              title="로그인이 풀렸어요"
              body="소비자 계정으로 다시 로그인해 주세요."
              style={{ marginTop: 8 }}
            />
          ) : null}
        </View>
        {kakaoOn ? (
          <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: tokens.space.lg, gap: 12 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="카카오로 시작하기"
              disabled={busy}
              onPress={() => void kakaoLogin()}
              style={({ pressed }) => ({
                minHeight: tokens.height.button,
                borderRadius: 12,
                backgroundColor: pressed ? "#F2D900" : "#FEE500",
                alignItems: "center",
                justifyContent: "center",
                opacity: busy ? 0.6 : 1,
              })}
            >
              <T variant="body" weight="semibold" color="#191919">
                카카오로 시작하기
              </T>
            </Pressable>
            {/* 개발 용어(Mock)는 isMock일 때만. 운영 문구는 약관 동의 안내 한 줄(DEV-283) */}
            <T variant="caption" muted>
              {isMock
                ? "Mock: 카카오로 시작하면 처음 가입하는 새 소비자로 들어가요"
                : "약관 동의와 연락처는 처음 가입할 때 한 번만 받아요"}
            </T>
            {failed && !showTest ? (
              <T variant="sub" color={tokens.color.error}>
                {failed}
              </T>
            ) : null}
          </View>
        ) : null}
        {/* 아이디·비밀번호 로그인(DEV-363). 계정은 운영자가 만들어 공개 가입 버튼은 없다(PM 11/18). 개발/Mock 전용 시드 목록은 아래에 */}
        {kakaoReady && !idAtFooter ? idSection("flow") : null}
        {!showTest ? null : error ? (
          isStatus(error, 404) ? (
            <EmptyState
              icon="lock"
              title="지금은 로그인할 수 없어요"
              body="테스트 로그인이 꺼져 있어요."
            />
          ) : (
            <EmptyState
              icon="alert"
              title="계정 목록을 불러오지 못했어요"
              action={
                <Button
                  label="다시 시도"
                  variant="outline"
                  onPress={reload}
                  style={{ alignSelf: "center", marginTop: 12 }}
                />
              }
            />
          )
        ) : (
          <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: tokens.space.lg }}>
            <T variant="sub" muted style={{ paddingBottom: 8 }}>
              소비자 테스트 계정을 골라 주세요
            </T>
            {!data
              ? [0, 1].map((i) => (
                  <Skeleton
                    key={i}
                    width="100%"
                    height={56}
                    style={{ marginBottom: 8 }}
                  />
                ))
              : data.map((a, i) => (
                  <Pressable
                    key={a.userId}
                    accessibilityRole="radio"
                    aria-checked={picked === a.userId}
                    onPress={() => setPicked(a.userId)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 16,
                      minHeight: 64,
                      borderTopWidth: 1,
                      borderTopColor: tokens.color.border,
                      borderBottomWidth: i === data.length - 1 ? 1 : 0,
                      borderBottomColor: tokens.color.border,
                    }}
                  >
                    <Radio selected={picked === a.userId} />
                    <View style={{ flex: 1 }}>
                      <T variant="body" weight="semibold">
                        {a.name}
                      </T>
                      <T variant="sub" muted>
                        소비자
                      </T>
                    </View>
                  </Pressable>
                ))}
            <T variant="sub" muted style={{ paddingTop: 16 }}>
              농가는 생산자 앱에서 따로 로그인해요.
            </T>
          </View>
        )}
      </Scroll>
      {/* 운영(카카오만)에는 고정 바가 없고 동의 안내는 카카오 버튼 아래 글에 합쳤다(DEV-283) */}
      {showTest ? (
        <View
          testID="login-bottom-bar"
          onLayout={(e) =>
            setBarHeight(Math.ceil(e.nativeEvent.layout.height))
          }
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: tokens.space.gutter,
            paddingTop: 12,
            paddingBottom: safe("bottom", 28),
            gap: 12,
            backgroundColor: "#FFFFFF",
          }}
        >
          {failed ? (
            <T variant="sub" color={tokens.color.error}>
              {failed}
            </T>
          ) : null}
          <T variant="caption" muted>
            {kakaoOn
              ? "이용약관·개인정보 처리방침 동의는 처음 가입할 때 받아요"
              : "로그인하면 이용약관과 개인정보 처리방침에 동의하게 돼요"}
          </T>
          <Button
            label={account ? `${ro(account.name)} 로그인` : "로그인"}
            disabled={!account}
            loading={busy}
            onPress={login}
          />
        </View>
      ) : null}
    </Screen>
  );
}
