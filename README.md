# Mew

> 짧은 Mew가 모여 지식이 된다.

**AI-Native Knowledge Wiki for Claude Code** — Karpathy의 LLM Wiki 아이디어에서 출발한, Claude Code 안에서 대화하듯이 관리하는 팀 지식 위키 플러그인.

---

## What is Mew

Mew는 Claude Code 플러그인으로 동작하는 AI-native 지식 위키입니다. 회의록, Slack 스레드, 결정 사항, 사람, 프로젝트 같은 흩어진 정보 조각을 **원본(raw)** 으로 수집하고, AI가 이를 **의미 단위 페이지(wiki)** 로 통합합니다. 사용자는 파일을 직접 편집하는 대신 자연어로 지시하고("이 회의록 위키에 넣어줘"), Mew가 수집 → 흡수 → 쿼리 → 린트 → 동기화까지 전 과정을 자동화합니다.

설계 철학은 단순합니다: **플러그인은 소프트웨어(관리 방법)**, **저장소는 데이터(지식)**. 플러그인은 표준 절차와 스키마를 내장하고, 위키 저장소는 Git 레포로 독립적으로 버전 관리됩니다. 하나의 플러그인 설치로 개인 메모장부터 팀 위키, 부서 지식 베이스까지 확장할 수 있습니다.

---

## Features

- **7 Skills** — `setup`, `ingest`, `absorb`, `query`, `lint`, `sync`, `status`
- **SessionStart Hook** — 세션 시작 시 위키 상태 한 줄 요약을 컨텍스트로 주입 (<500자)
- **PostToolUse(Write) Hook** — `wiki/` 편집 시 frontmatter 자동 검증
- **Ontology via `graph.json`** — 페이지 간 관계(belongs_to, leads, affects, blocks, originated_from …)를 그래프로 추적해 멀티홉 쿼리 지원
- **Multi-Project Reference via `@import`** — 코드 레포의 `CLAUDE.md`에서 `@~/mew-wiki/CLAUDE.md`로 위키를 참조해, 어떤 프로젝트에서든 동일한 지식에 접근
- **SSOT 규칙 내장** — 티켓(Jira/Linear)은 링크만, 소멸성 소스(Slack/Confluence)는 원본 복사
- **증분 Absorb** — 새 원본 추가 시 기존 페이지와 관계 보존 후 병합

---

## Installation

### From GitHub (공개 레포)

```bash
git clone https://github.com/Bombay/mew ~/.local/share/claude-plugins/mew
claude --plugin-dir ~/.local/share/claude-plugins/mew
```

### 개발/테스트 (로컬 디렉토리)

```bash
claude --plugin-dir /path/to/mew
```

### 사내 마켓플레이스 (예정)

```bash
claude plugin add mew
```

설치 후 Claude Code 세션을 재시작하면 `/mew:*` 스킬이 자동 인식됩니다.

---

## Quick Start

```text
1. /mew:setup 실행
2. 시나리오 선택:
   - personal create: 로컬에 새 개인 위키 생성
   - team join:       기존 Git URL로 팀 위키 참여
   - team create:     새 Git 레포로 팀 위키 생성
3. 일상 사용 (자연어):
   "이 회의록 위키에 넣어줘"     → ingest + absorb
   "Q2 결제 API 현황 알려줘"     → query
   "위키 정리해줘"               → lint
   "위키 동기화"                 → sync
```

`/mew:setup`이 자동으로 `MEW_WIKI_PATH` 환경 변수와 `additionalDirectories` 설정, 그리고 `@import` 링크를 구성합니다.

---

## Skills Reference

| Skill | Description | Example |
|---|---|---|
| `/mew:setup` | 위키 생성 또는 팀 위키 참여 (대화형) | `/mew:setup` |
| `/mew:ingest` | 원본 자료를 `raw/`에 정보 단위로 저장 | "이 파일 넣어줘" |
| `/mew:absorb` | 미처리 원본을 의미 통합해 `wiki/` 페이지에 반영 | "위키 흡수해줘" |
| `/mew:query` | `index.md` + `graph.json` 기반 질의응답, 유의미한 답은 위키에 기록 | "Q2 현황 알려줘" |
| `/mew:lint` | 모순/stale/고아/누락참조/데이터갭 5종 검사 | "위키 정리해줘" |
| `/mew:sync` | `git pull → commit → push`, 충돌 감지 | "위키 동기화" |
| `/mew:status` | 페이지 수, 타입 분포, 미처리 raw, 최근 변경 통계 | "위키 상태" |

---

## Wiki Structure

`/mew:setup`이 생성하는 표준 위키 레이아웃입니다.

```text
mew-wiki/
├── CLAUDE.md              ← 이 위키만의 커스텀 규칙 (언어, 톤, 추가 타입 등)
├── index.md               ← 전체 페이지 카탈로그
├── log.md                 ← 시간순 변경 기록 (append-only)
├── _state/
│   ├── graph.json         ← 페이지 간 관계 온톨로지
│   └── absorb-log.json    ← 흡수 처리 이력 (중복 방지)
├── raw/                   ← 원본 (immutable, 정보 단위)
│   ├── slack-thread-0408.md
│   └── meeting-0409/
│       ├── meeting-0409.md
│       └── whiteboard.png
├── wiki/                  ← AI가 관리하는 지식 페이지 (자연 발생)
│   └── person/, project/, decision/, ...
├── .gitattributes         ← Git LFS (이미지/대용량)
└── .gitignore
```

### 페이지 Frontmatter 스키마

```yaml
---
title: 페이지 제목
type: person | project | process | decision | concept | era | (커스텀)
created: 2026-04-10T14:30:00+09:00
updated: 2026-04-10T15:45:12+09:00
owner: team-alpha
sources:
  - raw/meeting-0409/meeting-0409.md
tags: [payment, api]
summary: 한 줄 요약.
---
```

---

## Core Concepts

- **Raw sources are immutable** — `raw/`는 원본 보관소입니다. 수정하지 않고, 필요하면 새 파일을 추가합니다.
- **Wiki pages are AI-maintained** — `wiki/` 페이지는 Mew가 생성·갱신합니다. 사람이 직접 편집할 수도 있지만, 기본 흐름은 `ingest → absorb`를 통한 자동 반영입니다.
- **Relations tracked in `graph.json`** — 페이지 간 `belongs_to`, `leads`, `affects`, `blocks`, `originated_from` 등 9가지 관계가 온톨로지로 저장되어 멀티홉 질의를 가능하게 합니다.
- **SSOT (Single Source of Truth)** — 티켓 시스템(Jira, Linear)은 **링크만** 기록합니다. 상태를 복사하지 않습니다. 소멸 가능 소스(Slack, Confluence, Outlook, SharePoint)는 **원본을 `raw/`에 복사**합니다.
- **Structure emerges from data** — 디렉토리 구조를 미리 설계하지 않습니다. 흡수 과정에서 필요한 타입이 자연 발생합니다.
- **Compounding queries** — 질의응답 결과도 유의미하면 위키에 기록되어, 쓸수록 지식이 복리로 쌓입니다.

---

## Cross-Project Wiki Reference

코드 레포의 `CLAUDE.md` 상단에 `@import`를 추가하면 어떤 프로젝트에서든 동일한 위키에 접근할 수 있습니다.

```markdown
# CLAUDE.md
@~/mew-wiki/CLAUDE.md
```

`/mew:setup`이 `additionalDirectories`에 위키 경로를 등록하므로, Claude Code가 위키 파일을 직접 읽고 쓸 수 있습니다.

---

## Troubleshooting

**스킬이 안 보여요**
- Claude Code 세션을 재시작하거나 `/reload-plugins`를 실행합니다.
- `claude --plugin-dir /path/to/mew`로 재로드하거나, 플러그인을 재설치합니다.
- `.claude-plugin/plugin.json`이 존재하는지 확인합니다.

**위키 파일을 못 읽어요**
- `MEW_WIKI_PATH` 환경 변수가 설정되어 있는지 확인합니다.
- Claude Code settings의 `additionalDirectories`에 위키 경로가 포함되어 있는지 확인합니다.
- 경로에 심볼릭 링크가 있다면 절대 경로로 변경해 보세요.

**`graph.json`이 깨졌어요**

1. **Git에서 복구 (권장)**: `git -C $MEW_WIKI_PATH checkout HEAD -- _state/graph.json`
2. **전체 재빌드**: absorb-log도 함께 초기화해야 `/mew:absorb`가 모든 원본을 재처리합니다:
   ```bash
   cp $MEW_WIKI_PATH/_state/graph.json{,.bak}
   echo '{"edges": []}' > $MEW_WIKI_PATH/_state/graph.json
   echo '{"absorbed": {}}' > $MEW_WIKI_PATH/_state/absorb-log.json
   # 그 다음 Claude Code에서:
   # /mew:absorb
   ```
   → 모든 raw/ 원본을 다시 흡수하여 graph.json과 위키 페이지를 재구성합니다.

**SessionStart 훅이 실행되지 않아요**
- `scripts/session-start.mjs`가 Node.js로 실행 가능한지 확인합니다 (`node --version ≥ 18`).
- 훅 타임아웃은 5초입니다. 위키 크기가 크면 `hooks/hooks.json`에서 조정합니다.

**`/mew:sync`에서 충돌이 났어요**
- Mew는 충돌을 자동 해결하지 않습니다. 위키 레포에서 `git status`로 확인 후 수동 머지하세요.
- 머지 후 `/mew:lint`로 정합성 재검증을 권장합니다.

---

## Credits & References

Mew는 다음 선행 작업에서 영감을 받았습니다.

- [Andrej Karpathy — LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- [Farzaa — Personal Knowledge Wiki](https://gist.github.com/farzaa/c35ac0cfbeb957788650e36aabea836d)

## License

MIT — see [LICENSE](./LICENSE).
