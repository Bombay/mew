---
name: mew:ingest
description: 파일을 위키에 수집. "위키에 넣어줘", "수집", "ingest", "기록해줘" 시 사용.
allowed-tools: Write Read Bash(cp *) Bash(mkdir *) Bash(ls *)
---

# Mew Ingest — 원본 수집

원본 자료를 위키의 `raw/` 디렉토리에 수집한다. 수집된 원본은 불변이며, 이후 `/mew:absorb`로 의미 통합한다.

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

## 1단계: 수집 대상 파악

사용자의 입력을 분석하여 아래 세 가지 유형 중 하나를 판별한다:

### 유형 A: 파일 경로 제공

사용자가 파일 경로를 제공한 경우 (예: `~/docs/meeting.md`, `/tmp/report.pdf`).

1. Read 도구로 파일 내용을 읽는다.
2. 파일 확장자를 확인한다:
   - `.md`, `.txt`, `.html` 등 텍스트 → 텍스트로 처리
   - `.png`, `.jpg`, `.jpeg`, `.gif`, `.svg`, `.webp` 등 이미지 → 이미지로 처리
   - 그 외 → 바이너리로 그대로 복사

### 유형 B: 텍스트 직접 입력

사용자가 메시지 내에 텍스트를 직접 붙여넣은 경우 (슬랙 대화, 회의록, 메모 등).

### 유형 C: 티켓 시스템 링크

사용자가 Jira, Linear 등 티켓 시스템 URL을 제공한 경우.

---

## 2단계: SSOT 규칙 적용

수집 전 반드시 SSOT(Single Source of Truth) 규칙을 적용한다:

### 링크만 저장하는 소스 (SSOT가 원본 시스템)

| 시스템 | URL 패턴 예시 |
|--------|---------------|
| Jira | `*.atlassian.net/browse/*`, `*/jira/*` |
| Linear | `linear.app/*` |

이 소스들은 **링크만 저장**한다. 내용을 복사하지 않는다:

```markdown
---
source: jira
title: "DEV-1234: 결제 API 타임아웃 이슈"
ingested_at: 2026-04-10T14:30:00+09:00
type: ticket-link
---

https://team.atlassian.net/browse/DEV-1234
```

사용자에게 안내한다:
```
티켓 시스템(Jira/Linear)은 SSOT 규칙에 따라 링크만 저장합니다.
내용은 원본 시스템에서 직접 확인해주세요.
```

### 전체 내용을 복사하는 소스

| 시스템 | 이유 |
|--------|------|
| Slack | 메시지가 삭제/수정될 수 있음 |
| Confluence | 페이지가 삭제될 수 있음 |
| Outlook | 메일이 삭제될 수 있음 |
| SharePoint | 문서가 이동/삭제될 수 있음 |
| 로컬 파일 | 원본이 변경/삭제될 수 있음 |

이 소스들은 **전체 내용을 raw/에 복사**한다.

---

## 3단계: 파일 이름 결정

수집할 파일의 이름을 결정한다. 이름은 **내용을 설명하는 kebab-case**로 짓는다.

### 이름 규칙

- 형식: `{출처}-{내용요약}-{날짜(선택)}`
- 날짜가 있으면 포함: `MMDD` 또는 `YYYY-MM-DD`
- 모든 이름은 kebab-case

### 예시

| 입력 | 파일 이름 |
|------|-----------|
| 4/10 인프라팀 회의록 | `meeting-infra-0410.md` |
| Slack #payments 스레드 | `slack-payments-thread-0409.md` |
| Confluence 결제 API 문서 | `confluence-payment-api.md` |
| 분기 실적 보고서 | `quarterly-report-2026-q1.md` |
| Jira DEV-1234 | `jira-dev-1234.md` |

### 사용자에게 확인

파일 이름을 결정한 후 사용자에게 확인한다:

```
파일 이름: {제안된 이름}
이대로 저장할까요? (다른 이름을 원하시면 입력해주세요)
```

- 사용자가 빈 응답 또는 확인 → 제안된 이름 사용
- 사용자가 다른 이름 입력 → 해당 이름 사용

---

## 4단계: 저장 구조 결정

수집할 자료의 구성에 따라 저장 구조를 결정한다:

### 단일 텍스트 파일 (이미지 없음)

폴더 없이 파일 하나로 저장한다:

```
{WIKI}/raw/{name}.md
```

### 텍스트 + 이미지 (또는 여러 파일)

관련 파일을 하나의 폴더에 모아 저장한다:

```
{WIKI}/raw/{name}/
├── {name}.md          ← 본문 텍스트
├── image-01.png       ← 관련 이미지
└── image-02.jpg       ← 관련 이미지
```

**이미지는 반드시 관련 텍스트와 같은 폴더에 저장한다.** 별도 경로로 분리하지 않는다.

### 단일 이미지 (텍스트 없음)

이미지만 수집하는 경우에도 폴더로 감싸지 않고 직접 저장한다:

```
{WIKI}/raw/{name}.png
```

---

## 5단계: Frontmatter 추가

텍스트 파일(`.md`)에 frontmatter가 없으면 자동으로 추가한다. 이미 frontmatter가 있으면 누락된 필드만 보완한다.

### 표준 frontmatter

```yaml
---
source: local | slack | confluence | outlook | sharepoint | jira | linear
title: "원본 제목"
ingested_at: 2026-04-10T14:30:00+09:00
---
```

### 필드 설명

| 필드 | 필수 | 설명 |
|------|------|------|
| `source` | 필수 | 원본 출처. 아래 값 중 하나 사용 |
| `title` | 필수 | 원본 제목 또는 내용 요약 |
| `ingested_at` | 필수 | 수집 시각. ISO 8601 + 타임존 (예: `2026-04-10T14:30:00+09:00`) |

### source 값 기준

| 값 | 사용 시점 |
|----|-----------|
| `local` | 로컬 파일, 사용자 직접 입력 텍스트, 출처 불명 |
| `slack` | Slack 메시지/스레드 |
| `confluence` | Confluence 페이지 |
| `outlook` | Outlook 메일 |
| `sharepoint` | SharePoint 문서 |
| `jira` | Jira 티켓 (링크만 저장) |
| `linear` | Linear 이슈 (링크만 저장) |

### 타임스탬프 생성

현재 시각을 ISO 8601 형식으로 생성한다:

```bash
date +%Y-%m-%dT%H:%M:%S%z
```

출력 예: `2026-04-10T14:30:00+0900` → `2026-04-10T14:30:00+09:00` 으로 변환하여 사용한다 (마지막 두 자리 앞에 `:` 삽입).

---

## 6단계: 파일 저장

### 텍스트 파일 저장

Write 도구를 사용하여 frontmatter + 본문을 저장한다.

**예시 — 단일 파일:**

```markdown
---
source: slack
title: "#payments 채널 — API 타임아웃 논의"
ingested_at: 2026-04-10T14:30:00+09:00
---

[원본 텍스트 내용]
```

→ `{WIKI}/raw/slack-payments-timeout-0410.md`

**예시 — 폴더 구조 (텍스트 + 이미지):**

1. 폴더 생성:
```bash
mkdir -p {WIKI}/raw/meeting-infra-0410
```

2. 텍스트 저장: Write 도구로 `{WIKI}/raw/meeting-infra-0410/meeting-infra-0410.md`

3. 이미지 복사:
```bash
cp /path/to/whiteboard.png {WIKI}/raw/meeting-infra-0410/whiteboard.png
```

### 이미지/바이너리 파일 저장

```bash
cp {원본경로} {WIKI}/raw/{대상경로}
```

### 중복 확인

저장 전 동일 경로에 파일이 이미 존재하는지 확인한다:

```bash
ls {WIKI}/raw/{대상파일명} 2>/dev/null
```

- **파일이 이미 존재**: 사용자에게 물어본다:
  ```
  {대상파일명}이 이미 존재합니다.
  덮어쓸까요? (y/n)
  ```
  - **y**: 덮어쓴다 (재수집)
  - **n**: 다른 이름을 제안한다
- **파일이 없음**: 바로 저장한다

---

## 7단계: 완료 보고 및 다음 단계 안내

저장이 완료되면 아래 형식으로 보고한다:

```
수집 완료!

  파일: {WIKI}/raw/{저장된 파일 또는 폴더 경로}
  출처: {source 값}
  제목: {title 값}

다음 단계: /mew:absorb 를 실행하면 이 자료를 위키에 의미 통합합니다.
```

여러 파일을 수집한 경우 목록으로 표시한다:

```
수집 완료! (3건)

  1. {WIKI}/raw/slack-payments-timeout-0410.md (slack)
  2. {WIKI}/raw/meeting-infra-0410/meeting-infra-0410.md (local)
  3. {WIKI}/raw/jira-dev-1234.md (jira, 링크만)

다음 단계: /mew:absorb 를 실행하면 미처리 원본을 위키에 의미 통합합니다.
```

---

## 주의사항

- `raw/` 내 파일은 최초 저장 후 **불변**이다. 같은 소스를 재수집(덮어쓰기)하는 경우만 예외.
- 이미지는 관련 텍스트와 **반드시 같은 폴더**에 저장한다. 별도 이미지 폴더를 만들지 않는다.
- 타임스탬프는 **반드시 타임존을 포함**한 ISO 8601 형식을 사용한다.
- 파일 이름에 공백, 한글, 특수문자를 사용하지 않는다. kebab-case 영문만 사용한다.
- 사용자가 여러 자료를 한 번에 수집 요청하면, 각각을 개별 정보 단위로 분리하여 저장한다.
- SSOT 규칙은 예외 없이 적용한다. 사용자가 Jira 티켓 내용 전체를 복사해달라고 해도 링크만 저장하고 이유를 설명한다.
