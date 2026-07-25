# GymBuddy — 운동메이트

실제 사람들이 같은 체육관 대기열에 들어가고, 정원이 차면 **실시간 단톡방**으로 대화하는 공개 웹앱입니다.

## 서버 두 가지

| | 임시 공개 (Cloudflare) | 실제 서버 (프로덕션) |
|---|---|---|
| 여는 법 | `go-public.bat` (터널) + `npm run dev` | **`실제서버열기.bat` 더블클릭** |
| 주소 | 터널 URL (아래) | http://localhost:3080 |
| 용도 | 친구에게 링크 공유 | PC에서 안정적으로 같은 사이트 사용 |

> **임시 공개 주소:** https://visitors-emperor-arrangement-treasure.trycloudflare.com  
> (이 터널을 끄지 않으면 계속 쓸 수 있습니다. 다시 열면 주소가 바뀝니다)

## 실제 서버 열기

`실제서버열기.bat` 더블클릭 → 브라우저에서 http://localhost:3080

임시 Cloudflare 터널(포트 3000)과는 **별도**라서, 터널을 켠 채로도 실제 서버를 같이 쓸 수 있습니다.

## PC에서 공개 터널만 다시 열기

`go-public.bat` 더블클릭 → 터미널에 나오는 `https://….trycloudflare.com` 주소를 공유하세요.

또는:

```bash
npm install
npm run dev
# 다른 터미널에서
npm run public
```

> `index.html`을 더블클릭하면 동작하지 않습니다.

## 24시간 상시 공개 (Render 무료 · 고정 URL)

PC를 꺼도 사이트가 유지되게 하려면:

1. 이 프로젝트를 GitHub에 올린다
2. [Render](https://render.com) 가입 → **New → Blueprint** → GitHub 저장소 연결
3. `render.yaml`이 자동으로 웹 서비스를 생성한다
4. 배포가 끝나면 `https://….onrender.com` 주소가 고정 공개 URL이 된다

Docker로도 배포 가능합니다 (`Dockerfile` 포함).

## 사용 방법

1. 온보딩(프로필 · 헬스장 · 이용권 인증)
2. 같은 헬스장 대기열에 2명 모이면 단톡방 오픈
3. 실시간으로 약속 잡기

대기열·채팅은 서버에 공유되며 `data/store.json`에 저장됩니다.
