export type Evaluation={id:number;job:number;fit_score:number;priority:'high'|'medium'|'low';recommendation:'apply'|'maybe'|'skip';summary:string;main_match_reasons:string[];main_gaps:string[];required_skills:string[];nice_to_have_skills:string[];matched_skills:string[];missing_skills:string[];cv_adjustment_notes:string;interview_prep_notes:string;risk_notes:string;next_action:string;skill_statuses?:Record<string,string|{status?:'match'|'weak'|'unknown';display?:string}>;created_at:string}
// TASK-126 AC4: has_mailbox_history is list-only (JobLeadListSerializer's Exists() annotation) --
// undefined on a job fetched from /api/jobs/<id>/ (JobLeadSerializer, no such field on the wire).
export type Job={id:number;company:string;title:string;location:string;url:string;source:string;raw_description:string;original_source_text?:string;pending_source_text?:string;pending_source_fetched_at?:string|null;source_checked_at?:string|null;source_fetch_error?:string;has_pending_source?:boolean;submitted_by:string;submitter_reason:string;salary_info:string;language_requirements:string;work_mode:string;status:string;status_date?:string|null;interview_stage?:number|null;interview_total?:number|null;interview_at?:string|null;interview_note?:string;apply_by?:string|null;last_update_date?:string|null;feedback_due_date?:string|null;created_by_username?:string;created_by_email?:string;submitted_for_username?:string;submitted_for_email?:string;created_at:string;updated_at?:string;latest_evaluation?:Evaluation|null;has_mailbox_history?:boolean;note_preview?:string;application_requirements?:Partial<ApplicationRequirements>;posting_missing?:string[]}
// TASK-280.1. {} until the analysis has run. A quote is the posting's own words backing an explicit
// classification; owner edits (source 'owner') may carry statuses without one.
export type RequirementDocument={type:'cover_letter'|'motivation_letter'|'short_message'|'other';name?:string;status:'required'|'preferred'|'optional'|'not_accepted'|'not_mentioned'|'unclear';quote:string}
export type ApplicationRequirements={posting_language:'en'|'de'|'mixed'|'unclear';application_language:'en'|'de'|'';application_language_quote:string;documents:RequirementDocument[];source:'analysis'|'owner'}
export type FollowUp={id:number;job:number;company:string;title:string;follow_up_date:string;reason:string;completed:boolean;sent_at:string|null}
// TASK-146. GET /api/jobs/feedback-due/'s row shape - already sorted overdue-group-first then
// soonest-first by the server. The exact key the backend uses to mark a row overdue-vs-upcoming is
// deliberately not modeled here: the client recomputes that itself from feedback_due_date vs today
// (groupFeedbackDueRows in appUtils.ts), so it never has to agree on a field name with the backend.
// `[key:string]:any` absorbs whatever extra field the backend does send for that marker.
export type FeedbackDueRow={id:number;company:string;title:string;status:string;feedback_due_date:string;gmail_search_url:string;[key:string]:any}
// /api/stats/ funnel + source rows. Rates are number|null on purpose: null is "no denominator yet",
// which must never render as 0% ("you convert nothing"). `offers` here is *reached* offer over the
// application cohort - a different measure from the flat stats.offers, which is *currently* in offer.
export type FunnelCounts={applications:number;interviews:number;offers:number;waiting?:number;applied_to_interview_rate:number|null;interview_to_offer_rate:number|null}
export type Funnel={recent_window_days:number;recent_window_start:string;all_time:FunnelCounts;recent:FunnelCounts;interviews_without_application:number;fit_bands?:FitBand[]}
export type FitBand={band:string;applications:number;interviews:number;rejections:number}
export type NextUpRow={id:number;company:string;title:string;status:string;latest_fit_score:number|null}
export type SkipRecommendedRow={id:number;company:string;title:string}
export type Stats={funnel?:Funnel;[key:string]:any}
// TASK-125 AC1/AC2/AC5: mailbox_check_enabled is the explicit off switch (never a cadence of 0 --
// see the model comment on UserProfile.mailbox_check_cadence_minutes for why). The window fields are
// "HH:MM:SS" strings (DRF TimeField's default representation) interpreted in settings.TIME_ZONE,
// Europe/Vienna - see services.mailbox.is_within_check_window. Equal start/end means no restriction.
// TASK-141 AC1/AC3: mailbox_lookback_months bounds how far back fetch_new/backfill_historical_mail
// reach (default 6, the owner's own number) - same UserProfile family as the fields above, and the
// same "0 is rejected, not unlimited" idiom as mailbox_check_cadence_minutes (see that field's own
// comment) rather than the 0-means-unset idiom used elsewhere, because an unbounded lookback is the
// one outcome AC3 forbids by accident.
// TASK-145 AC4/AC5: board_sort_keys is UserProfile's saved multi-sort, wire-compatible with the board's
// own `?ordering=` string (e.g. "status,-fit_score") - the owner chose this over localStorage so the
// same sort follows the account across devices. '' means "no saved sort, use the server default".
// TASK-169 AC1/AC3/AC7: mailbox_identify_window_months is a THIRD window, distinct from
// mailbox_lookback_months (that one bounds FETCHING; this one bounds the app's ATTEMPT to identify a
// job for mail already stored). null means "the owner has not explicitly chosen a value" - read as a
// 3-month default server-side - not "unlimited" (see the backend model field's own comment). A
// non-null value is an explicit choice, which also changes whether rejection/interview-invitation
// mail can be hidden by age (see high_consequence_hidden_count, read inline off GET
// /mailbox-messages/unmatched/ in App.tsx's loadMailboxPanel - that response has no named type here).
export type CandidateProfile={candidate_profile:string;candidate_evidence:string;target_roles:string;preferred_locations:string;salary_expectations:string;language_levels:string;preferred_stack:string;red_flags:string;selling_points:string;learned_application_preferences:string;follow_up_digest_enabled:boolean;posting_refresh_cadence:'off'|'daily'|'weekly';mailbox_check_cadence_minutes:number;mailbox_check_calendar_aware:boolean;mailbox_check_enabled:boolean;mailbox_check_window_start:string;mailbox_check_window_end:string;mailbox_salary_floor_eur:number;mailbox_lookback_months:number;mailbox_identify_window_months:number|null;mailbox_do_not_disclose:string;mailbox_calendar_ids:string;board_sort_keys:string;evaluation_prompt_template:string;combined_prompt_template:string;enrichment_prompt_template:string;bulk_links_prompt_template:string;draft_provider?:string;draft_model?:string;draft_effort?:string;draft_auto_replies_with_model?:boolean;document_provider?:string;document_model?:string;document_effort?:string;analysis_provider?:string;analysis_model?:string;analysis_effort?:string;reanalyse_late_text?:boolean|null;reanalyse_late_text_default?:boolean;auto_pipeline_daily_limit?:number;daily_analyse_limit?:number|null;daily_prepare_limit?:number|null;reanalyse_after_days?:number;analysis_concurrency?:number;analysis_time_limit_minutes?:number;use_cloud_models_only?:boolean;cloud_models_available?:boolean}
export type InviteCode={id:number;code:string;label:string;active:boolean;expires_at:string|null;created_at:string}
export type PracticeSession={id:number;job:number|null;job_company:string;job_title:string;question:string;answer_text:string;language:'de'|'en';clarity_score:number;structure_score:number;confidence_score:number;overall_score:number;feedback:string[];stronger_answer:string;evaluator:string;model:string|null;fallback_used:boolean;created_at:string}
// TASK-109: mailbox check ingest + review. classification is a MailboxMessage.CLASSIFICATIONS key.
// TASK-110: draft is null unless this message's classification wanted a reply and matched a job.
// TASK-121 AC1: gmail_draft_id/gmail_message_id/gmail_thread_id are '' on every row written before
// that task, and on every row from a machine on the IMAP transport (no Gmail API ids at all).
// gmail_url uses the shared builder's exact-draft mode and the draft's gmail_message_id; message
// rows below prefer their Gmail thread_id and retain the inbound RFC822 Message-ID fallback. Old/IMAP drafts are null.
// TASK-122 AC2/AC4: chat_history is the app-owned transcript re-fed to the (stateless) model on
// every turn - server-authoritative (never trust a client-resent copy), reset to [] the moment a
// revision is accepted via /edit/ (see views.py's MailboxDraftViewSet.edit).
export type MailboxChatTurn={user_message:string;revised_text:string;mode?:'revise'|'understand'}
export type MailboxDraft={id:number;status:'written'|'blocked';block_reason:string;subject:string;body_text:string;evaluator:string;gmail_draft_id:string;gmail_message_id:string;gmail_thread_id:string;gmail_url:string|null;sent_at:string|null;stale_reason:string;chat_history:MailboxChatTurn[];created_at:string}
// TASK-117 AC1: body_text is the received email body (5000-char cap applied at the wire read),
// stored now instead of dropped - see the model docstring for why the minimal-metadata default
// was reversed 2026-08-18.
// thread_id is the inbound Gmail conversation id (different from a draft's gmail_thread_id above).
// gmail_url is null only when neither it nor the RFC822 fallback id is usable; render no link then.
// TASK-132/TASK-134 AC4: sent_by_owner is a STORED flag (MailboxMessageSerializer, never a
// From-address comparison at render time) distinguishing the owner's own sent mail from what they
// received - the one thing that makes a message list read as an exchange rather than a flat log.
// TASK-135: MailboxMessage's own docstring is the source of truth. calendar_summary/location/
// organizer/start/end are the what/where/with-whom/when of the FIRST iCalendar VEVENT found in a
// text/calendar MIME part - blank string / null on every message with no invitation. attachments is
// METADATA ONLY (filename, mime_type, size) for every OTHER MIME part carrying a filename - no file
// content is ever stored or served, "Reply in Gmail" remains the only route to the actual file.
export type MailboxAttachment={filename:string;mime_type:string;size:number}
// TASK-163: suggested_job is only ever populated by the unmatched-mail endpoint (a SUGGESTION the
// owner confirms, computed from the message's own subject/body - see services.mailbox.
// suggest_job_for_message) - optional because every other MailboxMessage-shaped response (retrieve,
// job mailbox, digest) never sets it, and null when the row names no tracked company or more than one.
// TASK-171 AC1/AC2/AC3: body_truncated/dismissed are also unmatched-list-only (MailboxMessageListSerializer)
// - optional for the same reason suggested_job is. body_truncated says whether body_text here is the
// ~300-char preview or the whole (short) body already; a truncated row's full text is one more request
// away (GET /mailbox-messages/{id}/, TASK-142's retrieve). dismissed is true only when a row was
// explicitly revealed via ?include_dismissed=1 - the default list never includes a dismissed row at all.
// TASK-166 AC1/AC2: lead_prefill is unmatched-list-only too, and null when the message may not become
// a job lead at all (already attached, the owner's own mail, or a classification that says nothing
// about an application's state). company/title are EMPTY STRINGS whenever the message does not name
// them - that is the required answer, not a missing one, so the panel renders an empty, editable
// field rather than a guess. `status` is the JobLead status the message's classification implies.
export type MailboxLeadPrefill={company:string;title:string;status:string}
export type MailboxMessage={id:number;sender:string;subject:string;body_text:string;received_at:string|null;classification:string;matched_job:number|null;matched_job_company:string;matched_job_title:string;draft:MailboxDraft|null;app_draft?:MailboxDraft|null;thread_id:string;gmail_url:string|null;sent_by_owner:boolean;created_at:string;calendar_summary:string;calendar_location:string;calendar_organizer:string;calendar_start:string|null;calendar_end:string|null;attachments:MailboxAttachment[];suggested_job?:{id:number;label:string}|null;body_truncated?:boolean;dismissed?:boolean;lead_prefill?:MailboxLeadPrefill|null;auto_attached_at?:string|null;match_reason?:MatchReason|null}
// TASK-297: services.mailbox.explain_match - why a message is (or may be) about a job.
export type MatchReason={reason:string;unsure:boolean;candidates:{id:number;label:string;why:string}[]}
// TASK-175: `postponed` is a fourth STATUS, not a fourth suggestion_type - a postpone resolves a
// proposal the classifier already made rather than being one of its own (see the backend model's
// docstring). It is also non-terminal: a postponed suggestion can still be confirmed or dismissed.
// `postponed_until` is the date the owner picked, null on every suggestion never postponed.
export type MailboxSuggestion={id:number;message:MailboxMessage;job:number;job_company:string;job_title:string;suggestion_type:'status_change'|'interview_date'|'feedback_clear';payload:Record<string,any>;status:'pending'|'confirmed'|'dismissed'|'postponed';created_at:string;decided_at:string|null;postponed_until:string|null}
// TASK-117 AC2/AC6: GET /api/jobs/{id}/mailbox/ and POST /api/mailbox-messages/{id}/attach/ both
// answer with this shape (MailboxMessageWithSuggestionsSerializer) - each suggestion nested here is
// a complete MailboxSuggestion (server re-serializes message->suggestion, not the reverse), so the
// same MailboxSuggestionCard renders one from the board panel or one from a job's own mail.
export type JobMailboxMessage=MailboxMessage&{suggestions:MailboxSuggestion[]}
// TASK-120 AC3. ApplicationNote.Meta.ordering is ['-created_at'] (newest first). note_type is kept
// as a bare string rather than a union of the backend's five choices, so a type this file does not
// know about yet still renders (falls back to the raw value) instead of failing a type check.
export type ApplicationNote={id:number;job:number;note:string;note_type:string;created_by:number|null;created_at:string}
// TASK-120 AC1/AC3/AC4: GET /api/jobs/{id}/mailbox/'s response shape as of TASK-120 - every message
// matched to the job (not only ones with a pending suggestion) plus the job's own ApplicationNotes,
// in one round trip. This is a flat per-job list, not a reconstructed thread (see that endpoint's
// docstring) - messages arrive pre-sorted by received_at (nulls last), nothing here re-sorts them.
export type JobMailboxPayload={messages:JobMailboxMessage[];notes:ApplicationNote[]}
// TASK-125 AC6: skip_reason is now one of '' | 'quiet_hours' | 'disabled' | 'outside_window'
// (MailboxRun.SKIP_REASONS) - kept as a bare string, not a union, so a server-added reason still
// renders (falls back to the raw value) instead of failing a type check.
// drafting_skipped: true on a cold-start run that deliberately suppressed reply drafting so it did
// not draft replies to the whole mailbox history - see the model docstring for why this is recorded
// per-run rather than only logged, and check_mailbox.py for the wording this UI mirrors.
export type MailboxRun={id:number;started_at:string;finished_at:string|null;skipped:boolean;skip_reason:string;fetched_count:number;job_related_count:number;uncertain_count:number;suggestion_count:number;draft_written_count:number;draft_blocked_count:number;drafting_skipped:boolean;error:string;digest_messages:MailboxMessage[]}
// TASK-220. POST /jobs/evaluate-with-model/ - the same evaluation the copy-paste prompt produces,
// run through the configured provider instead. `commit` defaults to FALSE on the server, so the
// first response is always dry_run:true and `created` is 0: preview is what the model WOULD write,
// nothing is on the board yet. action/replaces_fit_score is the part a fit score alone cannot say -
// 'replace' means an evaluation already exists and its score is about to be overwritten, and
// replaces_fit_score is number|null because a replaced evaluation whose old score is unknown must
// render as words, never as a fabricated 0 (same rule as the funnel rates above).
// The 400 body is NOT this shape - it is {ok:false, errors:string[], detail?:string}, thrown by
// api() rather than returned. `detail` carries the provider's own stderr (what the model actually
// said) and is the only thing that distinguishes "the model is not installed" from "the model
// answered with unparseable text", so it is rendered in full rather than collapsed into a generic
// failure message. It is deliberately not typed here: it reaches the UI through a catch, as `any`.
export type EvaluateWithModelPreviewRow={job_id:number;company:string;title:string;fit_score:number;priority:string;recommendation:string;action:'create'|'replace';replaces_fit_score:number|null}
export type EvaluateWithModelResult={ok:true;dry_run:boolean;created:number;errors:string[];preview:EvaluateWithModelPreviewRow[]}
// TASK-237/TASK-238. GET /api/jobs/<id>/cv-generation/ gained a `job` key: the job's identity plus
// the exact source text the generation prompt is built from, in the SAME payload the CV popups
// already fetch, so neither of them has to request /jobs/<id>/ a second time to show it.
// source_is_fallback true means what is stored is the cleaned description, NOT a collected original
// posting - labelling those two the same is precisely what TASK-237 AC3 forbids, so the flag is
// part of the wire shape rather than something the client infers. url is '' on a job entered by
// hand with no listing link, and TASK-238's external-posting control renders nothing at all then.
export type PostingJob={id:number;company:string;title:string;url:string;source_text:string;source_chars:number;source_is_fallback:boolean;pending_source_text:string;pending_source_fetched_at:string|null;source_fetch_error:string}
// GET /api/jobs/<id>/source-text/live/ reads without writing; POST stores only a review candidate.
// Adopting either edited version is a separate PATCH the owner has to ask for (TASK-237 AC4), so a
// hand-corrected accepted source is never overwritten behind their back. Both outcomes arrive as
// 200 and are discriminated by `ok`; a 400 (no URL) or 404 is thrown by api() instead, and the
// callers normalise it into this same ok:false shape so there is one failure path in the UI.
export type LiveSourceText={ok:true;url:string;final_url:string;text:string;chars:number;stored_chars:number;matches_stored:boolean;fetched_at:string;staged?:boolean;pending_source_text?:string}|{ok:false;url?:string;error:string;fetched_at?:string;pending_source_text?:string}
