# 스프라이트 교체 규칙

여기 있는 그림은 임시본(`scripts/make_placeholder_sprites.py` 산출물)이다.
진짜 도트 그림은 **같은 파일 이름, 같은 픽셀 크기**로 덮어쓰면 코드 수정 없이 바뀐다.

| 파일 | 크기 | 내용 |
| --- | --- | --- |
| `hallway.png` | 320×240 | 위에서 내려다본 복도. 레인(바닥) 좌우 가장자리는 반드시 x=40px, x=280px |
| `ball.png` | 32×32 | 볼링공. 배경 투명 |
| `pin.png` | 16×24 | 서 있는 핀. 배경 투명 |
| `pin-down.png` | 24×16 | 쓰러진 핀. 배경 투명 |

`hallway.png`의 레인 가장자리 위치가 바뀌면 눈금(0cm·105cm)과 공 위치가 전부 어긋난다.
바꿔야 하면 `frontend/src/lane.ts`의 `LANE_LEFT_PCT`/`LANE_RIGHT_PCT`도 같이 고칠 것.
