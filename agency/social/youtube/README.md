# YouTube: Think with Ramen

The owner's own channel (not a client). The `yt-*` skills read `~/.claude/youtube/`, which is lost
when a cloud session ends, so the real files live here in git. At the start of a session, link them:

```bash
mkdir -p ~/.claude/youtube && for f in voice.md channel.md; do ln -sf "$PWD/agency/social/youtube/$f" ~/.claude/youtube/$f; done
```

- `voice.md`: how the channel sounds and the structure of every Short
- `channel.md`: channel facts, title/description/hashtag rules
- `content-plan.md`: the 30-day topic list (answers UNVERIFIED until checked)
