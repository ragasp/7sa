import React, { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import Landing from './components/Landing';
import Onboarding from './components/Onboarding';
import Dashboard from './components/Dashboard';
import RoomView from './components/RoomView';
import { Mark } from './components/Brand';

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (raw.startsWith('room/')) return { name: 'room', room: raw.slice(5) };
  return { name: 'home' };
}

export default function App() {
  const [session, setSession] = useState(null);
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState(null);
  const [profileReady, setProfileReady] = useState(false);
  const [route, setRoute] = useState(parseHash());
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setBooting(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  // finish the /auth/complete redirect
  useEffect(() => {
    if (session && window.location.pathname === '/auth/complete') {
      window.history.replaceState({}, '', '/#/');
      setRoute(parseHash());
    }
  }, [session]);

  // load profile
  useEffect(() => {
    if (!session?.user?.id) {
      setProfile(null);
      setProfileReady(false);
      return;
    }
    let alive = true;
    setProfileReady(false);
    supabase
      .from('cls_profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setProfile(data || null);
        setProfileReady(true);
      });
    return () => {
      alive = false;
    };
  }, [session?.user?.id]);

  async function signIn() {
    setSigningIn(true);
    setAuthError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/complete`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      setAuthError('جوجل مش راضي يفتح. جرّب تاني.');
      setSigningIn(false);
    }
  }

  function enterRoom(room) {
    window.location.hash = `#/room/${room}`;
    setRoute({ name: 'room', room });
  }

  function leaveRoom() {
    window.location.hash = '#/';
    setRoute({ name: 'home' });
  }

  if (booting) {
    return (
      <div className="flex h-full items-center justify-center bg-paper">
        <div className="flex flex-col items-center gap-3">
          <Mark size={52} />
          <span className="text-[12.5px] font-bold text-ink/40">7SA</span>
        </div>
      </div>
    );
  }

  if (!session) return <Landing onSignIn={signIn} signingIn={signingIn} error={authError} />;

  if (!profileReady) {
    return (
      <div className="flex h-full items-center justify-center bg-paper">
        <div className="flex flex-col items-center gap-3">
          <Mark size={52} />
          <span className="text-[12.5px] font-bold text-ink/40">بنجهّز حسابك…</span>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <Onboarding session={session} onDone={(p) => setProfile(p)} />;
  }

  if (route.name === 'room') {
    return <RoomView roomName={route.room} profile={profile} onLeave={leaveRoom} />;
  }

  return <Dashboard profile={profile} session={session} onProfile={setProfile} onEnterRoom={enterRoom} />;
}
