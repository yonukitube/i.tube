import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/legal")({
  component: LegalPage,
});

function LegalPage() {
  const { lang, t } = useI18n();
  const ar = lang === "ar";
  return (
    <Shell>
      <article className="mx-auto max-w-2xl py-4">
        <h1 className="text-2xl font-medium">{t.legal}</h1>
        {ar ? (
          <div className="mt-4 space-y-4 text-sm leading-relaxed text-pretty text-muted">
            <p>
              ارفع فقط ما صورته أنت أو ما تسمح لك رخصته بنشره. أنت مسؤول عما ترفعه.
            </p>
            <p>
              لا نطلب بريداً إلكترونياً. الحساب محمي بكلمة مرور وتحقق بخطوتين، ورموز الاسترداد هي طريقتك الوحيدة إن فقدت هاتفك.
            </p>
            <p>
              الفيديو الخاص لا يشاهده غير صاحبه. الإعجاب والاشتراك والتعليقات والبلاغات تُحفظ حالياً على جهازك فقط.
            </p>
            <p>
              iTube ليست يوتيوب ولا ترتبط بغوغل.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4 text-sm leading-relaxed text-pretty text-muted">
            <p>
              Upload only what you filmed or what its license lets you publish. You are responsible for your uploads.
            </p>
            <p>
              No email is collected. Accounts are protected by a password and two-step verification; recovery codes are your only way back if you lose your phone.
            </p>
            <p>
              Private videos are visible to their owner only. Likes, subscriptions, comments, and reports are currently stored on your device.
            </p>
            <p>
              iTube is not YouTube and is not affiliated with Google.
            </p>
          </div>
        )}
      </article>
    </Shell>
  );
}
