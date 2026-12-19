import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  KeyRound,
  LogOut,
  Play,
  Users,
  CalendarDays,
  Clock,
  ChevronLeft,
  Settings2,
  Download,
  ShieldCheck,
  Loader2,
  Check,
  X,
  ArrowLeft,
  Video,
  Lock,
  Home,
  UserRound,
  Mail,
  Mic,
  Trash2,
} from 'lucide-react';
import { Logo } from './Brand';
import { supabase } from '../lib/supabase';
import { requestMic, requestCam, deviceMessage } from '../lib/media';
import { randomCode, randomId, fmtDateShort, fmtTime, fmtDuration, initials, avatarColor } from '../lib/format';

const TABS = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'sessions', label: 'الحصص', icon: Video },
  { id: 'people', label: 'الموجودين', icon: Users },
  { id: 'settings', label: 'الإعدادات', icon: Settings2 },
];

export default function Dashboard({ profile, onProfile, onEnterRoom }) {
  const isHost = profile.role === 'host';
  const [tab, setTab] = useState('home');
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [msg, setMsg] = useState('');
  const [sessions, setSessions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [title, setTitle] = useState('');
  const [hostCode, setHostCode] = useState('');
  const [claimErr, setClaimErr] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [codeMsg, setCodeMsg] = useState('');
  const [openSession, setOpenSession] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [installEvt, setInstallEvt] = useState(null);
  const [standalone, setStandalone] = useState(false);
  const [micState, setMicState] = useState('');
  const [camState, setCamState] = useState('');
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const h = (e) => {
      e.preventDefault();
      setInstallEvt(e);
    };
    window.addEventListener('beforeinstallprompt', h);
    const mq = window.matchMedia('(display-mode: standalone)');
    setStandalone(mq.matches || window.navigator.standalone === true);
    const onChange = (e) => setStandalone(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', h);
      mq.removeEventListener?.('change', onChange);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      if (isHost) {
        const { data: rows } = await supabase
          .from('cls_sessions')
          .select('*')
          .eq('host_id', profile.id)
          .order('started_at', { ascending: false })
          .limit(40);
        if (!alive) return;
        setSessions(rows || []);
        if (rows?.length) {
          const { data: att } = await supabase
            .from('cls_attendance')
            .select('*')
            .in('session_id', rows.map((r) => r.id))
            .order('joined_at', { ascending: true });
          if (alive) setAttendance(att || []);
        }
      } else {
        const { data: rows } = await supabase
          .from('cls_attendance')
          .select('*')
          .eq('user_id', profile.id)
          .order('joined_at', { ascending: false })
          .limit(20);
        if (alive) setHistory(rows || []);
      }
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [profile.id, isHost]);

  const byId = useMemo(() => {
    const map = {};
    attendance.forEach((a) => {
      (map[a.session_id] = map[a.session_id] || []).push(a);
    });
    return map;
  }, [attendance]);

  const people = useMemo(() => {
    const map = new Map();
    attendance.forEach((a) => {
      if (!a.user_id || a.user_id === profile.id) return;
      const prev = map.get(a.user_id) || { id: a.user_id, name: a.display_name, count: 0, last: a.joined_at };
      prev.count += 1;
      if (new Date(a.joined_at) > new Date(prev.last)) prev.last = a.joined_at;
      map.set(a.user_id, prev);
    });
    return [...map.values()].sort((a, b) => new Date(b.last) - new Date(a.last));
  }, [attendance, profile.id]);

  async function deleteSession(session) {
    setDeleting(true);
    const { error } = await supabase.from('cls_sessions').delete().eq('id', session.id).eq('host_id', profile.id);
    setDeleting(false);
    if (error) {
      setMsg('مش قادرين نحذف الحصة دي. جرّب تاني.');
      setConfirmDelete(null);
      return;
    }
    setSessions((list) => list.filter((x) => x.id !== session.id));
    setAttendance((list) => list.filter((x) => x.session_id !== session.id));
    setConfirmDelete(null);
    setOpenSession(null);
  }

  async function startClass(e) {
    e.preventDefault();
    if (!isHost) {
      setTab('settings');
      setClaimErr('اكتب كود المدرّسة الأول عشان تقدر تبدأ حصة.');
      return;
    }
    const clean = title.trim() || 'حصة بدون عنوان';
    setStarting(true);
    for (let attempt = 0; attempt < 3; attempt++) {
      const room = `cls-${randomId(10)}`;
      const joinCode = randomCode(6);
      const { error } = await supabase.from('cls_sessions').insert({
        room,
        join_code: joinCode,
        title: clean,
        host_id: profile.id,
        host_name: profile.display_name,
      });
      if (!error) {
        setStarting(false);
        onEnterRoom(room);
        return;
      }
      if (!String(error.message || '').includes('duplicate')) break;
    }
    setStarting(false);
    setMsg('مش قادرين نبدأ الحصة دلوقتي. جرّب تاني.');
  }

  async function joinByCode(e) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c.length < 4) {
      setMsg('اكتب كود الحصة كامل');
      return;
    }
    setJoining(true);
    setMsg('');
    const { data, error } = await supabase.rpc('cls_join_by_code', { p_code: c });
    setJoining(false);
    if (error || !data?.ok) {
      setMsg(data?.error === 'not_found' ? 'مفيش حصة شغالة بالكود ده' : 'الكود غلط أو الحصة قفلت');
      return;
    }
    onEnterRoom(data.room);
  }

  async function claimHost(e) {
    e.preventDefault();
    setClaiming(true);
    setClaimErr('');
    const { data, error } = await supabase.rpc('cls_claim_host', { p_code: hostCode.trim() });
    setClaiming(false);
    if (error || !data?.ok) {
      setClaimErr('الكود غلط. راجعه تاني.');
      return;
    }
    setHostCode('');
    const { data: p } = await supabase.from('cls_profiles').select('*').eq('id', profile.id).single();
    onProfile(p);
    setTab('home');
  }

  async function updateHostCode(e) {
    e.preventDefault();
    setCodeMsg('');
    const { data, error } = await supabase.rpc('cls_update_host_code', { p_new: newCode.trim() });
    if (error || !data?.ok) {
      setCodeMsg(data?.error === 'too_short' ? 'الكود لازم ٦ حروف/أرقام على الأقل' : 'مش عارفين نغيّر الكود');
      return;
    }
    setNewCode('');
    setCodeMsg('اتغيّر ✓');
  }

  return (
    <div className="safe-page min-h-full paper-texture">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <Logo size={38} />
        <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-paper-300 bg-paper-50 p-1 md:order-2 md:w-auto">
          {TABS.filter((t) => t.id !== 'people' || isHost).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[12.5px] font-extrabold transition ${
                tab === t.id ? 'bg-ink text-paper-100' : 'text-ink/55 hover:bg-paper-200'
              }`}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </nav>
        <div className="order-2 flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-paper-300 bg-paper-50 px-2.5 py-1.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white"
              style={{ background: avatarColor(profile.display_name) }}
            >
              {initials(profile.display_name)}
            </span>
            <span className="max-w-[120px] truncate text-[12.5px] font-bold text-ink/75">{profile.display_name}</span>
            {isHost && <span className="rounded-md bg-clay/15 px-1.5 py-0.5 text-[10px] font-extrabold text-clay-700">مدرّسة</span>}
          </div>
          <button className="btn-ghost !px-3 !py-2" onClick={() => supabase.auth.signOut()} title="خروج">
            <LogOut size={15} />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-16">
        {tab === 'home' && (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <form onSubmit={startClass} className="card p-6">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-clay text-white">
                    <Plus size={17} />
                  </span>
                  <h1 className="font-display text-[20px] font-semibold text-ink">حصص جديدة</h1>
                </div>
                {isHost ? (
                  <>
                    <p className="mt-2 text-[13px] text-ink/55">اكتب عنوان الحصة وهنطلعلك كود للطلبة.</p>
                    <input
                      className="input mt-4"
                      placeholder="مثال: كيمياء — الأكسدة والاختزال"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={70}
                    />
                    <button className="btn-primary mt-3 w-full py-3.5" disabled={starting}>
                      {starting ? <Loader2 size={17} className="animate-spin" /> : <Play size={17} />}
                      {starting ? 'بنفتح…' : 'افتح الحصة'}
                    </button>
                  </>
                ) : (
                  <div className="mt-3 rounded-xl border border-dashed border-paper-300 bg-paper-200/40 p-4">
                    <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink/70">
                      <Lock size={14} /> بدء الحصص مقفول
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/55">
                      تقدر تدخل أي حصة بكودها، لكن بدء حصة جديدة محتاج كود المدرّسة من صفحة الإعدادات.
                    </p>
                    <button type="button" className="btn-ink mt-3 w-full" onClick={() => setTab('settings')}>
                      <KeyRound size={14} /> افتح الإعدادات
                    </button>
                  </div>
                )}
              </form>

              <form onSubmit={joinByCode} className="card p-6">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-chalk">
                    <KeyRound size={17} />
                  </span>
                  <h1 className="font-display text-[20px] font-semibold text-ink">انضم لحصة</h1>
                </div>
                <p className="mt-2 text-[13px] text-ink/55">اكتب كود الحصة اللي المدرّسة بعتته.</p>
                <input
                  className="input mt-4 text-center text-[20px] font-extrabold tracking-[0.3em]"
                  placeholder="ABC123"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                  dir="ltr"
                />
                <button className="btn-primary mt-3 w-full py-3.5" disabled={joining}>
                  {joining ? <Loader2 size={17} className="animate-spin" /> : <ArrowLeft size={17} />}
                  {joining ? 'بندخّلك…' : 'دخول الحصة'}
                </button>
                {msg && <p className="mt-2 text-[12.5px] font-bold text-clay-700">{msg}</p>}
              </form>
            </div>

            <section className="mt-8">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-[19px] font-semibold text-ink">
                  {isHost ? 'آخر حصصك' : 'آخر حصص حضرتها'}
                </h2>
                {isHost && sessions.length > 3 && (
                  <button className="text-[12px] font-extrabold text-ink/45 hover:text-ink" onClick={() => setTab('sessions')}>
                    كل الحصص
                  </button>
                )}
              </div>
              {loading ? (
                <div className="card flex items-center justify-center gap-2 p-8 text-[13px] text-ink/50">
                  <Loader2 size={15} className="animate-spin" /> بنحمّل…
                </div>
              ) : isHost ? (
                sessions.length === 0 ? (
                  <div className="card p-8 text-center text-[13.5px] text-ink/50">لسه مفيش حصص. ابدأ أول واحدة فوق.</div>
                ) : (
                  <SessionList sessions={sessions.slice(0, 3)} byId={byId} onOpen={setOpenSession} onDelete={setConfirmDelete} />
                )
              ) : history.length === 0 ? (
                <div className="card p-8 text-center text-[13.5px] text-ink/50">لسه محضرتش حصة.</div>
              ) : (
                <div className="space-y-1.5">
                  {history.slice(0, 4).map((h) => (
                    <div key={h.id} className="card-quiet flex items-center justify-between px-4 py-2.5 text-[12.5px]">
                      <span className="font-bold text-ink/70">{fmtDateShort(h.joined_at)}</span>
                      <span className="text-ink/40">{fmtTime(h.joined_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'sessions' && (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[20px] font-semibold text-ink">الحصص</h2>
              <span className="text-[12px] font-bold text-ink/40">{sessions.length} حصة</span>
            </div>
            {sessions.length === 0 ? (
              <div className="card p-8 text-center text-[13.5px] text-ink/50">مفيش حصص لسه.</div>
            ) : (
              <SessionList sessions={sessions} byId={byId} onOpen={setOpenSession} onDelete={setConfirmDelete} />
            )}
          </section>
        )}

        {tab === 'people' && isHost && (
          <section>
            <h2 className="font-display text-[20px] font-semibold text-ink">الموجودين</h2>
            <p className="mt-1 text-[12.5px] text-ink/50">
              الناس اللي حضروا حصصك — بتظهرلك انت بس، ومفيش قائمة عامة للمسجّلين.
            </p>
            {people.length === 0 ? (
              <div className="card mt-4 p-8 text-center text-[13.5px] text-ink/50">لسه محدش حضر.</div>
            ) : (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {people.map((p) => (
                  <div key={p.id} className="card flex items-center gap-3 p-4">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold text-white"
                      style={{ background: avatarColor(p.name) }}
                    >
                      {initials(p.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-extrabold text-ink">{p.name}</div>
                      <div className="text-[11.5px] font-bold text-ink/45">
                        {p.count} حصة · آخر مرة {fmtDateShort(p.last)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'settings' && (
          <section className="mx-auto max-w-xl space-y-4">
            <h2 className="font-display text-[20px] font-semibold text-ink">الإعدادات</h2>

            <div className="card p-6">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
                <UserRound size={15} /> حسابك
              </div>
              <div className="mt-3 space-y-2 text-[13px] text-ink/70">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ink/45">الاسم:</span> {profile.display_name}
                </div>
                <div className="flex items-center gap-2">
                  <Mail size={13} className="text-ink/35" /> {profile.email}
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck size={13} className={isHost ? 'text-sage-600' : 'text-ink/35'} />
                  {isHost ? 'حساب مدرّسة — كل أدوات التحكم مفتوحة' : 'حساب طالب — تقدر تدخل الحصص بكودها'}
                </div>
              </div>
            </div>

            <div className="card p-6">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
                <KeyRound size={15} /> كود المدرّسة
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/55">
                كود بيفتح بدء الحصص وكل أدوات التحكم. بيتحقق منه على السيرفر — مفيش نسخة منه في كود الموقع.
              </p>
              {!isHost ? (
                <form onSubmit={claimHost} className="mt-3 flex gap-2">
                  <input
                    className="input"
                    placeholder="كود المدرّسة"
                    value={hostCode}
                    onChange={(e) => setHostCode(e.target.value)}
                    dir="ltr"
                    inputMode="numeric"
                  />
                  <button className="btn-ink shrink-0 px-4" disabled={claiming || hostCode.trim().length < 4}>
                    {claiming ? '…' : 'تأكيد'}
                  </button>
                </form>
              ) : (
                <form onSubmit={updateHostCode} className="mt-3">
                  <div className="flex gap-2">
                    <input
                      className="input"
                      placeholder="كود جديد (٦ حروف/أرقام على الأقل)"
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value)}
                      dir="ltr"
                    />
                    <button className="btn-ghost shrink-0 px-4" disabled={newCode.trim().length < 6}>
                      غيّر
                    </button>
                  </div>
                  {codeMsg && <p className="mt-2 text-[12.5px] font-bold text-sage-700">{codeMsg}</p>}
                </form>
              )}
              {claimErr && <p className="mt-2 text-[12.5px] font-bold text-clay-700">{claimErr}</p>}
            </div>

            <div className="card p-6">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
                <Mic size={15} /> اختبار الكاميرا والمايك
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/55">
                لو الحصة مش بتفتح المايك، جرّب من هنا الأول — المتصفح بيطلب الإذن مرة واحدة لكل جهاز.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  className="btn-soft flex-1 !py-2.5 text-[12.5px]"
                  disabled={testing}
                  onClick={async () => {
                    setTesting(true);
                    setMicState('بنطلب الإذن…');
                    const r = await requestMic();
                    setMicState(r.ok ? 'المايك شغال ✓' : deviceMessage(r.reason));
                    setTesting(false);
                  }}
                >
                  <Mic size={14} /> اختبار المايك
                </button>
                <button
                  className="btn-soft flex-1 !py-2.5 text-[12.5px]"
                  disabled={testing}
                  onClick={async () => {
                    setTesting(true);
                    setCamState('بنطلب الإذن…');
                    const r = await requestCam();
                    setCamState(r.ok ? 'الكاميرا شغالة ✓' : deviceMessage(r.reason));
                    setTesting(false);
                  }}
                >
                  <Video size={14} /> اختبار الكاميرا
                </button>
              </div>
              {micState && (
                <p className={`mt-2 text-[12px] font-bold ${micState.includes('✓') ? 'text-sage-700' : 'text-clay-700'}`}>{micState}</p>
              )}
              {camState && (
                <p className={`mt-1 text-[12px] font-bold ${camState.includes('✓') ? 'text-sage-700' : 'text-clay-700'}`}>{camState}</p>
              )}
            </div>

            <div className="card p-6">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
                <Download size={15} /> تطبيق 7SA
              </div>
              {standalone ? (
                <p className="mt-2 flex items-center gap-2 text-[13px] font-bold text-sage-700">
                  <Check size={14} /> التطبيق مثبّت على جهازك — افتحه من الشاشة الرئيسية.
                </p>
              ) : installEvt ? (
                <>
                  <p className="mt-1.5 text-[12.5px] text-ink/55">
                    ثبّت 7SA على شاشتك الرئيسية: يفتح ملء الشاشة زي أي تطبيق، وبيشتغل أسرع.
                  </p>
                  <button
                    className="btn-primary mt-3 w-full py-3"
                    onClick={async () => {
                      installEvt.prompt();
                      setInstallEvt(null);
                    }}
                  >
                    <Download size={15} /> ثبّت التطبيق
                  </button>
                </>
              ) : (
                <>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/55">
                    7SA بيشتغل كتطبيق من المتصفح، من غير تحميل من أي متجر:
                  </p>
                  <ul className="mt-2 space-y-1.5 text-[12.5px] text-ink/60">
                    <li className="flex gap-2">
                      <span className="font-extrabold text-ink/40">أندرويد:</span> من Chrome ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».
                    </li>
                    <li className="flex gap-2">
                      <span className="font-extrabold text-ink/40">آيفون:</span> من Safari ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية».
                    </li>
                    <li className="flex gap-2">
                      <span className="font-extrabold text-ink/40">كمبيوتر:</span> من Chrome فيه أيقونة التثبيت في شريط العنوان.
                    </li>
                  </ul>
                </>
              )}
            </div>

            <button className="btn-ghost w-full py-3" onClick={() => supabase.auth.signOut()}>
              <LogOut size={15} /> تسجيل الخروج
            </button>
          </section>
        )}
      </main>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-5" onClick={() => setConfirmDelete(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-paper-50 p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-clay/15 text-clay-700">
              <Trash2 size={18} />
            </span>
            <h3 className="text-[15px] font-extrabold text-ink">تحذف الحصة دي؟</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/55">
              «{confirmDelete.title}» هتتشال من سجلك ومعاها سجل الحضور. مش هينفع نرجّعها.
            </p>
            <div className="mt-4 flex gap-2">
              <button className="btn-ghost flex-1" onClick={() => setConfirmDelete(null)} disabled={deleting}>
                رجوع
              </button>
              <button className="btn-primary flex-1" onClick={() => deleteSession(confirmDelete)} disabled={deleting}>
                {deleting ? 'بنحذف…' : 'احذف'}
              </button>
            </div>
          </div>
        </div>
      )}

      {openSession && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6" onClick={() => setOpenSession(null)}>
          <div className="max-h-[85vh] w-full max-w-lg overflow-hidden rounded-t-2xl bg-paper-50 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-paper-300 px-5 py-4">
              <div>
                <h3 className="text-[15px] font-extrabold text-ink">{openSession.title}</h3>
                <p className="mt-0.5 text-[11.5px] font-bold text-ink/45">
                  {fmtDateShort(openSession.started_at)} · {fmtTime(openSession.started_at)} · كود {openSession.join_code}
                </p>
              </div>
              <button className="btn-ghost !p-2" onClick={() => setOpenSession(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="scroll-thin max-h-[55vh] overflow-y-auto p-4">
              <div className="mb-2 flex items-center justify-between text-[12px] font-extrabold text-ink/50">
                <span>الحضور</span>
                <span>{(byId[openSession.id] || []).length} طالب</span>
              </div>
              <div className="space-y-1">
                {(byId[openSession.id] || []).map((a) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg bg-white/70 px-3 py-2 text-[12.5px]">
                    <span className="flex items-center gap-2 font-bold text-ink/75">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold text-white"
                        style={{ background: avatarColor(a.display_name) }}
                      >
                        {initials(a.display_name)}
                      </span>
                      {a.display_name}
                    </span>
                    <span className="tnum text-ink/40">{fmtTime(a.joined_at)}</span>
                  </div>
                ))}
                {(byId[openSession.id] || []).length === 0 && (
                  <p className="py-6 text-center text-[12.5px] text-ink/40">محدش حضر الحصة دي</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SessionList({ sessions, byId, onOpen, onDelete }) {
  return (
    <div className="space-y-2">
      {sessions.map((s) => {
        const att = byId[s.id] || [];
        const dur = s.ended_at ? new Date(s.ended_at) - new Date(s.started_at) : null;
        return (
          <button
            key={s.id}
            onClick={() => onOpen(s)}
            className="card flex w-full items-center gap-3 p-4 text-right transition hover:shadow-card"
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                s.status === 'live' ? 'bg-clay/15 text-clay-700' : 'bg-ink/5 text-ink/40'
              }`}
            >
              {s.status === 'live' ? <Play size={16} /> : <CalendarDays size={16} />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-[14px] font-extrabold text-ink">{s.title}</span>
                {s.status === 'live' && (
                  <span className="rounded-md bg-clay px-1.5 py-0.5 text-[10px] font-extrabold text-white">مباشر</span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-bold text-ink/45">
                <span>{fmtDateShort(s.started_at)} · {fmtTime(s.started_at)}</span>
                <span className="inline-flex items-center gap-1"><Users size={11} /> {att.length} حاضر</span>
                {dur && <span className="inline-flex items-center gap-1"><Clock size={11} /> {fmtDuration(dur)}</span>}
              </div>
            </div>
            <span className="flex items-center gap-1">
              {onDelete && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(s);
                  }}
                  className="rounded-lg p-2 text-ink/25 transition hover:bg-clay/10 hover:text-clay-700"
                  title="احذف الحصة"
                >
                  <Trash2 size={15} />
                </span>
              )}
              <ChevronLeft size={16} className="text-ink/25" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
