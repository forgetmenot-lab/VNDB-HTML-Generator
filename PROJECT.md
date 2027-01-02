# VN Post Maker — 프로젝트 컨텍스트 문서

> 새 대화창에서 이 문서를 붙여넣으면 프로젝트 맥락을 즉시 이어받을 수 있습니다.

---

## 1. 프로젝트 개요

**목적:** VNDB URL을 입력하면 VNDB API를 호출해 게임 정보를 파싱하고, kone.gg 커뮤니티에 바로 붙여넣을 수 있는 서식 있는 HTML을 클립보드에 복사해주는 Electron 데스크탑 앱.

**배포 형태:** Windows x64 포터블 EXE (Node.js 22.12 이상, `npm run build -- --publish never`)

**공개 버전 v1.52** · 제품 버전 1.52.0

**핵심 제약:**
- 출력 대상이 kone.gg rich text 에디터. `ClipboardItem text/html` 방식으로 복사해야 붙여넣기 시 렌더링됨
- kone.gg는 외부 이미지 URL, base64 img src 모두 저장 시 제거/차단함
- kone.gg `<details>` 태그는 `<div data-type="detailsContent">` 구조를 유지하며, 게임 태그는 항상 닫힘·작품 소개는 사용자 설정(기본 펼침)을 반영
- kone.gg 다크모드에서 inline style `background-color` 사용 금지 (텍스트 가독성 문제)
- 릴리즈(r) URL 단독 입력 시 **VN과 완전히 다른 전용 출력 폼**으로 처리됨 (v1.3) — 다중 입력에 섞인 경우는 기존 VN 집계 포맷 유지
- VNDB Kana API에는 VN relations(관련제품) 필드가 없음 — 공식 문서 확인됨, 향후에도 이 필드 요청 들어오면 API 미지원 사실부터 짚을 것

---

## 2. 파일 구조

```
main.js             # Electron 메인 프로세스 + 인라인 Express 서버 (포트 17373)
server.js           # 미사용 레거시 (건드리지 말 것)
erogamescape.js     # 고정 SELECT 생성, 자동·수동 결과 표 검증 및 메모리 캐시
egs_lookup.js       # 에로스케이프 조회 전용 메모리 세션과 사용자 보안 확인 창
vndb_tool.html      # UI + 전체 클라이언트 로직 (multi_mode.js, release_mode.js 인라인 포함)
multi_mode.js       # 다중 URL 처리 로직 참고용 별도 파일
release_mode.js     # 릴리즈(r) 단독 입력 처리 로직 참고용 별도 파일 (v1.3 신규)
image_routes.js     # 이미지 서버 라우트 참고용 별도 파일
vndb_tool_image.js  # 이미지 프론트엔드 로직 참고용 별도 파일
IMAGE_UPLOAD.md      # kone.gg 이미지 업로드 시도 기록 + 미래 구현 가이드
```

v1.41부터 로컬 서버 상태는 `/health`로만 확인하며, 사용자별 `userData/logs` 폴더에 최근 실행 로그 5개를 보관한다. 로그에는 API 키, 번역 원문·결과, 이미지 저장 경로를 기록하지 않는다.

> **주의:** `multi_mode.js`, `release_mode.js`는 둘 다 참고용. 실제 동작 코드는 `vndb_tool.html` 하단 `<script>` 인라인.
> 다중 모드 수정 시 **vndb_tool.html 인라인 + multi_mode.js 양쪽 동시 수정** 필수.
> 릴리즈 모드 수정 시 **vndb_tool.html 인라인 + release_mode.js 양쪽 동시 수정** 필수.

---

## 3. 아키텍처

```
vndb_tool.html (UI)
    │  fetch
    ▼
127.0.0.1:17373 (main.js Express 서버)
    │  node-fetch
    ├── POST /vn          → https://api.vndb.org/kana/vn
    ├── POST /release     → https://api.vndb.org/kana/release
    ├── GET  /models      → Gemini 텍스트 생성 모델 목록
    ├── POST /egs         → 공식 SQL 화면 자동 조회 또는 수동으로 가져온 표 검사
    ├── POST /translate   → https://generativelanguage.googleapis.com (Gemini)
    ├── GET  /selectfolder → Electron dialog.showOpenDialog
    ├── POST /saveimg     → VNDB 이미지 URL → 로컬 파일 저장
    └── GET  /openfolder  → shell.openPath (탐색기 열기)
```

릴리즈 모드는 새 서버 엔드포인트 없이 기존 `/vn`, `/release` 범용 프록시를 다른 `fields` 파라미터로 재사용함. **main.js는 v1.3에서 변경 없음.**

---

## 4. main.js 핵심 사항

- `startServer()`가 Express에 `/egs`를 포함한 라우트를 등록합니다.
- `dialog` import 추가됨
- `/translate`의 기본 모델과 대체 모델은 `gemini-3.5-flash-lite`입니다.
- 요청 한도 및 일시 장애에는 한 번 재시도합니다. 45초 시간 초과 또는 모델 미지원 시 같은 모델로 다시 요청하지 않습니다. 대체 모델로 전환한 경우 해당 생성이 끝날 때까지만 사용하며 전환 사유를 표시합니다.
- 안전 정책 차단은 fallback하지 않고 `CONTENT_BLOCKED`로 반환
- 창 위치/크기: `userData/window-state.json` 저장/복원

---

## 5. vndb_tool.html 핵심 함수

### VN 모드 / 공통

| 함수 | 역할 |
|------|------|
| `extractId(url)` | v 형식 입력에서 vnId 추출 |
| `resolveToVnId(input)` | v→그대로, r→Release API로 상위 VN ID 조회 (다중모드에서 사용) |
| `run()` | 단일/다중/릴리즈 분기 후 처리 |
| `buildHtml(...)` | VN 단일 모드 최종 HTML 생성 |
| `fetchVndb(vnId)` | VN 데이터 조회 |
| `fetchPublishers(vnId)` | 퍼블리셔 조회 → JP/EN/CN만 언어별 집계하고 실제 존재하는 항목만 출력 |
| `fetchAgeRating(vnId)` | 연령등급 조회 (VN의 ja 릴리즈 집계). null/0 → 전연령 |
| `translateWithGemini(text, apiKey, mode)` | Gemini 번역. 소개는 desc, 링크 검사 실패 시 descPlain으로 재번역. 별칭은 alias, 태그는 tags, 리뷰는 review |
| `copyAsRichText(html)` | ClipboardItem text/html 방식 복사 |
| `buildImagePool(vnData)` | 이미지 URL 풀 생성 (safe/adult) |

### 다중 모드 (multi_mode.js)

| 함수 | 역할 |
|------|------|
| `parseMultiUrls(input)` | 쉼표 구분 토큰 배열 반환 (원문 그대로, 정규화는 다음 함수에서) |
| `resolveMultiTokens(tokens, log)` | ★v1.3 변경. 각 토큰을 `{vnId, displayUrl}`로 정규화. r 토큰은 vnId로 리졸브하되 displayUrl은 원본 r주소 유지 |
| `runMulti(resolvedTokens, apiKey)` | 다중 URL 처리 메인 함수. `resolveMultiTokens` 결과를 받음 |
| `buildMultiGameTable(vnId, vnData, tagStr, displayUrl)` | ★v1.3 `displayUrl` 파라미터 추가. VNDB 행에 원본 주소 표기 |

> **폐지:** `resolveMultiToVnIds` → `resolveMultiTokens`로 대체 (반환 타입이 `vnId[]`에서 `{vnId, displayUrl}[]`로 변경)

### 릴리즈 모드 (release_mode.js) — v1.3 신규

| 함수 | 역할 |
|------|------|
| `extractReleaseId(url)` | r 형식 입력에서 rId 추출 |
| `fetchReleaseFull(rId)` | `/release` 단일 호출. title/alttitle/minage/released/producers + 중첩 `vns.rating/vns.votecount/vns.tags.*` 한 번에 조회 |
| `fetchVnDeveloper(vnId)` | 릴리즈에 developer 표시 없을 때만 `/vn`에서 `developers.name` 별도 조회 |
| `fetchVnDescription(vnId)` | `/vn`에서 `description` 별도 조회 (release 객체엔 없는 필드) |
| `formatReleasePublisher(release)` | 릴리즈 자체 언어 중 JP/EN/CN만 실제 존재하는 순서대로 포맷 |
| `formatReleaseAge(minage)` | null이면 fallback 필요 신호로 null 반환, 0이면 전연령 |
| `buildReleaseHtml(rId, release, developer, ageRatingStr, tagStr, descHtml)` | 릴리즈 모드 최종 HTML 생성 |
| `runRelease(rId, apiKey, log)` | 릴리즈 모드 메인 진입점. 개발사/연령등급/개요 순으로 빈 값 보강 후 병합 |

---

## 6. 입력 형식

모두 동일하게 처리 (대소문자 무관):
```
https://vndb.org/v7724   → VN 직접
https://vndb.org/r63343  → 릴리즈 직접 (v1.3부터 전용 출력 폼)
v7724 / vn7724 / vndb7724
r63343
V7724 / VN7724 / VNDB7724
```

쉼표 구분 다중 입력 (v/r 혼용 가능):
```
v12345, r123
https://vndb.org/v1, vn2, r456
```
다중 입력에서는 r도 VN 집계 포맷으로 처리되며, VNDB 주소 행만 원본 r주소로 표기됨 (release_mode.js 전용 필드는 다중모드에 적용 안 됨).

---

## 7. run() 실행 흐름

- 생성이나 복사가 끝날 때까지 설정을 잠그고 모드를 바꾸면 이전 결과를 비웁니다.
- VNDB는 `runSingle`, `runRelease`, `runMulti`로 분기합니다. 릴리즈의 타이틀 행을 유지합니다. 두 모드에서 원제의 `titles.latin`을 우선 사용하고 로마자 표기가 없으면 영어 제목을 사용합니다.
- 에로스케이프는 주소 하나만 받습니다. `r`에 연결된 작품이 여러 개면 선택한 뒤 `runEgs`에서 `/egs`를 호출합니다.
- 에로스케이프는 메모리 전용 세션에서 공식 양식과 전송 주소를 확인한 뒤 UTF-8 POST의 `sql` 필드로 고정 조회문을 보냅니다. 임의 SQL이나 조회 URL은 받지 않습니다. 보안 확인이 표시되면 창을 열고 사용자 입력을 기다립니다. 접근이 제한되면 공식 화면에서 복사한 표를 가져오는 옵션을 제공합니다.
- 조회 대기 시간은 페이지당 22초, 보안 확인은 120초입니다. 한 번에 한 작품만 조회하며 결과 표는 256 KiB로 제한합니다. 캐시는 조회문별 최대 15분, 최대 32개입니다.
- `gamelist.vndb` 일치가 없을 때만 일본어 제목으로 검색합니다. 후보를 브랜드와 발매일로 비교하고 선택을 기억합니다. 작품 통계와 본문이 있는 공개 리뷰의 점수는 독립적으로 집계합니다.
- 작품명은 에로스케이프 상세 페이지에 연결합니다. 브랜드는 VNDB 개발사의 `name` 또는 `original`과 일치하는 경우 영문명과 원문을 병기하고 기존 링크를 유지합니다.
- `povgroups_toukei`의 등록 수를 POV별로 합산하고, 내림차순으로 최대 5개를 표시합니다. 동률은 ID순입니다. 작품별로 한 열에 모아 리뷰 조인으로 인한 중복을 막습니다.
- 공개 리뷰 중 점수와 본문이 있는 글을 선정합니다. 양 끝 점수의 글을 제외해도 4건 이상 남으면 그중 높은 점수 2건과 낮은 점수 2건을 고릅니다. 그 외에는 전체 후보에서 최대 4건을 고릅니다. 동점은 장문, 최신 작성일, ID 순입니다. 본문과 POV 이름은 UTF-8 16진수로 전달 후 복원하고 HTML을 이스케이프합니다. 작품 ID와 작성자 ID로 평가 링크를 만들어 순번과 점수에만 적용합니다.
- 리뷰는 Gemini를 우선합니다. 키가 없거나 일반 오류가 발생하면 MyMemory 설정에 따라 `/review/mymemory`로 한 건씩 전송합니다. 500바이트 단위로 최대 2건을 동시에 요청하고 순서를 복원합니다. 요청당 12초, 리뷰당 90초, 앱의 응답 대기는 95초입니다. 일시적 장애, 연결 실패, 부분 요청 시간 초과만 한 번 재시도합니다. 중간에 실패하거나 안전 정책에 따라 차단되면 해당 글 전체를 원문으로 표시합니다.
- `descriptionHtml`은 URL을 분리해 번역한 후 링크를 복원합니다. 소개가 비면 번역 요청과 소개 영역을 생략합니다. `postTail`이 마지막 접이식 영역과 입력 공간을 연결합니다.
- 결과는 `showResult`와 `writeResult`에서 화면과 클립보드에 반영합니다.

---

## 8. 출력 HTML 구조

### 단일 VN 모드 (변경 없음)
```
빈 문단 (이미지 수동 삽입 공간)

<table style 왼쪽열 width:100px>
  원제 / 개발사 / 퍼블리셔(JP/EN/CN 중 존재 항목) / 별칭 / VNDB링크(정규화된 URL)
  플레이타임 / 연령등급(전연령 포함) / 평점
  게임태그 (VNDB 원문 링크 + 한국어 번역, 기본 닫힘 details)
</table>
<details open=""><summary>작품 소개(VNDB) — 펼치기/닫기</summary>  ← 기본값, 닫힘 선택 시 open 속성 제외
  <div data-type="detailsContent"><p>...</p></div>
</details>
<hr>  ← 별도 br 없이 kone.gg 기본 블록 간격만 사용
📌 한패출처 : (굵게)
🔗 링크 : (굵게)
<hr> + <br> 1개 (사용자 입력 여백)
```

### 단일 릴리즈 모드 (v1.3 신규)
```
빈 문단 (이미지 수동 삽입 공간)

<table style 왼쪽열 width:100px>
  타이틀(release.title) / 원제(release.alttitle) / 개발사 / 퍼블리셔(단순 포맷)
  VNDB링크(입력된 r주소) / 발매일 / 연령등급 / 평점
  게임태그 (VNDB 원문 링크 + 한국어 번역, 기본 닫힘 details)
</table>
<details open=""><summary>작품 소개(VNDB) — 펼치기/닫기</summary>  ← 기본값, 닫힘 선택 시 open 속성 제외
  <div data-type="detailsContent"><p>...</p></div>
</details>
<hr>  ← 별도 br 없이 kone.gg 기본 블록 간격만 사용
📌 한패출처 : (굵게)
🔗 링크 : (굵게)
<hr> + <br> 1개 (사용자 입력 여백)
```
관련제품(Relation) 행 없음 — API 미지원으로 제외됨.

### 다중 모드 (변경 없음, VNDB 행만 v1.3에서 displayUrl 사용)
```
<table style 왼쪽열 width:100px>
  제목(colspan=2) / 이미지(colspan=2)
  원제 / 개발사 / VNDB(입력된 주소 그대로, r/v 혼용 가능) / 플레이타임 / 평점 / 게임태그 / 한패출처 / 특이사항
</table>
<hr>
... (n개 반복)
＊ 링크 :
```

---

## 9. Gemini 모델 목록

기본값은 `gemini-3.5-flash-lite`입니다. 기존 선택이 유효하면 우선합니다. 내장 목록에는 3.8 Flash, 3.6 Flash, 3.1 Flash-Lite, 3.1 Pro Preview도 포함합니다. 계정 목록에 기본 모델 또는 3.8 Flash가 없으면 **목록 미확인** 표시를 붙여 선택할 수 있게 합니다.

API 키가 있으면 [모델 목록 API](https://ai.google.dev/api/models)에서 `generateContent`를 지원하는 텍스트 모델만 선별합니다. 음성 및 이미지 전용 모델은 제외합니다. 계정의 결제 조건이나 할당량은 보장하지 않습니다.

---

## 10. localStorage 저장 항목

| 키 | 비고 |
|----|------|
| `gemini_api_key` | 저장됨 |
| `gemini_model` | 저장됨 |
| `output_mode` | `vndb` 기본, `egs` 선택 가능 |
| `egs_reviews` | 리뷰 포함 여부. 기본 켜짐 |
| `egs_mymemory` | 리뷰에 한해 MyMemory 사용 여부. 기본 켜짐 |
| `egs_match_v숫자` | 해당 VN ID에 대해 확정한 에로스케이프 작품 ID |
| `upload_mode` | 저장됨 |
| `image_mode` | 저장됨 |
| `img_save_path` | 사용자 PC에 저장됨. 배포 EXE에는 실제 경로가 포함되지 않음 |
| `overview_open` | 작품 소개 시작 상태 (`1`: 펼침, `0`: 닫힘). 미설정 시 펼침 |

---

## 11. 이미지 업로드 현황 (변경 없음)

kone.gg API 스펙 확인 (2025-04):
- `POST https://api.kone.gg/v1/upload/image`
- Content-Type: `application/cbor`, 인증: 쿠키(`__Secure-Neko`)
- 구현 보류 (복잡도 높음)

**현재 방식:** VNDB 이미지 → 로컬 폴더 저장 → 탐색기 다중 선택 → kone.gg 드래그

---

## 12. 코딩 컨벤션

- Surgical 수정 — 요청된 것만, 인접 코드 건드리지 않기
- 서버 수정 → `main.js` `startServer()` 내부만
- 다중 모드 수정 → `vndb_tool.html` 인라인 + `multi_mode.js` 양쪽
- 릴리즈 모드 수정 → `vndb_tool.html` 인라인 + `release_mode.js` 양쪽 (v1.3)
- TDZ 주의: `th`/`tw` 같은 변수는 반드시 사용 전 선언
- VNDB API에 없는 필드(관련제품/relations 등) 요청 들어오면 API 미지원 사실부터 확인 후 진행


## v1.3 릴리즈 검토 (2026-09-10)

- 제공된 src.zip의 실제 인라인 코드에서 v1.3 기능을 확인했습니다.
- 소스 위치는 저장소의 src/입니다. 설치 및 빌드 명령은 src/에서 실행합니다.
- 패키지 버전을 1.3.0으로 정리하고, multi_mode.js를 실제 인라인 코드와 동기화했습니다.
- 과거 문서에 언급된 image_routes.js, vndb_tool_image.js, IMAGE_UPLOAD.md는 이번 제공 자료에 없습니다. 이미지 구현은 main.js와 vndb_tool.html에 있습니다.
- Gemini API 번역, kone.gg 붙여넣기와 Windows GUI 실사용은 이번 검토에서 검증하지 않았습니다. 기존의 빌드 가능 및 외부 서비스 관련 서술은 과거 인수인계 기록입니다.
- 릴리즈 연령등급의 일본어판 fallback은 기존 알려진 제한으로 유지합니다.
