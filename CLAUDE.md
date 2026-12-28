# 클로드가 먼저 읽을 것

@AGENTS.md

## 할 일과 테스트 계정은 어디에 있나

둘 다 DoIt2 출시 체크리스트 문서에 있다. 저장소 주인의 Claude 계정으로만 열린다.

- 할 일, 질문, 끝난 일: https://claude.ai/artifact/VTnFzRrGh9NDmcgpthxbjC
- 테스트 계정, 심사용 계정: https://claude.ai/artifact/VTnFzRrGh9NDmcgpthxbjC#b39ae2e7-8202

Claude Docs 커넥터로 읽는다. 커넥터가 없거나 열리지 않으면 짐작하지 말고 저장소 주인에게 물어본다.

## 계정을 정리할 때

- 지우기 전에 위의 '테스트 계정' 탭을 먼저 읽는다. 거기 있는 테스트용 계정은 남긴다.
- 다른 사람과 공간을 같이 쓰는 계정은 지우지 않는다.
- 먼저 조회만 해서 몇 개인지 보여 주고, 저장소 주인이 좋다고 한 뒤에 지운다. 되돌릴 수 없다.
- 보여 줄 때 닉네임, 가입일, 마지막 사용일도 같이 보여 준다. 이름이 있거나 최근 30일 안에 쓴 계정은 따로 물어본다.
- 지우기 직전에 `select backup.take('cleanup')`로 백업한다. 정리할 때는 `backup_forget`을 부르지 않는다 (7일 동안 되살릴 수 있게).
- 본인이 메일로 지워 달라고 한 계정은 지운 뒤 `select public.backup_forget('계정 id')`로 백업에서도 지운다.
- 되살리기: `backup.restore_user` (`supabase/migrations/20261228210000_nightly_backup.sql`에 설명). 사진 파일은 백업에 없다.
- 정리한 뒤에는 그 탭도 고친다.

이 저장소는 공개다. 계정 id, 계정 코드, 관리자 PIN은 여기에 적지 않는다.
