# Source

This folder is Cloudflare's official security audit skill, vendored without changes.

- Repository: https://github.com/cloudflare/security-audit-skill
- Path in that repository: `skills/security-audit/`
- Commit: `c1c8a8c1471069fb0e188eeaff69b8e8db6564a8`
- Modified: no. Every file except `LICENSE` (the repository's MIT license, copied from its root) and this `SOURCE.md` is
  byte for byte the same as at that commit.

To update it, copy `skills/security-audit/` again from a newer commit and change the commit above. Don't edit the files
here: how this project uses the skill (the `quick` profile, the output folder outside the project, fixes only with the
user's OK) lives in `CLAUDE.md` and in `.claude/skills/publicar/SKILL.md`.
