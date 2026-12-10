from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import *
from .views_invites import InviteCodeViewSet
from .views_application_prep import application_prep_active, application_prep_adjust, application_prep_export, application_prep_queue, application_prep_queue_action, application_prep_models, application_prep_retry, application_prep_review, application_prep_status, interview_prep_run, interview_prep_status
from .views_db_usage import db_usage_status
from .views_failures import failure_fix, failure_group, failure_groups, failure_run_stop

router=DefaultRouter()
router.register('jobs', JobLeadViewSet, basename='jobs')
router.register('evaluations', EvaluationViewSet, basename='evaluations')
router.register('notes', NoteViewSet, basename='notes')
router.register('followups', FollowUpViewSet, basename='followups')
router.register('mailbox-messages', MailboxMessageViewSet, basename='mailbox-messages')
router.register('mailbox-drafts', MailboxDraftViewSet, basename='mailbox-drafts')
router.register('mailbox-suggestions', MailboxSuggestionViewSet, basename='mailbox-suggestions')
router.register('mailbox-runs', MailboxRunViewSet, basename='mailbox-runs')
router.register('invites', InviteCodeViewSet, basename='invites')

urlpatterns=[
 path('health/', health),
 # TASK-160: unauthenticated on purpose (AC6) -- called by .github/workflows/uptime-monitor.yml
 # from the deployed site, which is the only place that can both read MailboxRun and send mail.
 path('mailbox-health/', mailbox_health),
 path('auth/csrf/', csrf), path('auth/login/', login_view), path('auth/register/', register_view), path('auth/verify-email/', verify_email), path('auth/verify-email/resend/', resend_verification_email), path('auth/email-diagnostics/', email_diagnostics), path('auth/password-reset/', password_reset_request), path('auth/password-reset/confirm/', password_reset_confirm), path('auth/change-password/', change_password), path('auth/logout/', logout_view), path('auth/account/', delete_account), path('auth/me/', me), path('auth/friend-requests/', friend_requests), path('profile/', profile_settings),
 path('jobs/bulk-create/', bulk_create_jobs), path('public/submit/', public_submit), path('prompts/generate/', generate_prompt), path('prompts/enrich/', generate_enrichment_prompt), path('prompts/combined/', generate_combined_prompt), path('prompts/bulk-links/', generate_bulk_links_prompt), path('jobs/<int:job_id>/cv-generation/', cv_generation_preview), path('jobs/<int:job_id>/source-text/live/', job_source_text_live), path('jobs/source-text/refresh-due/', refresh_due_job_sources), path('jobs/<int:job_id>/cv-generation/run/', generate_cv_documents), path('jobs/<int:job_id>/cv-generation/recompile-latest/', recompile_latest_cv_documents), path('jobs/<int:job_id>/cv-generation/revise-latest/', revise_latest_cv_documents), path('jobs/<int:job_id>/cv-generation/rename/', rename_cv_artifact), path('jobs/<int:job_id>/cv-generation/tex/', cv_documents_tex), path('cv-generation/clipboard/', copy_cv_clipboard), path('cv-generation/tasks/<str:task_id>/', cv_generation_status), path('cv-generation/tasks/<str:task_id>/cancel/', cancel_cv_generation), path('cv-generation/tasks/<str:task_id>/reveal/', reveal_cv_artifact), path('cv-generation/tasks/<str:task_id>/revise/', revise_cv_documents), path('cv-generation/tasks/<str:task_id>/download/', cv_generation_download), path('mailbox-runs/tasks/<str:task_id>/', mailbox_check_task_status), path('jobs/evaluate-with-model/', evaluate_with_model), path('evaluations/import/', import_eval), path('stats/', stats),
 # TASK-280.2: automatic To-apply document preparation.
 path('jobs/<int:job_id>/application-prep/', application_prep_status), path('jobs/<int:job_id>/application-prep/retry/', application_prep_retry),
 # TASK-280.3: review, adjust and export the prepared variants; TASK-299: the board's progress overlay.
 path('jobs/<int:job_id>/application-prep/review/', application_prep_review), path('jobs/<int:job_id>/application-prep/adjust/', application_prep_adjust), path('jobs/<int:job_id>/application-prep/export/', application_prep_export), path('jobs/application-prep/active/', application_prep_active),
 # TASK-312: the cross-job preparation queue and its actions.
 path('jobs/application-prep/queue/', application_prep_queue), path('jobs/application-prep/queue/action/', application_prep_queue_action), path('jobs/application-prep/models/', application_prep_models),
 # TASK-355: a job's interview prep notes; TASK-356: database usage.
 path('jobs/<int:job_id>/interview-prep/', interview_prep_status), path('jobs/<int:job_id>/interview-prep/run/', interview_prep_run), path('db-usage/', db_usage_status),
 # TASK-406.3: the owner's failure groups and fix runs.
 path('failures/', failure_groups), path('failures/runs/<str:run_id>/stop/', failure_run_stop), path('failures/<str:signature>/', failure_group), path('failures/<str:signature>/fix/', failure_fix),
 path('debug/raise-test-error/', raise_test_error),
 path('practice/evaluate/', practice_evaluate), path('practice/history/', practice_history), path('practice/questions/', practice_questions),
 path('export/', export_user_data), path('import/', import_user_data),
 path('export/jobs.json', export_jobs_json), path('export/jobs.csv', export_jobs_csv), path('export/chatgpt-brief.md', export_chatgpt_brief),
 path('', include(router.urls)),
]
