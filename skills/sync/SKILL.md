---
name: mew:sync
description: 위키 동기화. "위키 동기화", "sync", "push" 시 사용.
disable-model-invocation: true
allowed-tools: Bash(git *)
---

# Sync — 위키 동기화

위키 저장소를 원격과 동기화한다. pull → commit → push 순서로 진행한다.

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

## 0-1단계: Git 저장소 확인

```bash
git -C {WIKI} rev-parse --git-dir 2>/dev/null
```

**Git 저장소가 아니면** 사용자에게 안내하고 중단한다:

```
{WIKI}는 Git 저장소가 아닙니다.

버전 관리를 시작하려면:
  git -C {WIKI} init -b main
  git -C {WIKI} add -A
  git -C {WIKI} commit -m "init: Mew 위키"

또는 /mew:setup 으로 처음부터 다시 설정할 수 있습니다.
```

---

## 1단계: 원격 저장소 확인

원격 저장소가 설정되어 있는지 확인한다:

```bash
git -C {WIKI} remote -v
```

- **원격이 있음**: `HAS_REMOTE=true` 플래그 설정, 2단계(pull) 진행
- **원격이 없음**: `HAS_REMOTE=false` 플래그 설정, 2단계(pull)와 4단계(push)를 **건너뛴다**. 단, 3단계(로컬 커밋)는 계속 수행한다.
  
  로컬 전용 위키도 git 버전 관리가 필요하므로 변경사항은 커밋해야 한다. 이후 원격이 추가되면 `/mew:sync` 재실행으로 push 가능.
  
  3단계 완료 후 사용자에게 안내:
  ```
  원격 저장소가 설정되어 있지 않습니다. 로컬 커밋만 수행했습니다.
  원격을 추가하려면:
    git -C {WIKI} remote add origin <URL>
    git -C {WIKI} push -u origin main
  ```

---

## 2단계: Pull — 원격 변경사항 가져오기

**`HAS_REMOTE=false` 이면 이 단계를 건너뛴다.**

```bash
git -C {WIKI} pull --rebase
```

### 충돌 발생 시

**pull 충돌 시**:

```
원격의 변경사항과 로컬이 충돌합니다.
git이 충돌 마커(<<<<<<<, ======, >>>>>>>)를 파일에 삽입했습니다.

해결 방법:
  1. 충돌 파일 확인: git -C {WIKI} status
  2. 수동으로 편집하여 충돌 해결
  3. git -C {WIKI} add <해결된_파일>
  4. git -C {WIKI} rebase --continue
  5. /mew:sync 재실행

복잡하면 rebase 취소:
  git -C {WIKI} rebase --abort
```

충돌 시 여기서 **중단**한다. 이후 단계를 진행하지 않는다.

### Pull 결과 기록

pull로 가져온 변경사항 수를 기록해 둔다. 출력에서 변경 파일 수를 파악한다. `Already up to date.`이면 0건이다.

---

## 3단계: 로컬 변경사항 확인 및 커밋

로컬에 커밋되지 않은 변경사항이 있는지 확인한다:

```bash
git -C {WIKI} status --porcelain
```

- **변경사항이 없으면**: 커밋을 건너뛰고 4단계로 간다.
- **변경사항이 있으면**: 아래를 실행한다.

### 3-1. 변경 파일 목록 파악

`git status --porcelain` 출력에서 변경된 파일 목록을 파악한다.

### 3-2. 커밋 메시지 자동 생성

변경된 파일들을 분석하여 커밋 메시지를 자동 생성한다. 규칙:

- **파일 1~3개**: 파일명을 나열한다.
  - 예: `wiki: payment-api.md, kim-cheolsu.md 업데이트`
- **파일 4개 이상**: 요약한다.
  - 예: `wiki: 페이지 7개 업데이트, 원본 2개 추가`
- **접두사 규칙**:
  - wiki/ 파일만 변경 → `wiki:`
  - raw/ 파일만 변경 → `raw:`
  - 혼합 → `sync:`
  - 상태 파일(_state/) 포함 → 접두사에 포함하지 않음 (위 규칙 유지)

### 3-3. Stage + Commit

```bash
git -C {WIKI} add -A
git -C {WIKI} commit -m "{생성된 커밋 메시지}"
```

---

## 4단계: Push — 원격에 반영

**`HAS_REMOTE=false` 이면 이 단계를 건너뛴다** (1단계에서 원격이 없다고 확인됨).

푸시할 커밋이 있는지 확인한다:

```bash
git -C {WIKI} log @{u}..HEAD --oneline 2>/dev/null
```

- **푸시할 커밋이 없으면**: push를 건너뛴다.
- **푸시할 커밋이 있으면**:

```bash
git -C {WIKI} push
```

### push 실패 원인별 안내

git push의 stderr를 분석하여 아래 원인별로 분기한다:

**"Authentication failed"** (인증 실패):
```
인증에 실패했습니다. 해결 방법:
  - HTTPS: Personal Access Token 필요 (git config credential.helper)
  - SSH: ssh 키 등록 확인 — ssh -T git@gitlab.com
```

**"Could not resolve host"** (네트워크 오류):
```
네트워크 연결을 확인해주세요.
```

**"non-fast-forward"** / **"rejected"** (원격 최신):
```
원격 저장소가 앞서있습니다. pull 후 재시도하세요:
  git -C {WIKI} pull --rebase
  그 다음 /mew:sync 재실행
```

**"permission denied"** (권한 없음):
```
GitLab 프로젝트의 멤버 권한을 확인하세요.
```

**그 외**:
```
원본 오류:
  {git 출력}

해결이 어려우면 수동으로 확인하세요:
  cd {WIKI} && git push
```

---

## 5단계: 결과 보고

동기화 결과를 아래 형식으로 보고한다:

```
동기화 완료!

  Pull: {N}건 변경사항 수신
  Push: {M}개 커밋 전송

  커밋 메시지: {커밋 메시지} (커밋이 있었을 경우)
```

변경사항이 전혀 없었을 경우:

```
이미 최신 상태입니다. 동기화할 내용이 없습니다.
```
