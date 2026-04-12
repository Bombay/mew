---
name: mew:absorb
description: 미처리 원본을 위키에 흡수. "흡수", "absorb", "위키 업데이트" 시 사용.
allowed-tools: Write Read Edit Glob Grep
---

# Absorb — 원본을 위키에 흡수

raw/의 미처리 원본을 읽고, **의미를 통합**하여 wiki/ 페이지에 반영한다.

> 핵심 원칙: **사실을 나열하지 마라. 의미를 통합하라.**
> 하나의 원본은 보통 10~15개의 위키 페이지에 영향을 준다. (Karpathy)

상세 가이드(페이지 타입별 구조, 크로스레퍼런스 규칙, 품질 체크리스트)는 `${CLAUDE_PLUGIN_ROOT}/skills/absorb/absorb-guide.md`를 참조한다. **반드시 읽고 나서 작업을 시작할 것.**

---

## 0단계: 위키 경로 확인

위키 경로를 아래 우선순위로 결정한다:

1. **`$MEW_WIKI_PATH` 환경변수가 설정되어 있으면 그것을 사용**한다.
2. **비어 있거나 미설정이면 현재 작업 디렉토리(pwd)를 검사**한다.
   `wiki/`, `raw/`, `_state/` 가 모두 존재하면 pwd를 위키 경로로 사용한다 (개인 시나리오).
3. pwd도 위키가 아니면 안내 후 중단한다.

> 이 PWD fallback은 개인 위키 시나리오를 위한 것이다 (위키와 코드가 같은 레포).

```bash
WIKI="${MEW_WIKI_PATH:-}"
if [ -z "$WIKI" ]; then
  if [ -d "wiki" ] && [ -d "raw" ] && [ -d "_state" ]; then
    WIKI="$(pwd)"
  else
    echo "MEW_WIKI_PATH가 설정되어 있지 않고, 현재 디렉토리도 Mew 위키가 아닙니다."
    echo "먼저 /mew:setup 으로 위키를 생성하거나 연결해주세요."
    exit 1
  fi
fi
echo "$WIKI"
```

- **MEW_WIKI_PATH도 비어있고 pwd도 위키 구조가 아님**: 사용자에게 안내하고 중단한다:
  ```
  MEW_WIKI_PATH가 설정되어 있지 않고, 현재 디렉토리도 Mew 위키가 아닙니다.
  먼저 /mew:setup 으로 위키를 생성하거나 연결해주세요.
  ```
- **경로가 존재하지 않는 디렉토리**: 사용자에게 안내하고 중단한다:
  ```
  MEW_WIKI_PATH({경로})가 존재하지 않습니다.
  /mew:setup 으로 위키를 다시 설정해주세요.
  ```
- **필수 하위 폴더(`raw/`, `wiki/`, `_state/`) 중 하나라도 없음**: 안내 후 중단:
  ```
  위키 구조가 손상되었습니다. 누락: {목록}
  /mew:setup 으로 복구하거나 수동으로 폴더를 생성해주세요.
  ```

이하 모든 단계에서 위키 경로를 `{WIKI}` 로 표기한다.

---

## 1단계: 미처리 원본 식별

### 1-1. absorb-log 로드

Read 도구로 `{WIKI}/_state/absorb-log.json`을 읽는다.

**JSON 파싱 실패 시**:
  _state/absorb-log.json 을 파싱할 수 없습니다.
  파일이 손상되었을 수 있습니다. 복구 방법:
    1. 백업: cp {WIKI}/_state/absorb-log.json{,.bak}
    2. 초기화: echo '{"absorbed": {}}' > {WIKI}/_state/absorb-log.json
    3. /mew:absorb 재실행 — 모든 원본을 다시 흡수합니다
  
  주의: 초기화하면 이미 처리된 원본도 재처리됩니다 (중복 안전).

파일 형식:
```json
{
  "absorbed": {
    "raw/meeting-0409/meeting-0409.md": {
      "hash": "sha256:abc123...",
      "absorbedAt": "2026-04-10T14:30:00+09:00",
      "pagesAffected": ["wiki/projects/payment-api.md", "wiki/people/kim.md"]
    }
  }
}
```

파일이 비어있거나 `{"absorbed": {}}`이면 모든 원본이 미처리다.

### 1-2. raw/ 전체 파일 목록 수집

Glob 도구로 `WIKI/raw/` 하위의 모든 파일을 재귀 탐색한다:

```
패턴: raw/**/*
```

디렉토리는 제외하고 파일만 수집한다.

### 1-3. 미처리 목록 산출

아래 조건 중 하나라도 해당하면 **미처리**:
- absorb-log에 해당 경로가 없음
- absorb-log에 있지만, 파일 내용이 변경됨 (내용을 읽어서 이전 hash와 비교)

**미처리 파일이 0개이면** 사용자에게 아래와 같이 알리고 종료한다:
```
흡수할 새 원본이 없습니다.
모든 raw/ 파일이 이미 처리되었습니다.

다음 단계:
  /mew:ingest — 새 원본 수집
  /mew:query  — 위키에 질문
  /mew:lint   — 위키 건강 검진
```

미처리 목록을 사용자에게 보여준다:
```
미처리 원본 {N}개 발견:
  - raw/slack-thread-0408.md
  - raw/meeting-0409/meeting-0409.md
  - raw/meeting-0409/whiteboard.png

흡수를 시작합니다.
```

---

## 2단계: 원본 읽기 — 의미를 파악하라

각 미처리 원본에 대해:

### 텍스트 파일 (.md, .txt, .json, .csv 등)
Read 도구로 전체 내용을 읽는다.

### 이미지 파일 (.png, .jpg, .jpeg, .gif, .webp, .svg)
Read 도구로 이미지를 보고, 내용을 묘사한다. 화이트보드 사진이면 다이어그램/텍스트를 해석한다.

### PDF 파일 (.pdf)
Read 도구의 pages 파라미터로 내용을 읽는다. 큰 PDF는 분할해서 읽는다.

### SSOT 규칙 확인

원본의 frontmatter `source` 필드를 확인한다:

| source | 처리 방식 | 이유 |
|--------|----------|------|
| `jira` | **링크만 참조** | Jira가 SSOT. 상태/담당자를 위키에 복사하지 않음. 링크만 기록. |
| `linear` | **링크만 참조** | Linear이 SSOT. 동일. |
| `slack` | **의미 통합** | 메시지 삭제/편집 가능. raw/에 보존된 내용을 위키에 통합. |
| `confluence` | **의미 통합** | 페이지 수정/삭제 가능. raw/에 보존된 내용을 위키에 통합. |
| `outlook` | **의미 통합** | 메일 내용을 위키에 통합. |
| `sharepoint` | **의미 통합** | 문서 내용을 위키에 통합. |
| `local` | **의미 통합** | 로컬 파일 내용을 위키에 통합. |

**핵심 구분**: 티켓/이슈 트래커(Jira, Linear)만 링크 참조. 나머지는 전부 의미 통합.

### 읽은 뒤 반드시 자문할 것:

> **"이게 무슨 의미인가?"**
> "여기에 어떤 사실이 있는가?"가 아니다.

- 이 원본이 기존 지식에 어떤 **맥락**을 추가하는가?
- 기존에 알려진 것을 **어떻게 변화**시키는가?
- 누가, 무엇이 **영향**을 받는가?
- 새로운 **관계**가 드러나는가?
- 어떤 **결정**이 내려졌거나, 어떤 **방향**이 바뀌었는가?

### 관계 추출

원본을 읽은 뒤, 아래 질문으로 관계를 식별한다:
- 이 원본에 등장하는 엔티티(사람, 팀, 서비스, 프로젝트)는?
- 엔티티 간 관계는? (9가지 관계 타입 참조)
- 기존 위키 페이지와 어떤 새로운 관계가 형성되는가?

추출한 관계는 7단계에서 graph.json에 기록한다.

---

## 3단계: 기존 위키 파악

### 3-1. index.md 읽기

Read 도구로 `WIKI/index.md`를 읽어 현재 존재하는 모든 페이지 목록을 파악한다.

### 3-2. 관련 페이지 탐색

원본에서 파악한 의미를 바탕으로, **영향 받을 기존 페이지**를 모두 찾는다:

1. index.md에서 관련될 수 있는 페이지를 식별
2. Grep 도구로 wiki/ 내에서 관련 키워드(인명, 프로젝트명, 개념 등) 검색
3. 관련 페이지를 Read 도구로 읽어 현재 내용 파악

**중요**: 하나의 원본이 1~2개 페이지만 영향을 준다고 생각하면 **다시 생각하라**. 회의록 하나에도 인물, 프로젝트, 결정, 프로세스 등 여러 엔티티가 언급된다. 모두 찾아라.

---

## 4단계: 위키 페이지 생성/수정

### 기존 페이지 수정

관련 기존 페이지에 새 정보를 **통합**한다:

- Edit 도구로 기존 내용에 자연스럽게 녹여 넣는다
- 단순 append가 아니다. 기존 맥락과 **합성**하라
- `updated` 날짜를 현재 시각으로 변경
- `sources` 배열에 이번 원본 경로 추가 (중복 없이)

### 새 페이지 생성

기존 페이지로 커버할 수 없는 **진짜 새로운 엔티티/개념**이 있을 때만 생성한다.

- 적절한 wiki/ 하위 경로에 Write 도구로 생성
- 디렉토리는 내용에서 자연스럽게 도출 (예: `wiki/people/`, `wiki/projects/`, `wiki/decisions/`)
- 디렉토리가 없으면 자동 생성된다

### 모든 페이지의 필수 frontmatter

```yaml
---
title: 페이지 제목
type: person | project | process | decision | concept | era
created: 2026-04-10T14:30:00+09:00
updated: 2026-04-10T14:30:00+09:00
owner: (해당 팀, 없으면 생략)
sources:
  - raw/원본파일.md
tags: [태그1, 태그2]
summary: 한 줄 요약. 반드시 한 문장.
---
```

### 페이지 본문 작성 규칙

- **absorb-guide.md**의 페이지 타입별 구조를 따른다
- 사실 나열이 아닌 **의미 중심 서술**
- 가능한 한 **왜**를 설명한다
- 불확실한 정보는 `(미확인)` 또는 `(추정)`으로 표시

---

## 5단계: 크로스레퍼런스 연결

**모든 페이지는 최소 2개의 다른 페이지와 링크되어야 한다.**

### 링크 규칙

- 본문에서 다른 페이지에 해당하는 엔티티를 언급할 때 **반드시** 마크다운 링크:
  ```markdown
  [김철수](../people/kim-cheolsu.md)가 [결제 API 프로젝트](../projects/payment-api.md)의 리드로 선정되었다.
  ```
- 상대 경로 사용 (wiki/ 내부 기준)
- 페이지 하단에 `## 관련 페이지` 섹션으로 주요 연결을 명시할 수도 있다

### 새로 생성한 페이지 → 기존 페이지에도 역링크

새 페이지를 만들었으면, 관련 기존 페이지에서도 새 페이지로 링크를 추가한다. **양방향 연결**이 원칙이다.

---

## 6단계: 품질 검증

### 모순 체크
방금 생성/갱신한 페이지의 내용이 기존 다른 페이지의 내용과 모순되지 않는지 확인한다.
모순이 발견되면:
- 최신 정보가 맞다면: 기존 페이지도 함께 갱신
- 판단이 어려우면: 사용자에게 모순을 보고하고 어느 쪽이 맞는지 확인

### 데이터 갭 탐지
방금 생성/갱신한 페이지에서 언급하는 엔티티(사람, 서비스, 프로젝트 등) 중 위키에 전용 페이지가 없는 것을 찾는다.
판단 기준은 `absorb-guide.md`의 **엔티티 페이지 생성 판단 (4가지 축)** 을 적용한다 — 역할의 고유성, 질문 가능성, 관계의 밀도, 시간적 변화. 의심스러우면 만들지 않는다.

### 폴더 크기 체크
방금 페이지를 추가한 폴더에 .md 파일이 7개 이상이면:
- 하위 폴더 분할을 사용자에게 제안
- 예: wiki/services/에 8개 파일 → wiki/services/payment/ 하위로 관련 파일 분할 검토

---

## 7단계: 상태 파일 업데이트

모든 페이지 작업이 끝난 뒤, 아래 상태 파일을 **반드시** 업데이트한다.

### 7-1. index.md

Read 도구로 현재 `{WIKI}/index.md`를 읽고, 변경된 내용을 반영한다.

**index는 반드시 페이지 `type` frontmatter 값으로 그룹핑한다 (디렉토리 이름이 아니다).** 섹션 제목은 type 값의 소문자 그대로 사용한다 (`## person`, `## project`, `## decision`, ...). 각 그룹 안에서는 페이지를 알파벳 순으로 정렬한다.

형식 — 타입별 그룹, 페이지당 한 줄 (`- [제목](경로) — 한 줄 요약`):

```markdown
# Index

Total: N pages

## concept
- [결제 API](wiki/services/payment-api.md) — PG사 연동 결제 시스템

## decision
- [PG사 선정](wiki/decisions/pg-vendor-selection.md) — 2026-04 토스페이먼츠 선정

## person
- [김철수](wiki/people/kim-cheolsu.md) — 백엔드 테크리드

## project
- [결제 API v3](wiki/projects/payment-api-v3.md) — gRPC 전환
```

- 각 페이지의 `type` frontmatter를 읽어 해당 섹션에 배치한다
- 타입 섹션은 알파벳 순 정렬 (concept → decision → era → person → process → project)
- 새 페이지는 해당 타입 그룹에 추가
- 기존 페이지의 요약이 바뀌었으면 해당 줄을 업데이트
- 타입 그룹이 없으면 새로 만든다 (알파벳 순 위치에 삽입)

**금지**: 디렉토리 이름으로 그룹핑 (`## People`, `## Teams` 같은 대문자 섹션). 반드시 frontmatter `type` 필드 값을 사용한다.

### index.md 스케일링

index.md 갱신 후 총 페이지 수를 확인한다:

- **500 페이지 이하**: 현행 유지 (단일 index.md)
- **500 페이지 초과**: 사용자에게 index 분할을 제안한다:
  - `index.md`: 카테고리 목록 + 각 카테고리 페이지 수만
  - `_state/index-{category}.md`: 카테고리별 상세 인덱스
  
  예:
  ```
  index.md (허브):
    ## concept (45 pages) → 상세: _state/index-concept.md
    ## project (23 pages) → 상세: _state/index-project.md
  
  _state/index-concept.md:
    - [결제 API](wiki/services/payment-api.md) — 요약...
    - ...
  ```

### 7-2. log.md

**log.md 엔트리 포맷은 고정이다. 아래 형식을 정확히 따른다 — 필드 순서와 이름을 바꾸지 않는다.**

Read 도구로 현재 `{WIKI}/log.md`를 읽고, **맨 위(헤더 바로 아래)**에 새 엔트리를 추가한다:

```markdown
## 2026-04-10T14:30:00+09:00 — absorb

- **원본**: raw/meeting-0409/meeting-0409.md, raw/meeting-0409/whiteboard.png
- **생성**: wiki/decisions/pg-vendor-selection.md
- **수정**: wiki/projects/payment-api.md, wiki/people/kim-cheolsu.md, wiki/people/park-jisu.md
- **요약**: 4/9 회의에서 PG사를 토스페이먼츠로 최종 선정. 김철수가 결제 API 프로젝트 리드로 확정됨.
```

### 7-3. _state/graph.json (온톨로지)

Read 도구로 현재 `{WIKI}/_state/graph.json`을 읽고, 이번 흡수에서 발견한 관계를 추가/갱신한다.

**graph.json 파싱 실패 시**:
  _state/graph.json 을 파싱할 수 없습니다.
  복구:
    1. 백업: cp {WIKI}/_state/graph.json{,.bak}
    2. 초기화: echo '{"edges": []}' > {WIKI}/_state/graph.json
    3. 이번 흡수 재실행 — 관계를 다시 추출합니다

graph.json은 위키의 **온톨로지** — 정보 간 관계의 지도다. AI가 세션 시작 시 이 파일을 읽으면 위키 전체의 맥락을 즉시 파악할 수 있다.

**스키마는 고정이다. 반드시 아래 형식을 정확히 따른다. `{from, to, type}` 같은 다른 이름을 쓰면 안 된다. `s`, `t`, `r` 정확히 이 3개 키만 사용한다.**

형식:
```json
{
  "edges": [
    {"s": "people/alice", "t": "org/team-structure", "r": "belongs_to"},
    {"s": "people/alice", "t": "projects/grpc-migration", "r": "leads"},
    {"s": "projects/grpc-migration", "t": "services/payment-api", "r": "affects"}
  ]
}
```

- `s`: 소스 페이지 (wiki/ 경로, wiki/ 접두사 제외)
- `t`: 타겟 페이지
- `r`: 관계 타입

#### 관계 타입 (9종)

| 타입 | 의미 | 예시 |
|------|------|------|
| `belongs_to` | 소속 | Alice → team-alpha |
| `leads` | 리더/오너 | Alice → grpc-migration |
| `affects` | 영향 | grpc-migration → payment-api |
| `depends_on` | 선행 의존 | rate-limiting → redis-setup |
| `originated_from` | 기원 | rate-limiting → security-audit |
| `implements` | 구현 | payment-service → grpc-migration |
| `supersedes` | 대체 | new-auth → legacy-oauth |
| `blocks` | 차단 | infra-freeze → grpc-migration |
| `related_to` | 일반 연관 | (기본값, 다른 타입에 맞지 않을 때) |

#### 갱신 규칙
- 새 관계 발견 시 edges에 추가 (중복 방지: 동일 s+t+r이 있으면 추가하지 않음)
- 페이지가 삭제/이동되면 해당 엣지 제거
- 역방향 조회: "이 페이지를 가리키는 관계"는 t 필드로 필터링하면 됨 (별도 backlinks 불필요)

### 7-4. _state/absorb-log.json

**스키마는 고정이다. 반드시 아래 형식을 정확히 따른다. `absorbed`는 객체(`{}`)이며 키는 raw 경로, 값은 `{hash, absorbedAt, pagesAffected}` 세 필드를 정확히 포함한다. `hash`는 raw 파일 내용의 sha256이며 필수이다 (Bash의 `shasum -a 256 <파일>` 또는 `sha256sum` 으로 계산).**

이번에 처리한 원본을 기록한다:

```json
{
  "absorbed": {
    "raw/meeting-0409/meeting-0409.md": {
      "hash": "sha256:{내용해시}",
      "absorbedAt": "2026-04-10T14:30:00+09:00",
      "pagesAffected": [
        "wiki/projects/payment-api.md",
        "wiki/people/kim-cheolsu.md",
        "wiki/decisions/pg-vendor-selection.md"
      ]
    }
  }
}
```

**hash 계산**: 텍스트 파일은 내용 전체의 길이 + 첫 100자 + 마지막 100자를 조합한 간이 해시를 사용한다. 형식: `content-hash:{길이}:{첫100자MD5유사}`. 정밀한 SHA256은 불필요하다 — 내용 변경 감지가 목적이므로 내용 길이와 앞뒤 샘플링으로 충분하다.

---

## 8단계: 결과 보고

사용자에게 아래 형식으로 보고한다:

```
흡수 완료!

원본 {N}개 처리:
  - raw/meeting-0409/meeting-0409.md
  - raw/meeting-0409/whiteboard.png

생성된 페이지 ({M}개):
  - wiki/decisions/pg-vendor-selection.md — PG사 선정 결정

수정된 페이지 ({K}개):
  - wiki/projects/payment-api.md — PG사 확정 반영
  - wiki/people/kim-cheolsu.md — 프로젝트 리드 역할 추가
  - wiki/people/park-jisu.md — 회의 참석 기록

총 영향 페이지: {M+K}개
```

---

## 주의사항

- **요약하지 마라, 통합하라.** 원본의 사실을 그대로 옮기는 것은 복사다. 기존 맥락과 합성하여 의미를 만들어라.
- **한 원본 → 다수 페이지.** 회의록 하나가 1개 페이지만 영향을 준다면 다시 봐라. 인물, 프로젝트, 결정, 프로세스 모두 별개 엔티티다.
- **크로스레퍼런스는 필수.** 링크 없는 페이지는 고아다. 반드시 양방향 연결하라.
- **디렉토리는 자연 발생.** 미리 구조를 정하지 마라. 콘텐츠가 디렉토리를 만든다.
- **frontmatter 빠뜨리면 안 된다.** 모든 wiki/ 페이지는 반드시 완전한 frontmatter를 가져야 한다.
- **위키의 CLAUDE.md 확인.** `WIKI/CLAUDE.md`에 커스텀 규칙(언어, 추가 타입, 톤 등)이 있으면 반드시 따른다.
- **상태 파일 4개 전부 업데이트.** index.md, log.md, graph.json, absorb-log.json 중 하나라도 빠뜨리면 안 된다.
