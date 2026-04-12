---
name: mew:status
description: 위키 통계. "위키 상태", "status" 시 사용.
allowed-tools: Read Glob Bash(wc *) Bash(find *) Bash(git *) Bash(awk *)
---

# Status — 위키 상태 확인

위키의 현재 상태와 통계를 수집하여 깔끔하게 보여준다.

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

이하 모든 단계에서 위키 경로를 `{WIKI}` 로 표기한다.

---

## 1단계: 통계 수집

아래 항목을 수집한다. 가능한 한 **병렬**로 수집하여 속도를 높인다.

### 1-1. 총 페이지 수

`wiki/` 디렉토리 내 `.md` 파일 수를 센다:

```bash
find {WIKI}/wiki -name "*.md" -type f | wc -l
```

### 1-2. 타입별 분포

frontmatter의 `type` 필드를 **frontmatter 펜스 내에서만** 파싱한다. 일반 본문에 나타나는 `type:` 문자열을 잘못 매칭하지 않도록 `---` 펜스를 인식해야 한다.

```bash
find {WIKI}/wiki -name "*.md" -type f -exec awk '
  /^---$/ { f++; next }
  f==1 && /^type:[[:space:]]*/ { sub(/^type:[[:space:]]*/,""); gsub(/[[:space:]]+$/,""); print; exit }
' {} \; | sort | uniq -c | sort -rn
```

타입별로 카운트를 집계한다 (예: person 5, project 3, decision 2, ...).

### 1-2a. 타입/디렉토리 일치 검사 (품질 신호)

`wiki/` 하위 디렉토리명과 frontmatter `type` 값이 일치하지 않는 페이지를 찾는다. 이는 흡수 단계의 실수를 드러내는 신호다.

```bash
for f in $(find {WIKI}/wiki -name "*.md" -type f); do
  dir_name=$(basename $(dirname "$f"))
  page_type=$(awk '/^---$/ { f++; next } f==1 && /^type:[[:space:]]*/ { sub(/^type:[[:space:]]*/,""); gsub(/[[:space:]]+$/,""); print; exit }' "$f")
  # Allow: wiki 루트(단일) + 복수형 디렉토리(services → service 타입 허용)
  dir_singular="${dir_name%s}"
  if [ -n "$page_type" ] && [ "$page_type" != "$dir_name" ] && [ "$page_type" != "$dir_singular" ]; then
    echo "$f: type=$page_type, dir=$dir_name"
  fi
done
```

- 일치하지 않는 페이지 수만 카운트 (디테일은 lint에서 처리)
- 0건이면 보고 생략, 1건 이상이면 경고 섹션에 표시

### 1-3. 총 원본(raw) 수

`raw/` 디렉토리 내 **점 파일 제외** 한 실제 소스 파일 수를 센다. `.gitkeep` 같은 자리표시 파일은 원본이 아니다.

```bash
find {WIKI}/raw -type f ! -name ".*" | wc -l
```

### 1-4. 미처리 원본 수

Read 도구로 `{WIKI}/_state/absorb-log.json`을 읽어 `absorbed` 객체의 키 수를 파악한다.

**미처리 수** = (총 원본 수) - (absorbed 키 수)

absorb-log.json이 없거나 비어 있으면 모든 원본이 미처리다.

### 1-5. 총 관계(edge) 수

Read 도구로 `{WIKI}/_state/graph.json`을 읽어 `edges` 배열 길이를 확인한다.

관계 타입별 분포도 함께 집계한다 (`r` 필드 기준):

```
edges 배열을 순회하며 타입별 카운트
```

graph.json이 없거나 edges가 비어 있으면 `0개` 로 표시한다.

### 1-6. 마지막 흡수 시각

absorb-log.json에서 모든 `absorbedAt` 값 중 **가장 최근** 시각을 찾는다.

absorb-log.json이 없거나 비어 있으면 `(아직 없음)`으로 표시한다.

### 1-7. 마지막 동기화 시각

Git 로그에서 가장 최근 커밋 시각과 상대 시간을 함께 가져온다:

```bash
git -C {WIKI} log -1 --format="%ci (%cr)" 2>/dev/null
```

원격 저장소가 있으면 마지막 push 시각도 확인한다:

```bash
git -C {WIKI} log origin/main -1 --format="%ci (%cr)" 2>/dev/null
```

Git 저장소가 아니거나 커밋이 없으면 `(아직 없음)`으로 표시한다.

### 1-8. 최근 변경 페이지 5개

Git 로그에서 wiki/ 하위 파일 중 최근 변경된 파일을 가져오되, **현재 워크트리에 실제로 존재하는 파일만** 포함한다. `--all` 을 사용하지 않고 `HEAD` 기반으로 스캔한다.

```bash
git -C {WIKI} log HEAD --pretty=format: --name-only -- wiki/ 2>/dev/null \
  | awk 'NF && !seen[$0]++' \
  | while read f; do
      [ -f "{WIKI}/$f" ] && echo "$f"
    done \
  | head -5
```

각 파일에 대해 마지막 커밋 메시지를 가져온다:

```bash
git -C {WIKI} log -1 --format="%s" -- {파일경로}
```

---

## 2단계: 결과 출력

### 빈 위키 감지

총 페이지 수와 총 원본 수가 모두 0이면, 표 대신 온보딩 메시지를 출력:

  🌱 아직 위키가 비어 있습니다.
  
  시작하려면:
    1. /mew:ingest — 원본(회의록, 슬랙, 문서)을 수집
    2. /mew:absorb — 수집한 원본을 위키에 흡수
    3. /mew:query  — 위키에 질문하기

이 경우 이하 표 출력은 건너뛴다.

수집한 통계를 아래 형식으로 깔끔하게 출력한다:

```
📂 위키 상태: {위키 이름 또는 경로}

┌─────────────────────────────────────────┐
│ 총 페이지 수          │ {N}개            │
│ 총 원본(raw) 수       │ {M}개            │
│ 미처리 원본           │ {K}개            │
│ 총 관계 수            │ {E}개            │
├─────────────────────────────────────────┤
│ 타입별 분포                              │
│   person              │ {n1}개           │
│   project             │ {n2}개           │
│   decision            │ {n3}개           │
│   concept             │ {n4}개           │
│   ...                 │ ...              │
├─────────────────────────────────────────┤
│ 관계 타입 분포                           │
│   leads               │ {r1}개           │
│   affects             │ {r2}개           │
│   depends_on          │ {r3}개           │
│   ...                 │ ...              │
├─────────────────────────────────────────┤
│ 마지막 흡수           │ {시각}           │
│ 마지막 동기화(로컬)   │ {시각}           │
│ 마지막 동기화(원격)   │ {시각}           │
├─────────────────────────────────────────┤
│ 최근 변경 페이지                         │
│   1. {파일명} — {커밋 메시지}            │
│   2. {파일명} — {커밋 메시지}            │
│   3. {파일명} — {커밋 메시지}            │
│   4. {파일명} — {커밋 메시지}            │
│   5. {파일명} — {커밋 메시지}            │
└─────────────────────────────────────────┘
```

### 품질 경고 (선택적)

`타입/디렉토리 일치 검사`(1-2a) 결과 1건 이상 불일치가 있으면 아래 섹션을 표 뒤에 추가한다:

```
⚠ 품질 경고
  {X}개 페이지의 type이 디렉토리명과 일치하지 않음
  → /mew:lint 로 상세 확인 및 수정
```

### 출력 규칙

- 미처리 원본이 0이면 `0개 (모두 처리됨)` 으로 표시
- 미처리 원본이 1개 이상이면 `{K}개 ← /mew:absorb 로 처리 가능` 으로 안내
- 타입별 분포에서 0개인 타입은 표시하지 않는다
- 관계 타입 분포도 0개인 타입은 생략
- 시각은 `1-7`에서 얻은 `%ci (%cr)` 포맷을 그대로 사용 (예: `2026-04-10 14:30:00 +0900 (2 hours ago)`)
- 원격 저장소가 없으면 `마지막 동기화(원격)` 행을 생략한다
- 최근 변경 페이지가 5개 미만이면 있는 만큼만 표시한다
- Git 저장소가 아닌 경우 동기화/변경 관련 항목은 `(Git 미설정)` 으로 표시한다
