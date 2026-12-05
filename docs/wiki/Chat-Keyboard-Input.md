# Send chat with Enter and preserve IME and multiline input

DEV-351, DEV-549

One-to-one chat enables Enter-to-send and Shift+Enter newlines, retains the send button and refuses empty or duplicate submissions. Web composition listeners and the keyCode 229 guard prevent Korean IME confirmation from submitting, including a following native beforeinput line-break event. On desktop browsers, line-break requests without keydown submit once. Since DEV-549 (PM, December 2) the news room sends with Enter too on desktop browsers (a mouse or trackpad and a physical keyboard): the farmer's post opens the same confirm sheet as the send button, and the consumer's reply goes out at once. In both 1:1 chat and the news room, Shift+Enter, Cmd+Enter and Ctrl+Enter insert a newline at the cursor. The news room placeholder stays without the Enter hint, and the native apps keep the return key as a newline in the news room. Phone and tablet browsers (no fine pointer, checked on every key press) never send with Enter: in both 1:1 chat and the news room the return key adds a newline and the send button sends, the usual convention (Slack, Discord, KakaoTalk web). There the 1:1 chat placeholder also drops the "· Enter로 전송" hint. The native apps are unchanged. Retry and idempotent sending continue through ChatThread.

A focused message in one-to-one web chat supports Ctrl/Cmd+C to copy its body. Select All stays inside the message interaction. The composer retains normal text selection and copying.

The source of truth is the related Korean feature specification and the issue-specific task file. Production deployment is a separate post-merge step.
