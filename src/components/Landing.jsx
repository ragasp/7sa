import React from 'react';
import {
  MonitorUp,
  Mic,
  PencilLine,
  Hand,
  Sparkles,
  BarChart3,
  ShieldCheck,
  Users,
  ArrowLeft,
  CircleDot,
} from 'lucide-react';
import { Logo } from './Brand';

const features = [
  {
    icon: MonitorUp,
    title: 'مشاركة الشاشة بصوتها',
    body: 'المدرّسة تشارك شاشة الكمبيوتر مع صوت الفيديو، والطلبة يشوفوا ويسمعوا من غير أي برنامج يتثبّت.',
  },
  {
    icon: PencilLine,
    title: 'سبورة وقلم على PDF',
    body: 'اكتب وارسم فوق أي ملف PDF أو فوق الشاشة المشتركة، والرسم بيظهر للكل في نفس اللحظة.',
  },
  {
    icon: Mic,
    title: 'تحكم كامل في الصوت',
    body: 'المايك بيظهر جنب اللي بيتكلم، والمدرّسة تكتم أي حد أو الكل، وتظبط صوت كل طالب لوحده.',
  },
  {
    icon: Hand,
    title: 'رفع اليد وترتيب الأسئلة',
    body: 'الطالب يرفع يده بدل ما يقاطع، والمدرّسة تشوف الطابور بالترتيب وتدّي الكلام لواحد واحد.',
  },
  {
    icon: Sparkles,
    title: 'مساعد ذكي للمدرّسة',
    body: 'مساعد جوه الحصة يجاوب على أسئلة الطلبة، يجهّز أمثلة، ويكتب ملخص الحصة وأسئلة مراجعة بعدها.',
  },
  {
    icon: BarChart3,
    title: 'حضور واستفتاءات',
    body: 'الحضور بيتسجل لوحده، والاستفتاء السريع بيوريكوا فهموا ولا لأ في ثانية.',
  },
];

const steps = [
  { t: 'دخول بجوجل', d: 'الطالب والمدرّسة يدخلوا بحساب جوجل ويكتبوا اسمهم. خلاص.' },
  { t: 'كود المدرّسة', d: 'كود واحد سرّي بيفتح للمدرّسة "ابدأ حصة" وكل أدوات التحكم.' },
  { t: 'كود الحصة', d: 'المدرّسة تبدأ الحصة، يطلع كود، تبعته للطلبة، ويدخلوا بيه في ثانية.' },
];

export default function Landing({ onSignIn, signingIn, error }) {
  return (
    <div className="safe-page min-h-full paper-texture">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo size={42} />
        <nav className="hidden items-center gap-7 text-sm font-bold text-ink/60 md:flex">
          <a href="#features" className="hover:text-ink">
            المزايا
          </a>
          <a href="#how" className="hover:text-ink">
            كيف تشتغل
          </a>
          <a href="#privacy" className="hover:text-ink">
            الخصوصية
          </a>
        </nav>
        <button className="btn-ink" onClick={onSignIn} disabled={signingIn}>
          {signingIn ? 'بنفتح جوجل…' : 'تسجيل الدخول'}
        </button>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        {/* hero */}
        <section className="grid items-center gap-12 py-10 md:grid-cols-2 md:py-16">
          <div className="animate-fadeUp">
            <div className="chip mb-5">
              <CircleDot size={12} className="text-clay" />
              فصول أونلاين — من غير أي برنامج يتثبّت
            </div>
            <h1 className="font-display text-[38px] font-semibold leading-[1.15] tracking-tight text-ink md:text-[52px]">
              حصتك الأونلاين،
              <br />
              بسبورة <span className="underline-chalk">ومساعد ذكي</span>
            </h1>
            <p className="mt-5 max-w-xl text-[16.5px] leading-relaxed text-ink/65">
              بث مباشر مظبوط للشرح العربي: مشاركة شاشة بصوتها، قلم على PDF، مايك بيظهر جنب اللي بيتكلم،
              رفع يد، استفتاءات، وحضور بيتسجل لوحده. الطلبة يدخلوا بكود من المتصفح.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button className="btn-primary px-6 py-3.5 text-[15px]" onClick={onSignIn} disabled={signingIn}>
                {signingIn ? 'لحظة…' : 'ابدأ بحساب جوجل'}
                <ArrowLeft size={18} />
              </button>
              <a className="btn-ghost px-5 py-3.5 text-[15px]" href="#how">
                إزاي بتشتغل؟
              </a>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] font-bold text-ink/45">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} /> من غير تحميل
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users size={14} /> يفتح من المتصفح
              </span>
              <span>شغّال على الموبايل والكمبيوتر</span>
            </div>
            {error && <p className="mt-4 text-sm font-bold text-clay-700">{error}</p>}
          </div>

          {/* mock */}
          <div className="relative animate-fadeUp">
            <div className="room-shell rounded-[26px] p-3 shadow-lift">
              <div className="flex items-center justify-between px-2 pb-2.5 pt-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 rounded-full bg-clay" />
                  <span className="text-[11px] font-bold text-chalk/70">حصة مباشرة · كيمياء</span>
                </div>
                <span className="tnum text-[11px] font-bold text-chalk/45">00:42:15</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2 row-span-2 overflow-hidden rounded-xl border border-white/10 bg-ink-800 p-3">
                  <div className="mb-3 h-1.5 w-24 rounded-full bg-chalk/25" />
                  <div className="mb-2 h-1.5 w-40 rounded-full bg-chalk/15" />
                  <div className="mb-2 h-1.5 w-32 rounded-full bg-chalk/10" />
                  <div className="mt-4 flex items-end gap-1.5">
                    <div className="h-8 w-6 rounded bg-clay/70" />
                    <div className="h-12 w-6 rounded bg-clay/45" />
                    <div className="h-6 w-6 rounded bg-clay/30" />
                  </div>
                </div>
                <div className="tile flex items-center justify-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sage/25 text-sm font-bold text-sage-200">
                    م.ن
                  </div>
                  <span className="tile-badge absolute bottom-1.5 right-1.5">
                    <Mic size={10} /> بتتكلم
                  </span>
                </div>
                <div className="tile flex items-center justify-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-white/70">
                    ع.م
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-center gap-1.5 pb-1">
                {[Mic, MonitorUp, PencilLine, Hand, Sparkles].map((I, i) => (
                  <span
                    key={i}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 ${
                      i === 1 ? 'bg-clay/25 text-white' : 'bg-white/5 text-chalk/60'
                    }`}
                  >
                    <I size={14} />
                  </span>
                ))}
              </div>
            </div>

            <div className="absolute -bottom-6 -left-4 w-[228px] rotate-[-2deg] rounded-2xl border border-paper-300 bg-paper-50 p-3.5 shadow-card md:-left-8">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-ink text-chalk">
                  <Sparkles size={13} />
                </span>
                <span className="text-[11.5px] font-extrabold text-ink/70">المساعد الذكي</span>
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink/60">
                «الطلبة سألوا عن الفرق بين الأكسدة والاختزال — أجهّزلك مثال بسيط؟»
              </p>
            </div>
          </div>
        </section>

        {/* features */}
        <section id="features" className="border-t border-paper-300 py-14">
          <h2 className="font-display text-[26px] font-semibold text-ink md:text-[30px]">اللي محتاجاه أي حصة جد</h2>
          <p className="mt-2 max-w-2xl text-[15px] text-ink/55">
            كل حاجة هنا اتعملت مخصوص للحصص العربية — مش قالب اجتماعات مترجم.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="card p-5 transition hover:-translate-y-0.5 hover:shadow-card">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-chalk">
                  <f.icon size={18} />
                </span>
                <h3 className="mt-4 text-[16px] font-extrabold text-ink">{f.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink/60">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* how */}
        <section id="how" className="border-t border-paper-300 py-14">
          <h2 className="font-display text-[26px] font-semibold text-ink md:text-[30px]">تلات خطوات وخلاص</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.t} className="relative rounded-2xl border border-paper-300 bg-paper-50 p-6">
                <span className="font-display absolute left-5 top-4 text-[40px] font-semibold leading-none text-paper-300">
                  {i + 1}
                </span>
                <h3 className="text-[17px] font-extrabold text-ink">{s.t}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-ink/60">{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* privacy */}
        <section id="privacy" className="my-6 rounded-[24px] border border-paper-300 bg-ink px-7 py-9 text-chalk">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="font-display text-[24px] font-semibold">خصوصية الطلبة مش رفاهية</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-chalk/60">
                مفيش قائمة عامة بأسماء الطلبة. كود الحصة هو اللي بيفتح الباب، وقائمة الحضور بتظهر للمدرّسة بس.
                والكلام والفيديو مش بيتسجلوا على السيرفر.
              </p>
            </div>
            <button className="btn-primary px-6 py-3.5" onClick={onSignIn} disabled={signingIn}>
              ابدأ دلوقتي
              <ArrowLeft size={17} />
            </button>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-10 text-[12.5px] text-ink/45">
        <div className="flex items-center gap-2">
          <Logo size={30} compact />
          <span className="font-bold">7SA</span>
          <span>— فصول أونلاين بالعربي</span>
        </div>
        <span>© 2026 7SA</span>
      </footer>
    </div>
  );
}
