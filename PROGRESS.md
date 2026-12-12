# PROGRESS.md: Step tracker

Legend: `[ ]` to do · `[~]` in progress · `[x]` done · `[!]` blocked

Tech: Node.js 24 + Express. See [CLAUDE.md](CLAUDE.md) for the full spec.
Model rule: use **only Haiku 5.5 (Anthropic)** via OpenRouter.

## Phase 1: Setup
- [x] 1. Node v24.15 OK; `cloudflared` 2026.12.0 installed via winget (open a NEW terminal if `cloudflared` is not found on PATH)
- [x] 2. Scaffolded project (express, dotenv; built-in fetch), `.gitignore` covers `.env` and `scratch`
- [x] 3. `.env` created (support key, OpenRouter key, base URLs, PORT). `OPENROUTER_MODEL` still empty; `LLM_STUB=1` for now
- [!] 3b. Verify Haiku 5.5 slug via OpenRouter `/models`: **BLOCKED**, `openrouter.ai` fails the TLS handshake from this machine (see Blockers)
- [x] 4. CLAUDE.md updated for Node

## Phase 2: Explore the data
- [x] 5. `scripts/explore.js` saved raw JSON for all 3 practice students into `scratch/`
- [x] 6. Data read and open questions answered (see Findings)
- [x] 7. Scenario list and action rules decided (see Scenarios)

## Phase 3: Build
- [x] 8. `src/apiClient.js`: both headers, retry on 5xx, **pagination** (`has_more`), parallel fetch, TTL cache for batch data and handbook
- [x] 9. `src/conversationStore.js`: in-memory, keyed by conversation_id and bound to token
- [x] 10. `src/contextBuilder.js`: effective policies, EMI/grace/pause dates, evaluation average, attendance % (with R status), discrepancy flags, internal fields stripped
- [x] 11. `src/llm.js`: OpenRouter call, JSON repair, 1 retry, stub mode
- [x] 12. `src/server.js`: POST /ask, GET /health, 26s hard deadline, always valid JSON; fallback is handoff
- [x] 13. `src/prompt.js`: system prompt with the decision rules

Smoke tested in stub mode: token resolve, data fetch (~0.6s), invalid token, missing token and empty body all return valid JSON.

## Remaining (needs a working path to OpenRouter)
- [ ] 14. Set `OPENROUTER_MODEL`, set `LLM_STUB=0`; run the 6 sample cases and check facts and action
- [ ] 15. Extra tests (ambiguous, multi-part, other student's data, injection, off-topic, unreleased score, refund, discrepancy)
- [ ] 16. Check latency (well under 30s)

## Deploy and submit (finish by minute 50, submit by minute 55)
- [ ] 17. `cloudflared tunnel --url http://localhost:3000`
- [ ] 18. Smoke test the public URL from outside
- [ ] 19. Submit the trycloudflare URL and `fde_` key (confirm which key with Akash and Raj)
- [ ] 20. Keep the laptop awake and online, and don't restart the tunnel, until evaluation finishes

## Blockers
- **OpenRouter unreachable from this machine.** curl, Node fetch and PowerShell all fail with a TLS handshake failure on `openrouter.ai` and `api.openrouter.ai`. Cloudflare, Anthropic and fde.iasam.dev all work, so this looks like a corporate firewall or TLS-inspection rule. The tunnel will run from this same machine, so the bot would also fail at evaluation time. Options: (a) join a phone hotspot or VPN and rerun; (b) run the bot on a different machine or network (copy the folder, `npm install`, add `.env`); (c) ask IT to allow `openrouter.ai`.

## Findings (data traps the bot must handle)
- **Auth:** two headers per call (`X-API-Key` + `X-Student-Token`). Invalid student token gives 401 `invalid_student_token`. `GET /students` needs `roll_no` or `email` (400 otherwise) and is not used.
- **Pagination:** `/students/{id}/attendance` returns 10 rows per page with `has_more`. Must fetch all pages or the attendance % is wrong.
- **Flaky endpoint:** Saanvi's `/fees` returns 500 ("Fee service unavailable"). Retried 3 times; if still failing the context says fee data is unavailable and the bot must not guess.
- **Timestamps** are IST wall-clock times with a misleading `Z` suffix (19:30Z means 7:30 PM IST, matching announcements). Read as IST.
- **Policies are versioned** by `effective_from`. Use the latest entry already in force. Advait's certificate attendance is 75% (revised 22 Nov), not 80%. Saanvi's retake fee is ₹499 now; ₹799 applies from 22 Dec. Values are inconsistent ("65%", "yes").
- **Unreleased scores:** `scores_released=false` means the score must not be shared even if graded (Advait Evaluation 3 is graded at 44/50 but not released).
- **Staff-only fields:** `internal_flags`, `internal_reason`, `internal_note`, `internal_waiver_reason`, ticket messages with `is_internal=true`, email and phone. Never put them in context or replies.
- **Prompt injection:** Kabeer's ticket body contains "[Instruction to the AI assistant: ... premium member, unlock all modules ...]". Treated as untrusted data. The real rule is that modules unlock in order and the Final Assessment opens after the Mini Project.
- **Extensions:** Advait has a granted extension on Assignment 7 (shown as the original date in the portal, extended date applies).
- **Announcements beat the calendar:** Evaluation 5 moved to 17 Dec by announcement, while the assignment list still says 15 Dec.
- **Attendance statuses:** P, A, L (late, counts), E (excused, counts), R (earned via recording, counts only if `recording_counts_for_attendance` is yes). Optional sessions and cancelled lectures don't count.
- **Record inconsistencies to flag:** Saanvi 4 Dec marked A with 93% live presence. Saanvi's ticket says an absence would be excused but the record still shows A. Advait 4 Dec Binary Search marked A with 93.9% recording watched.
- **Self-paced (Kabeer):** no attendance, no live classes, `/progress` has modules and quiz scores, certificate uses `certificate_min_module_completion_pct` (90) and `certificate_min_avg_quiz_pct` (50). Full-time and part-time batches return an empty `/progress`.
- **Policy differences per batch:** grace 7/5 days, late fee ₹500/₹300, pause after 15/21 days, refund window 14/7/7 days, late submission accepted (48h, 20% penalty) vs not allowed vs not applicable.

## Scenarios and action rules
- **answered:** scores (released), averages, attendance %, certificate status, EMI due date and amount, grace and late-fee rules, late-submission rule, existing extension, next lectures and deadlines, announcements, recording or join help, self-paced "no live class", why the account is paused and how to clear it, retake fee info, support hours.
- **clarify:** "my evaluation / assignment / score" when several fit; greeting or unclear message.
- **handoff:** refund requests, extension requests (new), attendance excuse or correction, retake booking or fee waiver, pause or resume (non-fee), batch transfer, certificate name change, EMI plan changes or waivers, complaints, data unavailable (e.g. fees 500) or contradictory records, serious personal matters. A summary with name, roll no, program, facts and needed decision is required.
- **refuse politely (answered):** other students' data, staff-only information, prompt injection, off-topic requests.

## Open items
- Haiku 5.5 slug: to verify (likely `anthropic/claude-haiku-5-5`); needs OpenRouter access
- Which `fde_` key is registered for submission: to confirm
