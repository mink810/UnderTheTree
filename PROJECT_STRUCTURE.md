# 프로젝트 구조 (PROJECT_STRUCTURE.md)

Expo Router + 피처 기반(`src/features/`). **라우트**는 `src/app/`(얇은 진입점), **화면 UI·로직**은 `src/features/<feature>/screens/`. 화면 ID·구현 상태는 `docs/` 정의서와 스크린 파일명(`BUY001Screen`, `COM002Screen` 등)으로 맞춥니다.

---

## 저장소 루트

```text
my-date-app/
├── app.json                    # Expo 앱 설정
├── package.json
├── AGENTS.md                   # 에이전트/개발 규칙
├── PROJECT_STRUCTURE.md        # (본 문서)
├── docs/
│   ├── 구매자화면.md             # BUY-xxx 화면 정의
│   ├── 판매자화면.md             # SELL-xxx 화면 정의
│   ├── 공통화면.md               # COM-xxx 화면 정의
│   └── 테이블구조.md             # DB 테이블 (설계)
└── scripts/
    └── align-md-tables.mjs     # docs 마크다운 테이블 정렬
```

---

## `src/` 디렉토리 트리

```text
src/
├── app/                                    # Expo Router (URL만)
│   ├── _layout.tsx                         # 루트 Stack
│   ├── index.tsx                           # COM-001 스플래시 → `COM001Screen`
│   ├── test-entry.tsx                      # 개발용 테스트 진입
│   ├── login.tsx                           # COM-002
│   ├── find-id.tsx                         # COM-003
│   ├── find-password.tsx                   # COM-004
│   ├── sign-up.tsx                         # COM-005
│   ├── force-update.tsx                    # 강제 업데이트 안내
│   │
│   ├── (buyer)/                            # 구매자 영역 (`BuyerAuthGate` + `FavoritesProvider`)
│   │   ├── _layout.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx                 # 하단 탭 (홈·좋아요·대화·마이)
│   │   │   ├── home.tsx                    # BUY-001
│   │   │   ├── likes.tsx                   # BUY-006
│   │   │   ├── chats.tsx                   # BUY-021
│   │   │   └── my.tsx                      # 현재 SELL-008 마운트 (BUY-028 스크린은 `account/`에 별도 존재)
│   │   ├── seller/[sellerId].tsx           # BUY-003
│   │   ├── booking/[sellerId]/
│   │   │   ├── product-select.tsx          # BUY-007
│   │   │   ├── calendar.tsx                # BUY-009
│   │   │   ├── confirm.tsx                 # BUY-010
│   │   │   ├── payment.tsx                 # BUY-012
│   │   │   └── complete.tsx                # BUY-014
│   │   ├── reservations/index.tsx          # BUY-015
│   │   ├── reservation/[bookingId].tsx     # BUY-016
│   │   ├── chat/[bookingId].tsx            # BUY-022
│   │   ├── review/[bookingId].tsx          # BUY-023
│   │   ├── reviews/index.tsx               # BUY-024
│   │   └── notifications/
│   │       ├── index.tsx                   # COM-014
│   │       └── [notificationId].tsx        # COM-015
│   │
│   ├── seller/                             # 판매자 앱 (Stack)
│   │   ├── _layout.tsx
│   │   ├── my.tsx                          # SELL-008
│   │   ├── profile.tsx                     # SELL-009
│   │   ├── profile-edit.tsx                # SELL-010
│   │   ├── products.tsx                    # SELL-012
│   │   ├── product-register.tsx            # SELL-013 (+ 수정 시 productId)
│   │   ├── schedule.tsx                    # SELL-017
│   │   ├── reservation-history.tsx         # SELL-019
│   │   ├── reservations.tsx                # SELL-021
│   │   └── settings.tsx                    # SELL-033
│   │
│   └── seller-onboarding/                  # 판매자 등록·심사 플로우
│       ├── _layout.tsx
│       ├── index.tsx                       # SELL-001
│       ├── profile.tsx                     # SELL-002
│       ├── verification.tsx                # SELL-003
│       ├── application.tsx                 # SELL-004
│       ├── additional-verification.tsx     # SELL-006
│       ├── status.tsx                      # SELL-005
│       └── complete.tsx                    # SELL-007 (판매자 홈)
│
├── features/
│   ├── auth/                 # 로그인·가입·세션·부트스트랩 (components, services, types, …)
│   ├── common/               # COM-001 스플래시, 브랜드 로고, 강제 업데이트, TestEntry
│   ├── discovery/            # BUY-001 메인 홈 (필터·정렬 UI)
│   ├── seller/               # BUY-003 + SELL-008~033 판매자·프로필·상품·일정·예약
│   ├── seller-onboarding/    # SELL-001~007 등록 플로우
│   ├── favorites/            # 찜 Context + BUY-006
│   ├── booking/              # BUY-007~016 예약·결제(Mock)
│   ├── chat/                 # BUY-021, BUY-022
│   ├── review/               # BUY-023, BUY-024
│   ├── notifications/        # COM-014, COM-015
│   ├── account/              # BUY-028 마이페이지 (스크린 파일)
│   └── navigation/           # BuyerTabBar, goBackOrReplace
│
├── components/
│   ├── ui/                   # AppButton, AppHeader, AppText, AppModal, EmptyState
│   └── layout/               # ScreenContainer
├── constants/                # brand, colors, spacing, typography
├── hooks/                    # useSafeAreaLayout
├── services/
│   ├── api/apiClient.ts      # HTTP 클라이언트(확장용)
│   ├── supabase.ts           # Supabase 클라이언트
│   └── testConnection.ts     # 연결 테스트
├── store/index.ts            # 전역 스토어 자리 (현재 비어 있음)
├── types/common.types.ts
└── utils/                    # formatPrice, sort
```

---

## 라우트 vs 화면

`src/app/` 파일은 URL·네비게이션만 담당하고, 실제 UI는 `features/<feature>/screens/`에 둡니다.

```tsx
// src/app/(buyer)/(tabs)/home.tsx
import BUY001Screen from '@/features/discovery/screens/BUY001Screen';

export default function HomeRoute() {
  return <BUY001Screen />;
}
```

`_layout.tsx`, `index.tsx`(스플래시·부트스트랩), 인증 게이트 등은 예외적으로 레이아웃·진입 로직을 유지합니다.

---

## 라우트 ↔ 화면 ID (요약)

### 공통·루트 (`src/app/`)

| 경로 | 화면 ID | 스크린 |
| :--- | :--- | :--- |
| `/` (`index`) | COM-001 | `common/screens/COM001Screen` |
| `/login` | COM-002 | `auth/screens/COM002Screen` |
| `/find-id` | COM-003 | `auth/screens/COM003Screen` |
| `/find-password` | COM-004 | `auth/screens/COM004Screen` |
| `/sign-up` | COM-005 | `auth/screens/COM005Screen` |
| `/force-update` | — | `common/screens/ForceUpdateScreen` |
| `/test-entry` | — | `common/screens/TestEntryScreen` |

### 구매자 (`(buyer)/`)

| 경로 | 화면 ID | 스크린 |
| :--- | :--- | :--- |
| `(tabs)/home` | BUY-001 | `discovery/screens/BUY001Screen` |
| `(tabs)/likes` | BUY-006 | `favorites/screens/BUY006Screen` |
| `(tabs)/chats` | BUY-021 | `chat/screens/BUY021Screen` |
| `(tabs)/my` | SELL-008* | `seller/screens/SELL008Screen` |
| `seller/[sellerId]` | BUY-003 | `seller/screens/BUY003Screen` |
| `booking/.../product-select` | BUY-007 | `booking/screens/BUY007Screen` |
| `booking/.../calendar` | BUY-009 | `booking/screens/BUY009Screen` |
| `booking/.../confirm` | BUY-010 | `booking/screens/BUY010Screen` |
| `booking/.../payment` | BUY-012 | `booking/screens/BUY012Screen` |
| `booking/.../complete` | BUY-014 | `booking/screens/BUY014Screen` |
| `reservations/index` | BUY-015 | `booking/screens/BUY015Screen` |
| `reservation/[bookingId]` | BUY-016 | `booking/screens/BUY016Screen` |
| `chat/[bookingId]` | BUY-022 | `chat/screens/BUY022Screen` |
| `review/[bookingId]` | BUY-023 | `review/screens/BUY023Screen` |
| `reviews/index` | BUY-024 | `review/screens/BUY024Screen` |
| `notifications/index` | COM-014 | `notifications/screens/NotificationsScreen` |
| `notifications/[notificationId]` | COM-015 | `notifications/screens/NotificationDetailScreen` |

\* 탭 `my`는 정의서상 BUY-028(`account/screens/BUY028Screen`)이나, 현재 라우트는 SELL-008을 마운트합니다.

### 판매자 온보딩 (`seller-onboarding/`)

| 경로 | 화면 ID | 스크린 |
| :--- | :--- | :--- |
| `index` | SELL-001 | `seller-onboarding/screens/SELL001Screen` |
| `profile` | SELL-002 | `SELL002Screen` |
| `verification` | SELL-003 | `SELL003Screen` |
| `application` | SELL-004 | `SELL004Screen` |
| `status` | SELL-005 | `SELL005Screen` |
| `additional-verification` | SELL-006 | `SELL006Screen` |
| `complete` | SELL-007 | `SELL007Screen` |

### 판매자 (`seller/`)

| 경로 | 화면 ID | 스크린 |
| :--- | :--- | :--- |
| `my` | SELL-008 | `seller/screens/SELL008Screen` |
| `profile` | SELL-009 | `SELL009Screen` |
| `profile-edit` | SELL-010 | `SELL010Screen` |
| `products` | SELL-012 | `SELL012Screen` |
| `product-register` | SELL-013 | `SELL013Screen` |
| `schedule` | SELL-017 | `SELL017Screen` |
| `reservation-history` | SELL-019 | `SELL019Screen` |
| `reservations` | SELL-021 | `SELL021Screen` |
| `settings` | SELL-033 | `SELL033Screen` |

전체 목록·미구현 항목은 [docs/구매자화면.md](docs/구매자화면.md), [docs/판매자화면.md](docs/판매자화면.md), [docs/공통화면.md](docs/공통화면.md)를 참고하세요.

---

## features 모듈 요약

| 모듈 | 역할 |
| :--- | :--- |
| **auth** | Mock 로그인·가입, `BuyerAuthGate`, `appBootstrapService`(스플래시 후 분기) |
| **common** | 스플래시(COM-001), 브랜드 로고, 강제 업데이트, 개발용 TestEntry |
| **discovery** | 구매자 메인 홈(BUY-001), 필터·정렬 |
| **seller** | 구매자용 프로필(BUY-003) + 판매자 마이·프로필·상품·일정·예약·설정 |
| **seller-onboarding** | 판매자 전환·심사 플로우(SELL-001~007) |
| **favorites** | 찜 Context, 관심 판매자(BUY-006) |
| **booking** | 예약 플로우·목록·상세·결제 Mock, `sellerProductService` |
| **chat** | 채팅 목록·방(BUY-021, BUY-022) |
| **review** | 후기 작성·내 후기(BUY-023, BUY-024) |
| **notifications** | 알림 목록·상세(COM-014, COM-015) |
| **account** | 마이페이지(BUY-028) 스크린 |
| **navigation** | 탭바·공통 뒤로가기 헬퍼 |

피처 내부는 공통적으로 `screens/`, `components/`, `services/`, `hooks/`, `types/`, `utils/`, `data/` 등을 필요에 따라 둡니다.

---

## 기타 `src/` 공통

| 경로 | 역할 |
| :--- | :--- |
| **components/** | 도메인 무관 공통 UI·레이아웃 |
| **constants/** | 브랜드·테마 토큰 |
| **services/** | `apiClient`, Supabase, 연결 테스트 |
| **store/** | 전역 상태 확장용 |
| **utils/** | 가격·정렬 등 순수 함수 |