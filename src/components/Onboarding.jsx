import React, { useState } from 'react';
import { ArrowLeft, UserRound } from 'lucide-react';
import { Logo } from './Brand';
import { supabase } from '../lib/supabase';

export default function Onboarding({ session, onDone }) {
  const [name, setName] = useState(
    (session?.user?.user_metadata?.full_name || session?.user?.user_metadata?.name || '').trim()
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const meta = session?.user?.user_metadata || {};

  async function save(e) {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) {
      setError('اكتب اسمك بالكامل عشان المدرّسة تعرفه');
      return;
    }
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase
      .from('cls_profiles')
      .upsert(
        {
          id: session.user.id,
          display_name: clean,
          email: session.user.email,
          avatar_url: meta.avatar_url || meta.picture || null,
        },
        { onConflict: 'id' }
      )
      .select()
      .single();
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    onDone(data);
  }

  return (
    <div className="safe-page flex min-h-full items-center justify-center paper-texture px-5 py-10">
      <div className="w-full max-w-md animate-fadeUp">
        <div className="mb-6 flex justify-center">
          <Logo size={46} />
        </div>
        <form onSubmit={save} className="card p-7">
          <h1 className="font-display text-[24px] font-semibold text-ink">أهلاً بيك 👋</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink/60">
            دخلت بحساب <span className="font-bold text-ink/80">{session?.user?.email}</span>. اكتب اسمك زي ما تحب
            يظهر للطلبة والمدرّسة.
          </p>

          <label className="mt-6 block text-[12.5px] font-extrabold text-ink/55">الاسم</label>
          <div className="relative mt-1.5">
            <input
              className="input pr-11"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: مريم النجار"
              autoFocus
              maxLength={40}
            />
            <UserRound size={17} className="absolute right-3.5 top-3.5 text-ink/30" />
          </div>

          {error && <p className="mt-3 text-[13px] font-bold text-clay-700">{error}</p>}

          <button className="btn-primary mt-6 w-full py-3.5" disabled={busy}>
            {busy ? 'بنسجّل…' : 'يلا بينا'}
            <ArrowLeft size={17} />
          </button>

          <button
            type="button"
            className="mt-3 w-full text-center text-[12.5px] font-bold text-ink/40 hover:text-ink/60"
            onClick={() => supabase.auth.signOut()}
          >
            مش حسابي؟ سجّل خروج
          </button>
        </form>
      </div>
    </div>
  );
}
