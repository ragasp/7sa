import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  ConnectionState,
  VideoPresets,
  AudioPresets,
} from 'livekit-client';
import {
  Mic,
  MicOff,
  MonitorUp,
  MonitorOff,
  PencilLine,
  Hand,
  MessageSquare,
  Users,
  Sparkles,
  BarChart3,
  PhoneOff,
  Crown,
  Copy,
  Check,
  X,
  FileUp,
  Eraser,
  Trash2,
  Circle,
  Loader2,
  Radio,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Disc,
  Square,
  Maximize2,
  LayoutGrid,
  Smile,
  Settings2,
  Volume2,
} from 'lucide-react';
import Whiteboard from './Whiteboard';
import { ChatPanel, PeoplePanel, PollsPanel, AiPanel } from './Panels';
import { supabase, getRoomToken, LIVEKIT_URL, askAssistant, uploadBoardImage, uploadRecording, uploadPdfFile } from '../lib/supabase';
import { fmtDuration, initials, avatarColor, fmtData } from '../lib/format';
import { requestMic, acquireMicStream, stopStream, deviceMessage, canShareScreen } from '../lib/media';
import { Mark } from './Brand';

const TOPIC = 'cls';

function parseMeta(metadata) {
  try {
    return JSON.parse(metadata || '{}') || {};
  } catch {
    return {};
  }
}

export default function RoomView({ roomName, profile, onLeave }) {
  const roomRef = useRef(null);
  const [conn, setConn] = useState('connecting');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [tick, force] = useReducer((x) => x + 1, 0);
  const [active, setActive] = useState([]);
  const [panel, setPanel] = useState(null);
  const [stage, setStage] = useState('video');
  const [annotate, setAnnotate] = useState(false);
  const [messages, setMessages] = useState([]);
  const [hands, setHands] = useState({});
  const [polls, setPolls] = useState({});
  const [volumes, setVolumes] = useState({});
  const [strokes, setStrokes] = useState([]);
  const [board, setBoard] = useState({ bg: null, aspect: null, page: 0, pages: 0, name: '', url: '' });
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#D9603B');
  const [size, setSize] = useState(3);
  const [toast, setToast] = useState(null);
  const [copied, setCopied] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [aiMessages, setAiMessages] = useState([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [summary, setSummary] = useState('');
  const [summarySaved, setSummarySaved] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [view, setView] = useState('focus');
  const [reactOpen, setReactOpen] = useState(false);
  const [floaters, setFloaters] = useState([]);
  const [mediaIssue, setMediaIssue] = useState('');
  const [needsMicTap, setNeedsMicTap] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [waitingList, setWaitingList] = useState([]);
  const [dockOpen, setDockOpen] = useState(false);
  const [recUrl, setRecUrl] = useState('');
  const [admitted, setAdmitted] = useState([]);
  const micStreamRef = useRef(null);
  const [micBusy, setMicBusy] = useState(false);
  const [shareHint, setShareHint] = useState(false);
  const [boardMode, setBoardMode] = useState('board');
  const [pageInput, setPageInput] = useState('1');

  // host economy toggles (kept between sessions) + live network readout
  const readFlag = (k) => {
    try {
      return localStorage.getItem(k) === '1';
    } catch (e) {
      return false;
    }
  };
  const [econScreen, setEconScreen] = useState(() => readFlag('7sa.econ.screen'));
  const [econAudio, setEconAudio] = useState(() => readFlag('7sa.econ.audio'));
  const econScreenRef = useRef(econScreen);
  const econAudioRef = useRef(econAudio);
  const [net, setNet] = useState({ ping: null, sent: 0, recv: 0, relayed: false });

  const strokesRef = useRef([]);
  const boardRef = useRef({ bg: null, aspect: null, page: 0, pages: 0, name: '', url: '' });
  const boardModeRef = useRef('board');
  const volumesRef = useRef({});
  const messagesRef = useRef([]);
  const pollsRef = useRef({});
  const pdfRef = useRef(null);
  const recorderRef = useRef(null);
  const startedRef = useRef(Date.now());
  const isHostRef = useRef(false);
  const muteLocalMicRef = useRef(null);
  const pendingPointsRef = useRef({ pts: {}, raf: 0 });

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  useEffect(() => {
    econScreenRef.current = econScreen;
  }, [econScreen]);

  useEffect(() => {
    econAudioRef.current = econAudio;
  }, [econAudio]);

  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);
  useEffect(() => {
    boardRef.current = board;
  }, [board]);
  useEffect(() => {
    setPageInput(String(board.page || 1));
  }, [board.page]);
  useEffect(() => {
    volumesRef.current = volumes;
  }, [volumes]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    pollsRef.current = polls;
  }, [polls]);

  const flash = useCallback((msg, kind = 'info') => {
    setToast({ msg, kind, id: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.id >= 2400 ? null : t)), 2600);
  }, []);

  const send = useCallback((obj, opts) => {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) return;
    try {
      room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(obj)), {
        // drawing points travel on the lossy channel: lowest latency, and a
        // dropped point never matters because the finished stroke is resent.
        reliable: opts?.reliable !== false,
        topic: TOPIC,
      });
    } catch (e) {
      /* ignore */
    }
  }, []);

  // the host's screen is the class screen: the layer (board / PDF) is pushed to everyone
  useEffect(() => {
    boardModeRef.current = boardMode;
    if (isHostRef.current) send({ t: 'layer', v: boardMode });
  }, [boardMode, send]);

  // Android/iOS block remote audio until the page has a real user gesture.
  useEffect(() => {
    const unlock = () => {
      const r = roomRef.current;
      if (r && !r.canPlaybackAudio) {
        r.startAudio()
          .then(() => setSoundBlocked(false))
          .catch(() => {});
      }
    };
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('touchstart', unlock, true);
    document.addEventListener('keydown', unlock, true);
    return () => {
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('touchstart', unlock, true);
      document.removeEventListener('keydown', unlock, true);
    };
  }, []);

  /* ------------------------------ connect ------------------------------ */
  useEffect(() => {
    let disposed = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
    });
    roomRef.current = room;

    const audioEls = {};

    room
      .on(RoomEvent.ParticipantConnected, () => force())
      .on(RoomEvent.ParticipantDisconnected, (p) => {
        setHands((h) => {
          const next = { ...h };
          delete next[p.identity];
          return next;
        });
        force();
      })
      .on(RoomEvent.TrackSubscribed, (track, pub, participant) => {
        // never play our own audio back to us (that is the self-echo people hear)
        if (track.kind === Track.Kind.Audio && participant.identity !== room.localParticipant.identity) {
          const el = track.attach();
          el.style.position = 'absolute';
          el.style.width = '1px';
          el.style.height = '1px';
          el.style.opacity = '0';
          el.setAttribute('data-lk-audio', participant.identity);
          document.body.appendChild(el);
          audioEls[track.sid] = el;
          const v = volumesRef.current[participant.identity];
          if (typeof v === 'number') track.setVolume?.(v);
        }
        force();
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el.remove());
        delete audioEls[track.sid];
        force();
      })
      .on(RoomEvent.TrackMuted, () => force())
      .on(RoomEvent.TrackUnmuted, () => force())
      .on(RoomEvent.LocalTrackPublished, () => force())
      .on(RoomEvent.LocalTrackUnpublished, () => force())
      .on(RoomEvent.ParticipantMetadataChanged, () => force())
      .on(RoomEvent.ConnectionQualityChanged, () => force())
      .on(RoomEvent.ActiveSpeakersChanged, (speakers) => setActive(speakers.map((s) => s.identity)))
      .on(RoomEvent.AudioPlaybackStatusChanged, () => setSoundBlocked(!room.canPlaybackAudio))
      .on(RoomEvent.Disconnected, () => {
        if (!disposed) setConn('ended');
      })
      .on(RoomEvent.DataReceived, (payload, participant) => {
        let msg;
        try {
          msg = JSON.parse(new TextDecoder().decode(payload));
        } catch {
          return;
        }
        handleMessage(msg, participant);
      });

    function handleMessage(msg, participant) {
      const from = participant?.identity || '';
      switch (msg.t) {
        case 'c':
          setMessages((m) => [...m, { id: msg.id, name: msg.n, text: msg.x, ts: msg.ts, mine: false }]);
          break;
        case 'h':
          setHands((h) => ({ ...h, [from]: !!msg.up }));
          if (msg.up) flash('✋ حد رفع يده');
          break;
        case 'm':
          if (msg.to === room.localParticipant.identity) {
            muteLocalMicRef.current?.();
            flash('المدرّسة كتمت المايك بتاعك', 'warn');
          }
          break;
        case 'ma':
          if (from !== room.localParticipant.identity) {
            muteLocalMicRef.current?.();
            flash('المدرّسة كتمت كل المايكات', 'warn');
          }
          break;
        case 'vol':
          setVolumes((prev) => ({ ...prev, [msg.to]: msg.v }));
          break;
        case 'wr':
          setWaiting(!!msg.on);
          break;
        case 'admit':
          if (msg.to === room.localParticipant.identity) {
            setWaiting(false);
            flash('المدرّسة دخّلتك الحصة');
          }
          break;
        case 'au':
          if (msg.to === room.localParticipant.identity) flash('المدرّسة بتطلب منك تفتح المايك', 'warn');
          break;
        case 'p':
          setPolls((p) => ({ ...p, [msg.id]: { id: msg.id, q: msg.q, options: msg.o, votes: {}, ended: false, createdAt: Date.now() } }));
          flash('استفتاء جديد — جاوب دلوقتي');
          if (!isHostRef.current) setPanel((cur) => cur || 'polls');
          break;
        case 'v':
          setPolls((p) => {
            const poll = p[msg.id];
            if (!poll) return p;
            return { ...p, [msg.id]: { ...poll, votes: { ...poll.votes, [from]: msg.i } } };
          });
          break;
        case 'pe':
          setPolls((p) => (p[msg.id] ? { ...p, [msg.id]: { ...p[msg.id], ended: true } } : p));
          break;
        case 'd':
          setStrokes((prev) => {
            const i = prev.findIndex((s) => s.id === msg.s.id);
            if (i === -1) return [...prev, msg.s];
            const next = prev.slice();
            next[i] = msg.s;
            return next;
          });
          break;
        case 'dp':
          setStrokes((prev) => {
            const i = prev.findIndex((s) => s.id === msg.id);
            if (i === -1) return prev;
            const next = prev.slice();
            next[i] = { ...next[i], points: [...next[i].points, ...(msg.pts || [])] };
            return next;
          });
          break;
        case 'de':
          setStrokes((prev) => {
            const i = prev.findIndex((s) => s.id === msg.s.id);
            if (i === -1) return [...prev, msg.s];
            const next = prev.slice();
            next[i] = msg.s;
            return next;
          });
          break;
        case 'u':
          setStrokes((prev) => {
            const layer = msg.layer || 'board';
            const idx = [...prev].reverse().findIndex((st) => (st.layer || 'board') === layer);
            if (idx === -1) return prev;
            const real = prev.length - 1 - idx;
            return prev.filter((_, i) => i !== real);
          });
          break;
        case 'cl':
          setStrokes((prev) => prev.filter((st) => (st.layer || 'board') !== (msg.layer || 'board')));
          break;
        case 'bg':
          setBoard({ bg: msg.url, aspect: msg.aspect || null, page: msg.page || 0, pages: msg.pages || 0, name: msg.name || '' });
          if (!msg.silent) flash('المدرّسة فتحت ملف على السبورة');
          break;
        case 'pdf':
          setStrokes([]);
          setBoardMode('doc');
          goStage('board');
          setBoard((b) => ({ ...b, url: msg.url, name: msg.name || b.name, pages: msg.pages || b.pages, page: 1 }));
          openPdfFromUrl(msg.url, 1).catch((e) => flash(`الملف مش ظاهر — ${String(e?.message || e).slice(0, 40)}`, 'warn'));
          flash('المدرّسة فتحت ملف على السبورة');
          break;
        case 'bgp':
          setBoard((b) => ({ ...b, page: msg.page }));
          renderPdfPage(msg.page).catch(() => {});
          break;
        case 'sr':
          if (room.localParticipant.permissions?.canPublish) {
            const b = boardRef.current;
            if (b.url) {
              send({ t: 'pdf', url: b.url, name: b.name, pages: b.pages });
              send({ t: 'bgp', page: b.page || 1 });
            }
            send({ t: 'layer', v: boardModeRef.current });
            const all = strokesRef.current;
            const chunk = 120;
            const n = Math.ceil(all.length / chunk) || 1;
            for (let i = 0; i < n; i++) {
              send({ t: 'ss', i, n, items: all.slice(i * chunk, (i + 1) * chunk) });
            }
          }
          break;
        case 'ss':
          setStrokes((prev) => {
            if (msg.i === 0) return [...msg.items];
            return [...prev, ...msg.items];
          });
          break;
        case 'react':
          setFloaters((f) => [...f.slice(-14), { id: `${Date.now()}${Math.random()}`, e: msg.e, n: msg.n || '' }]);
          break;
        case 'layer':
          // only the host picks what the class looks at
          if ((msg.v === 'doc' || msg.v === 'board') && parseMeta(participant?.metadata).host) {
            setBoardMode(msg.v);
          }
          break;
        case 'stage':
          // only the host may move the whole class; students follow, never lead
          if ((msg.v === 'board' || msg.v === 'video') && parseMeta(participant?.metadata).host) {
            setStage(msg.v);
          }
          break;
        case 'end':
          flash('المدرّسة قفلت الحصة', 'warn');
          setTimeout(() => setConn('ended'), 800);
          break;
        case 'k':
          if (msg.to === room.localParticipant.identity) {
            flash('تم إخراجك من الحصة', 'warn');
            setTimeout(() => setConn('ended'), 600);
          }
          break;
        default:
          break;
      }
    }

    (async () => {
      try {
        const { data: roomInfo, error: rErr } = await supabase.rpc('cls_room_info', { p_room: roomName });
        if (rErr) throw new Error(rErr.message);
        if (!roomInfo) throw new Error('not-found');
        if (roomInfo.status !== 'live') {
          setInfo(roomInfo);
          setConn('ended');
          return;
        }
        setInfo(roomInfo);
        const t0 = Date.parse(roomInfo.started_at || '');
        startedRef.current = Number.isFinite(t0) ? t0 : Date.now();

        const tok = await getRoomToken(roomName);
        setIsHost(!!tok.isHost);
        if (tok.isHost) {
          const { data: row } = await supabase
            .from('cls_sessions')
            .select('join_code')
            .eq('room', roomName)
            .maybeSingle();
          if (row?.join_code) setInfo((prev) => ({ ...prev, join_code: row.join_code }));
        }
        await room.connect(tok.url || LIVEKIT_URL, tok.token);
        if (disposed) return;
        setConn('connected');

        // join muted; the mic opens on the user's first tap so the browser
        // sees exactly one permission request, tied to a real gesture.
        setNeedsMicTap(true);
        force();

        // attendance
        supabase
          .from('cls_attendance')
          .insert({
            session_id: roomInfo.id,
            user_id: profile.id,
            display_name: profile.display_name,
            role: tok.isHost ? 'host' : 'student',
          })
          .then(() => {});

        if (tok.isHost) send({ t: 'sr' });
      } catch (e) {
        const m = String(e?.message || e);
        setError(
          m === 'not-found'
            ? 'الحصة دي مش موجودة أو خلصت.'
            : m === 'ended'
            ? 'الحصة دي اتقفلت.'
            : 'مش عارفين ندخلك الحصة. جرّب تحدّث الصفحة.'
        );
        setConn('error');
      }
    })();

    return () => {
      disposed = true;
      try {
        room.disconnect();
      } catch (e) {}
      Object.values(audioEls).forEach((el) => el.remove());
      roomRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomName]);

  // floaters cleanup
  useEffect(() => {
    if (!floaters.length) return;
    const t = setTimeout(() => setFloaters((f) => f.slice(1)), 2600);
    return () => clearTimeout(t);
  }, [floaters]);

  // timer
  useEffect(() => {
    if (conn !== 'connected') return;
    const t = setInterval(() => setElapsed(Date.now() - startedRef.current), 1000);
    return () => clearInterval(t);
  }, [conn]);

  // ask for a board snapshot when joining a board that already has content
  useEffect(() => {
    if (conn === 'connected') {
      const id = setTimeout(() => send({ t: 'sr' }), 1200);
      return () => clearTimeout(id);
    }
  }, [conn, send]);

  /* ------------------------------ participants ------------------------------ */
  const participants = useMemo(() => {
    const room = roomRef.current;
    if (!room) return [];
    const list = [];
    const push = (p, isLocal) => {
      const meta = parseMeta(p.metadata);
      const mic = p.getTrackPublication(Track.Source.Microphone);
      const cam = p.getTrackPublication(Track.Source.Camera);
      const screen = p.getTrackPublication(Track.Source.ScreenShare);
      list.push({
        identity: p.identity,
        name: meta.name || p.name || p.identity,
        host: !!meta.host,
        isLocal,
        micOn: !!mic?.track && !mic.isMuted,
        camOn: !!cam?.track && !cam.isMuted,
        screenOn: !!screen?.track && !screen.isMuted,
        micPub: mic,
        camPub: cam,
        screenPub: screen,
        volume: volumes[p.identity] ?? 1,
        quality: p.connectionQuality,
      });
    };
    push(room.localParticipant, true);
    room.remoteParticipants.forEach((p) => push(p, false));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, volumes]);

  const screenSharer = participants.find((p) => p.screenOn);
  const me = participants.find((p) => p.isLocal);
  const raisedCount = Object.values(hands).filter(Boolean).length;
  const activePoll = useMemo(() => {
    const open = Object.values(polls).filter((p) => !p.ended);
    open.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return open[0] || null;
  }, [polls]);

  /* ------------------------------ actions ------------------------------ */
  const muteLocalMic = useCallback(async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    try {
      const pub = lp.getTrackPublication(Track.Source.Microphone);
      if (pub?.track) await lp.unpublishTrack(pub.track, true);
      await lp.setMicrophoneEnabled(false).catch(() => {});
      stopStream(micStreamRef.current);
      micStreamRef.current = null;
    } catch (e) {
      /* ignore */
    }
    setNeedsMicTap(true);
    force();
  }, []);

  useEffect(() => {
    muteLocalMicRef.current = muteLocalMic;
  }, [muteLocalMic]);

  const toggleMic = async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp || micBusy) return;
    const wantOn = !me?.micOn;
    setMicBusy(true);
    try {
      if (wantOn) {
        const got = await acquireMicStream();
        if (!got.ok) {
          setMediaIssue(deviceMessage(got.reason));
          return;
        }
        micStreamRef.current = got.stream;
        // drop any older mic publication first, so the room never carries two copies
        const oldPub = lp.getTrackPublication(Track.Source.Microphone);
        if (oldPub?.track) await lp.unpublishTrack(oldPub.track, true).catch(() => {});
        await lp.publishTrack(got.track, micPublishOptions());
        setMediaIssue('');
        setNeedsMicTap(false);
      } else {
        const pub = lp.getTrackPublication(Track.Source.Microphone);
        if (pub?.track) {
          await lp.unpublishTrack(pub.track, true);
        }
        await lp.setMicrophoneEnabled(false).catch(() => {});
        stopStream(micStreamRef.current);
        micStreamRef.current = null;
      }
    } catch (e) {
      setMediaIssue(deviceMessage('denied'));
    } finally {
      setMicBusy(false);
      force();
    }
  };

  // what goes on air for the mic: 48 kbps by default, 24 kbps in economy mode
  const micPublishOptions = () => ({
    source: Track.Source.Microphone,
    name: 'mic',
    ...(econAudioRef.current ? { audioPreset: AudioPresets.speech } : {}),
  });

  // screen share: 1080p / 15 fps / 2.5 Mbps by default, 720p / 5 fps / 600 kbps in economy mode
  const startShare = async (lp) => {
    if (econScreenRef.current) {
      await lp.setScreenShareEnabled(
        true,
        { audio: true, resolution: { width: 1280, height: 720, frameRate: 5 } },
        { screenShareEncoding: { maxBitrate: 600000, maxFramerate: 5 } }
      );
    } else {
      await lp.setScreenShareEnabled(true, { audio: true });
    }
  };

  const toggleEcon = async (which) => {
    const lp = roomRef.current?.localParticipant;
    if (which === 'screen') {
      const on = !econScreenRef.current;
      econScreenRef.current = on;
      setEconScreen(on);
      try {
        localStorage.setItem('7sa.econ.screen', on ? '1' : '0');
      } catch (e) {}
      if (lp?.isScreenShareEnabled) {
        try {
          await lp.setScreenShareEnabled(false);
          await startShare(lp);
        } catch (e) {}
      }
      flash(on ? 'جودة الشاشة: اقتصادية' : 'جودة الشاشة: عالية');
    } else {
      const on = !econAudioRef.current;
      econAudioRef.current = on;
      setEconAudio(on);
      try {
        localStorage.setItem('7sa.econ.audio', on ? '1' : '0');
      } catch (e) {}
      const pub = lp?.getTrackPublication(Track.Source.Microphone);
      const track = micStreamRef.current?.getAudioTracks?.()[0];
      if (pub?.track && track) {
        try {
          await lp.unpublishTrack(pub.track, false);
          await lp.publishTrack(track, micPublishOptions());
        } catch (e) {}
      }
      flash(on ? 'الصوت: اقتصادي' : 'الصوت: جودة عالية');
    }
    force();
  };

  const toggleShare = async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    if (!canShareScreen()) {
      setShareHint(true);
      return;
    }
    try {
      if (lp.isScreenShareEnabled) {
        await lp.setScreenShareEnabled(false);
      } else {
        await startShare(lp);
        goStage('video'); // and take the whole class there with us
      }
      force();
    } catch (e) {
      setShareHint(true);
    }
  };

  const toggleWaitingRoom = () => {
    const on = !waitingRoom;
    setWaitingRoom(on);
    setAdmitted([]);
    send({ t: 'wr', on });
    flash(on ? 'غرفة الانتظار اتفتحت — الطلبة هيستنوا برّه' : 'غرفة الانتظار اتقفلت');
  };

  const admit = (identity) => {
    send({ t: 'admit', to: identity });
    setAdmitted((a) => [...a, identity]);
    force();
  };

  const admitAll = () => {
    const ids = participants.filter((p) => !p.isLocal && !p.host).map((p) => p.identity);
    ids.forEach((id) => send({ t: 'admit', to: id }));
    setAdmitted(ids);
    force();
    flash('دخّلت كل اللي مستني');
  };

  const raiseHand = () => {
    const up = !hands[roomRef.current?.localParticipant?.identity];
    setHands((h) => ({ ...h, [roomRef.current.localParticipant.identity]: up }));
    send({ t: 'h', up });
  };

  const hostMute = (identity) => {
    send({ t: 'm', to: identity });
    flash('بعتناله أمر الكتم');
  };

  const hostAskUnmute = (identity) => send({ t: 'au', to: identity });

  const hostMuteAll = () => {
    send({ t: 'ma' });
    flash('كتمت كل المايكات');
  };

  const applyVolume = (identity, v) => {
    const p = roomRef.current?.remoteParticipants.get(identity);
    p?.audioTrackPublications?.forEach((pub) => pub.track?.setVolume?.(v));
  };

  // the host sets a student's level for the WHOLE room, not just her own mix
  const setVolume = (identity, v) => {
    setVolumes((prev) => ({ ...prev, [identity]: v }));
    applyVolume(identity, v);
    if (isHost) send({ t: 'vol', to: identity, v });
  };

  const goStage = (v) => {
    setStage(v);
    setAnnotate(false);
    // the host decides what the class sees; a student only changes their own view
    if (isHost) send({ t: 'stage', v });
  };

  const sendReaction = (emoji) => {
    send({ t: 'react', e: emoji, n: profile.display_name });
    setFloaters((f) => [...f.slice(-14), { id: `${Date.now()}${Math.random()}`, e: emoji, n: profile.display_name }]);
    setReactOpen(false);
  };

  const sendChat = (text) => {
    const msg = {
      t: 'c',
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      n: profile.display_name,
      x: text,
      ts: Date.now(),
    };
    send(msg);
    setMessages((m) => [...m, { id: msg.id, name: msg.n, text: msg.x, ts: msg.ts, mine: true }]);
  };

  const createPoll = (q, options) => {
    const id = `p${Date.now().toString(36)}`;
    send({ t: 'p', id, q, o: options });
    setPolls((p) => ({ ...p, [id]: { id, q, options, votes: {}, ended: false, createdAt: Date.now() } }));
  };

  const votePoll = (id, i) => {
    send({ t: 'v', id, i });
    const myId = roomRef.current?.localParticipant?.identity;
    setPolls((p) => (p[id] ? { ...p, [id]: { ...p[id], votes: { ...p[id].votes, [myId]: i } } } : p));
  };

  const endPoll = (id) => {
    send({ t: 'pe', id });
    setPolls((p) => (p[id] ? { ...p, [id]: { ...p[id], ended: true } } : p));
  };

  const endClass = async () => {
    if (!isHost) return;
    send({ t: 'end' });
    await supabase.from('cls_sessions').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('room', roomName);
    setTimeout(() => leave(), 400);
  };

  const leave = async () => {
    const room = roomRef.current;
    try {
      await supabase
        .from('cls_attendance')
        .update({ left_at: new Date().toISOString() })
        .eq('session_id', info?.id)
        .eq('user_id', profile.id)
        .is('left_at', null);
    } catch (e) {}
    try {
      room?.disconnect();
    } catch (e) {}
    onLeave();
  };

  /* ------------------------------ board ------------------------------ */
  const onStrokeStart = (stroke) => {
    const withLayer = { ...stroke, layer: boardMode };
    setStrokes((prev) => [...prev, withLayer]);
    send({ t: 'd', s: withLayer });
  };
  // The drawer paints from local state straight away; only the new points go
  // over the wire, once per animation frame, on the lossy channel.
  const onStrokePoint = (s, point) => {
    const P = pendingPointsRef.current;
    (P.pts[s.id] = P.pts[s.id] || []).push(point);
    if (P.raf) return;
    P.raf = requestAnimationFrame(() => {
      const batch = P.pts;
      P.pts = {};
      P.raf = 0;
      for (const [id, pts] of Object.entries(batch)) {
        setStrokes((prev) => {
          const i = prev.findIndex((x) => x.id === id);
          if (i === -1) return prev;
          const next = prev.slice();
          next[i] = { ...next[i], points: [...next[i].points, ...pts] };
          return next;
        });
        send({ t: 'dp', id, pts }, { reliable: false });
      }
    });
  };
  const onStrokeEnd = (s) => {
    const P = pendingPointsRef.current;
    if (P.raf) {
      cancelAnimationFrame(P.raf);
      P.raf = 0;
    }
    P.pts = {};
    setStrokes((prev) => {
      const i = prev.findIndex((x) => x.id === s.id);
      if (i === -1) return [...prev, { ...s, layer: boardMode }];
      const next = prev.slice();
      next[i] = { ...s, layer: next[i].layer || boardMode };
      return next;
    });
    // reliable, once per stroke: repairs anything the lossy stream dropped
    send({ t: 'de', s: { ...s, layer: boardMode } });
  };
  const undo = () => {
    setStrokes((prev) => {
      const idx = [...prev].reverse().findIndex((st) => (st.layer || 'board') === boardMode);
      if (idx === -1) return prev;
      const real = prev.length - 1 - idx;
      return prev.filter((_, i) => i !== real);
    });
    send({ t: 'u', layer: boardMode });
  };
  const clearBoard = () => {
    setStrokes((prev) => prev.filter((st) => (st.layer || 'board') !== boardMode));
    send({ t: 'cl', layer: boardMode });
  };

  async function ensurePdfLib() {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  }

  // Render one page locally. Every client renders the same file itself, so no
  // image is uploaded per page and a page turn costs one tiny message.
  async function renderPdfPage(pageNum) {
    const doc = pdfRef.current;
    if (!doc) return;
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.7 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setBoard((b) => ({
      ...b,
      bg: dataUrl,
      aspect: viewport.width / viewport.height,
      page: pageNum,
      pages: doc.numPages,
    }));
  }

  async function openPdfFile(file) {
    try {
      const pdfjs = await ensurePdfLib();
      const buf = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise;
      pdfRef.current = doc;
      setStrokes([]);
      setBoardMode('doc');
      goStage('board');
      setBoard((b) => ({ ...b, name: file.name, page: 1, pages: doc.numPages, url: '' }));
      await renderPdfPage(1); // the host sees page 1 right away
      send({ t: 'cl' });
      send({ t: 'bgp', page: 1 });
      // one upload for the whole file; students then render it themselves
      try {
        const url = await uploadPdfFile(new Blob([buf], { type: 'application/pdf' }), info?.id || roomName, file.name);
        setBoard((b) => ({ ...b, url }));
        send({ t: 'pdf', url, name: file.name, pages: doc.numPages });
      } catch (e) {
        flash('الملف اتفتح عندك بس — مقدرناش نبعته للطلبة', 'warn');
      }
    } catch (e) {
      flash(`مش عارفين نفتح الملف ده — جرّب PDF تاني${e?.message ? ` (${String(e.message).slice(0, 40)})` : ''}`, 'warn');
    }
  }

  async function openPdfFromUrl(url, pageNum = 1) {
    const pdfjs = await ensurePdfLib();
    // fetch the bytes ourselves: pdf.js would otherwise send Range requests,
    // which the storage endpoint does not answer with CORS headers
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`pdf-fetch-${res.status}`);
    const buf = await res.arrayBuffer();
    pdfRef.current = await pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise;
    await renderPdfPage(pageNum);
  }

  async function jumpToPage() {
    const doc = pdfRef.current;
    if (!doc) return;
    const n = Math.min(doc.numPages, Math.max(1, parseInt(pageInput, 10) || 1));
    setPageInput(String(n));
    if (n === (boardRef.current.page || 1)) return;
    await renderPdfPage(n); // local first, then the room
    send({ t: 'bgp', page: n });
  }

  async function changePage(dir) {
    const doc = pdfRef.current;
    if (!doc) return;
    const cur = boardRef.current.page || 1;
    const next = Math.min(doc.numPages, Math.max(1, cur + dir));
    if (next === cur) return;
    await renderPdfPage(next); // local first, then tell the room
    send({ t: 'bgp', page: next });
  }

  /* ------------------------------ recording ------------------------------ */
  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const room = roomRef.current;
      if (!room) return;
      const screenTrack = screenSharer?.screenPub?.track;

      const ac = new AudioContext();
      const dest = ac.createMediaStreamDestination();
      const add = (mst) => {
        if (!mst) return;
        try {
          ac.createMediaStreamSource(new MediaStream([mst])).connect(dest);
        } catch (e) {}
      };
      add(room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack);
      room.remoteParticipants.forEach((p) =>
        p.audioTrackPublications.forEach((pub) => add(pub.track?.mediaStreamTrack))
      );

      let stream;
      let el = null;
      let stopDraw = null;

      if (screenTrack) {
        // someone is sharing: record the shared screen together with the sound
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        el = screenTrack.attach();
        el.muted = true;
        el.style.display = 'none';
        document.body.appendChild(el);
        stream = canvas.captureStream(25);
        let alive = true;
        const draw = () => {
          if (!alive) return;
          const vw = el.videoWidth || 1280;
          const vh = el.videoHeight || 720;
          const scale = Math.min(canvas.width / vw, canvas.height / vh);
          const w = vw * scale;
          const h = vh * scale;
          ctx.fillStyle = '#0A1512';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          try {
            ctx.drawImage(el, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
          } catch (e) {}
          requestAnimationFrame(draw);
        };
        stopDraw = () => {
          alive = false;
        };
        draw();
      } else {
        // audio-only class recording
        stream = new MediaStream();
      }
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

      const wanted = screenTrack ? 'video/webm' : 'audio/webm';
      const mime = MediaRecorder.isTypeSupported(wanted) ? wanted : '';
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        const blob = new Blob(chunks, { type: rec.mimeType || wanted });
        stopDraw?.();
        if (el) {
          try {
            screenTrack.detach(el);
          } catch (e) {}
          el.remove();
        }
        ac.close().catch(() => {});
        setRecording(false);
        if (isHost && info?.id && blob.size > 2000) {
          try {
            const url = await uploadRecording(blob, info.id, screenTrack ? 'webm' : 'webm');
            setRecUrl(url);
            await supabase.from('cls_sessions').update({ recording_url: url }).eq('id', info.id);
            flash('التسجيل اتحفظ في صفحة الحصة');
            return;
          } catch (e) {
            /* fall through to a local download */
          }
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `7sa-${roomName}-${new Date().toISOString().slice(0, 16)}.webm`;
        a.click();
        flash('التسجيل اتحفظ على جهازك');
      };
      rec.start(1000);
      recorderRef.current = rec;
      setRecording(true);
      flash(screenTrack ? 'بنسبجل الصوت والشاشة' : 'بنسبجل الصوت');
    } catch (e) {
      setRecording(false);
      flash('التسجيل مش متاح على المتصفح ده', 'warn');
    }
  }

  /* ------------------------------ AI ------------------------------ */
  function aiContext() {
    const chat = messagesRef.current.slice(-14).map((m) => `${m.name}: ${m.text}`).join('\n');
    const pollTxt = Object.values(pollsRef.current)
      .map((p) => `سؤال: ${p.q} — الأصوات: ${p.options.map((o, i) => `${o}=${Object.values(p.votes || {}).filter((v) => v === i).length}`).join(', ')}`)
      .join('\n');
    return [
      `الحصة: ${info?.title || ''}`,
      `المدرّسة: ${profile.display_name}`,
      `عدد الموجودين: ${participants.length}`,
      chat ? `آخر كلام في الشات:\n${chat}` : '',
      pollTxt ? `استفتاءات:\n${pollTxt}` : '',
      board.name ? `ملف مفتوح على السبورة: ${board.name}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  async function askAi(text) {
    const next = [...aiMessages, { role: 'user', content: text }];
    setAiMessages(next);
    setAiBusy(true);
    try {
      const answer = await askAssistant(
        [
          {
            role: 'system',
            content:
              'انت "مساعد 7SA"، مساعد تعليمي مصري بيساعد المدرّسة وسط الحصة. ردّ بالعربي المصري، مختصر وعملي، وبشكل منظم. لو طلب منك أسئلة، اكتبها مرقّمة.',
          },
          ...next,
        ],
        aiContext()
      );
      setAiMessages([...next, { role: 'assistant', content: answer }]);
    } catch (e) {
      setAiMessages([...next, { role: 'assistant', content: 'معلش، المساعد مش متاح دلوقتي. جرّب تاني بعد لحظة.' }]);
    } finally {
      setAiBusy(false);
    }
  }

  async function summarize() {
    setAiBusy(true);
    setSummary('');
    setSummarySaved(false);
    try {
      const answer = await askAssistant(
        [
          {
            role: 'system',
            content:
              'انت مساعد تعليمي. اكتب ملخص حصة قصير بالعربي المصري في نقاط، بعده ٤ أسئلة مراجعة قصيرة، وآخر سطر: أهم نقطة الطلبة محتاجة تذاكرها.',
          },
          {
            role: 'user',
            content: `لخّص الحصة دي من البيانات المتاحة (شات، استفتاءات، عنوان الحصة). لو التفاصيل قليلة، اكتب ملخص عام عن الموضوع وأسئلة مراجعة مناسبة.\n\n${aiContext()}`,
          },
        ],
        aiContext()
      );
      setSummary(answer);
    } catch (e) {
      setSummary('معلش، مش قادر أجهّز الملخص دلوقتي.');
    } finally {
      setAiBusy(false);
    }
  }

  async function saveSummary() {
    if (!summary) return;
    const { error: e } = await supabase.from('cls_notes').insert({
      session_id: info?.id || null,
      host_id: profile.id,
      kind: 'summary',
      title: info?.title || 'ملخص حصة',
      body: summary,
    });
    if (!e) {
      setSummarySaved(true);
      flash('الملخص اتحفظ في حسابك');
    }
  }

  /* ------------------------------ render ------------------------------ */
  /* --------------------- ping + data used --------------------- */
  useEffect(() => {
    if (conn !== 'connected') return undefined;
    let alive = true;
    const read = async () => {
      const pm = roomRef.current?.engine?.pcManager;
      const pcs = [pm?.publisher?.pc, pm?.subscriber?.pc].filter(Boolean);
      if (!pcs.length) return;
      let sent = 0;
      let recv = 0;
      let ping = null;
      let relayed = false;
      for (const pc of pcs) {
        let report;
        try {
          report = await pc.getStats();
        } catch (e) {
          continue;
        }
        const pairs = [];
        const kinds = new Map();
        report.forEach((st) => {
          if (st.type === 'outbound-rtp' && Number.isFinite(st.bytesSent)) sent += st.bytesSent;
          if (st.type === 'inbound-rtp' && Number.isFinite(st.bytesReceived)) recv += st.bytesReceived;
          if (st.type === 'candidate-pair') pairs.push(st);
          if (st.type === 'local-candidate' || st.type === 'remote-candidate') kinds.set(st.id, st.candidateType);
        });
        let best = null;
        pairs.forEach((p) => {
          const rtt = p.currentRoundTripTime;
          if (p.state === 'succeeded' && p.nominated && Number.isFinite(rtt)) {
            const ms = Math.round(rtt * 1000);
            if (ping === null || ms < ping) {
              ping = ms;
              best = p;
            }
          }
        });
        // a relayed path (TURN) adds a hop, which is what pushes the ping up
        if (best && (kinds.get(best.localCandidateId) === 'relay' || kinds.get(best.remoteCandidateId) === 'relay')) {
          relayed = true;
        }
      }
      // keep the last known ping when a sample comes back empty (idle room),
      // so the readout never flickers to a dash
      if (alive) setNet((prev) => ({ ping: ping ?? prev.ping, sent, recv, relayed: ping == null ? prev.relayed : relayed }));
    };
    read();
    const id = setInterval(read, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [conn]);

  if (conn === 'connecting') {
    return (
      <div className="room-shell flex h-full flex-col items-center justify-center gap-4">
        <Mark size={54} />
        <div className="flex items-center gap-2 text-[14px] font-bold text-chalk/60">
          <Loader2 size={16} className="animate-spin" /> بندخّلك الحصة…
        </div>
      </div>
    );
  }

  if (conn === 'error' || conn === 'ended') {
    return (
      <div className="room-shell flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <Mark size={54} />
        <p className="text-[15px] font-bold text-chalk/80">
          {conn === 'ended' ? 'الحصة دي اتقفلت.' : error || 'حصلت مشكلة.'}
        </p>
        <button className="btn-primary" onClick={leave}>
          رجوع للرئيسية
        </button>
      </div>
    );
  }

  const pingHex = net.ping == null ? '#7c8b84' : net.ping < 120 ? '#6E9C8B' : net.ping < 250 ? '#D9603B' : '#C0442F';

  const stageScreen = screenSharer && stage === 'video';
  const boardVisible = stage === 'board' || (annotate && stageScreen);

  return (
    <div className="room-shell flex h-[100dvh] flex-col overflow-hidden">
      {/* header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 px-3 py-2.5 md:px-5">
        <Mark size={34} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-[14.5px] font-extrabold text-chalk/95">{info?.title || 'حصة'}</h1>
            {isHost && <span className="chip !border-clay/30 !bg-clay/15 !text-clay-100">مدرّسة</span>}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] font-bold text-chalk/40">
            <span className="inline-flex items-center gap-1">
              <Radio size={11} className="text-clay" /> مباشر
            </span>
            <span className="tnum">{fmtDuration(elapsed)}</span>
            <span>· {participants.length} موجودين</span>
            {raisedCount > 0 && <span className="text-clay-200">· ✋ {raisedCount}</span>}
          </div>
        </div>
        {isHost && (
          <div
            className="hidden shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-extrabold text-chalk/70 sm:flex"
            title={`رفع ${fmtData(net.sent)} · تنزيل ${fmtData(net.recv)}`}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: pingHex }} />
            <span className="tnum">{net.ping != null ? `${net.ping}ms` : '—'}</span>
            <span className="text-chalk/25">·</span>
            <span className="tnum">{fmtData(net.sent + net.recv)}</span>
          </div>
        )}
        {isHost && (
          <button className="room-btn !py-2 text-[12px]" onClick={() => setShowInvite(true)}>
            <Copy size={13} /> كود الحصة
          </button>
        )}
        <button className="room-btn room-btn-danger !py-2 text-[12px]" onClick={isHost ? endClass : leave}>
          <PhoneOff size={13} /> {isHost ? 'اقفل الحصة' : 'خروج'}
        </button>
      </header>

      <main className="flex min-h-0 flex-1 gap-2 p-2 md:gap-3 md:p-3">
        {/* stage */}
        <section className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          {(needsMicTap || mediaIssue) && (
            <div className="room-panel flex shrink-0 items-center gap-3 px-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-clay/20 text-clay-100">
                <Mic size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-bold text-chalk/85">
                  {mediaIssue ? 'المايك مش شغال' : 'المايك مقفول — اضغط عشان تبدأ الكلام'}
                </p>
                {mediaIssue && <p className="mt-0.5 text-[11px] leading-relaxed text-chalk/50">{mediaIssue}</p>}
              </div>
              <button className="room-btn shrink-0 !py-2 text-[12px]" onClick={toggleMic} disabled={micBusy}>
                {micBusy ? <Loader2 size={13} className="animate-spin" /> : <Mic size={13} />}
                {mediaIssue ? 'جرّب تاني' : 'شغّل المايك'}
              </button>
              <button className="room-btn shrink-0 !p-2" onClick={() => { setNeedsMicTap(false); setMediaIssue(''); }} title="إخفاء">
                <X size={13} />
              </button>
            </div>
          )}
          {soundBlocked && (
            <div className="room-panel flex shrink-0 items-center gap-3 px-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-clay/20 text-clay-100">
                <Volume2 size={15} />
              </span>
              <p className="min-w-0 flex-1 text-[12.5px] font-bold text-chalk/85">
                صوت الحصة مقفول — اضغط عشان تسمع المدرّسة والطلبة
              </p>
              <button
                className="room-btn shrink-0 !py-2 text-[12px]"
                onClick={() => {
                  const r = roomRef.current;
                  r?.startAudio()
                    .then(() => setSoundBlocked(false))
                    .catch(() => {});
                }}
              >
                <Volume2 size={13} /> شغّل الصوت
              </button>
            </div>
          )}
          <VideoStage
            participants={participants}
            active={active}
            screenSharer={screenSharer}
            view={view}
            board={
              boardVisible ? (
            <div className="relative h-full w-full">
              {stageScreen ? (
                <div className="relative h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
                  <ScreenStage participant={screenSharer} />
                  <div className="absolute inset-0">
                    <Whiteboard
                      overlay
                      strokes={strokes.filter((st) => (st.layer || 'board') === boardMode)}
                      onStrokeStart={onStrokeStart}
                      onStrokePoint={onStrokePoint}
                      onStrokeEnd={onStrokeEnd}
                      canDraw={isHost}
                      tool={tool}
                      color={color}
                      size={size}
                    />
                  </div>
                </div>
              ) : (
                <Whiteboard
                  strokes={strokes.filter((st) => (st.layer || 'board') === boardMode)}
                  onStrokeStart={onStrokeStart}
                  onStrokePoint={onStrokePoint}
                  onStrokeEnd={onStrokeEnd}
                  canDraw={isHost}
                  tool={tool}
                  color={color}
                  size={size}
                  background={boardMode === 'doc' ? board.bg : null}
                  contentAspect={boardMode === 'doc' ? board.aspect : null}
                />
              )}
            </div>
              ) : null
            }
          />

          {!isHost && waiting && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 rounded-2xl bg-ink-900/95 p-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-clay/20 text-clay-100">
                <Clock size={24} />
              </span>
              <p className="text-[15px] font-extrabold text-chalk">مستنيين المدرّسة تدخّلك</p>
              <p className="max-w-xs text-[12.5px] leading-relaxed text-chalk/55">
                انت في غرفة الانتظار. لما المدرّسة تفتحلك الحصة هتشوف السبورة وتقدر تشارك.
              </p>
            </div>
          )}

          {dockOpen && isHost && (
            <div className="absolute inset-x-0 bottom-0 z-40 rounded-t-2xl border-t border-white/10 bg-ink-800 p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[13px] font-extrabold text-chalk">أدوات المدرّسة</h3>
                <button className="rounded-lg p-1.5 text-chalk/50 hover:bg-white/10" onClick={() => setDockOpen(false)}>
                  <X size={15} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  className={`room-btn !py-2 text-[12px] ${recording ? 'room-btn-on' : ''}`}
                  onClick={toggleRecording}
                >
                  <Circle size={13} /> {recording ? 'اقفل التسجيل' : 'سجّل الحصة'}
                </button>
                <button
                  className={`room-btn !py-2 text-[12px] ${waitingRoom ? 'room-btn-on' : ''}`}
                  onClick={toggleWaitingRoom}
                >
                  <Users size={13} /> غرفة الانتظار {waitingRoom ? 'شغالة' : 'مقفولة'}
                </button>
                <button className="room-btn !py-2 text-[12px]" onClick={hostMuteAll}>
                  <MicOff size={13} /> اكتم الكل
                </button>
                <button
                  className={`room-btn !py-2 text-[12px] ${econScreen ? 'room-btn-on' : ''}`}
                  onClick={() => toggleEcon('screen')}
                >
                  <MonitorUp size={13} /> شاشة اقتصادية {econScreen ? 'شغالة' : 'مقفولة'}
                </button>
                <button
                  className={`room-btn !py-2 text-[12px] ${econAudio ? 'room-btn-on' : ''}`}
                  onClick={() => toggleEcon('audio')}
                >
                  <Mic size={13} /> صوت اقتصادي {econAudio ? 'شغال' : 'مقفول'}
                </button>
                <button className="room-btn !py-2 text-[12px]" onClick={() => setDockOpen(false)}>
                  <Check size={13} /> تمام
                </button>
              </div>

              <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11.5px] font-bold text-chalk/60">الشبكة والباقة</span>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold text-chalk/80">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: pingHex }} />
                    <span className="tnum">{net.ping != null ? `${net.ping}ms` : '—'}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-bold text-chalk/65">
                  <span className="tnum">رفع {fmtData(net.sent)}</span>
                  <span className="tnum">تنزيل {fmtData(net.recv)}</span>
                  <span className="tnum font-extrabold text-clay-100">الإجمالي {fmtData(net.sent + net.recv)}</span>
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-chalk/50">
                  {econScreen ? 'الشاشة: 720p · 5 إطار · حتى 600 كيلوبت' : 'الشاشة: 1080p · 15 إطار · حتى 2.5 ميجابت'} ·{' '}
                  {econAudio ? 'الصوت: 24 كيلوبت' : 'الصوت: 48 كيلوبت'}
                </p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-chalk/45">
                  المسار: {net.ping == null ? '—' : net.relayed ? 'عبر سيرفر وسيط (أبطأ)' : 'مباشر'}
                </p>
              </div>

              {waitingRoom && (
                <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11.5px] font-bold text-chalk/60">
                      في الانتظار: {participants.filter((p) => !p.isLocal && !p.host && !admitted.includes(p.identity)).length}
                    </span>
                    <button className="text-[11px] font-bold text-sage-200" onClick={admitAll}>
                      دخّل الكل
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {participants
                      .filter((p) => !p.isLocal && !p.host && !admitted.includes(p.identity))
                      .map((p) => (
                        <button
                          key={p.identity}
                          onClick={() => admit(p.identity)}
                          className="rounded-lg bg-sage/15 px-2 py-1 text-[11px] font-bold text-sage-100"
                        >
                          {p.name} · دخّل
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {recUrl && (
                <a
                  href={recUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block truncate rounded-lg bg-white/[0.05] px-2 py-1.5 text-[11px] font-bold text-sage-200"
                >
                  تسجيل الحصة — نزّله من هنا
                </a>
              )}

              <div className="mt-2 space-y-1.5">
                {participants
                  .filter((p) => !p.isLocal && !p.host)
                  .map((p) => (
                    <div key={p.identity} className="flex items-center gap-2">
                      <span className="w-20 shrink-0 truncate text-[11.5px] font-bold text-chalk/70">{p.name}</span>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={volumes[p.identity] ?? 1}
                        onChange={(e) => setVolume(p.identity, Number(e.target.value))}
                        className="vol flex-1"
                      />
                      <span className="tnum w-8 text-[10.5px] font-bold text-chalk/45">
                        {Math.round((volumes[p.identity] ?? 1) * 100)}%
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {shareHint && (
            <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/60 p-4 md:items-center">
              <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-ink-800 p-5 text-right shadow-2xl">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-clay/20 text-clay-100">
                    <MonitorUp size={17} />
                  </span>
                  <h3 className="text-[15px] font-extrabold text-chalk">مشاركة الشاشة من الموبايل</h3>
                </div>
                <p className="text-[12.5px] leading-relaxed text-chalk/70">
                  أندرويد مش بيدّي المتصفح إذن يشارك الشاشة — دي حاجة في النظام نفسه، مش في 7SA. عشان تشارك شاشتك، افتح
                  الحصة من كمبيوتر (Chrome على ويندوز أو ماك) وابدأ المشاركة من هناك.
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-chalk/55">
                  ومن الموبايل عادي جدًا تشرح بالسبورة أو بملف PDF — الطلبة بيشوفوا نفس اللي بتكتبه لحظة بلحظة.
                </p>
                <button className="room-btn mt-4 w-full !py-2.5 text-[13px]" onClick={() => setShareHint(false)}>
                  تمام
                </button>
              </div>
            </div>
          )}

          {activePoll && (
            <PollOverlay poll={activePoll} myId={roomRef.current?.localParticipant?.identity} onVote={votePoll} isHost={isHost} />
          )}

          {/* board toolbar */}
          {boardVisible && isHost && (
            <div className="room-panel flex shrink-0 flex-wrap items-center gap-1.5 px-2 py-2">
              <ToolBtn active={tool === 'pen'} onClick={() => setTool('pen')} title="قلم">
                <PencilLine size={15} />
              </ToolBtn>
              <ToolBtn active={tool === 'eraser'} onClick={() => setTool('eraser')} title="ممحاة">
                <Eraser size={15} />
              </ToolBtn>
              <div className="mx-1 flex items-center gap-1">
                {['#D9603B', '#F4F1E6', '#6E9C8B', '#E4B363', '#8AB4F8'].map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setColor(c);
                      setTool('pen');
                    }}
                    className={`h-5 w-5 rounded-full border ${color === c ? 'border-white' : 'border-white/25'}`}
                    style={{ background: c }}
                    aria-label={`لون ${c}`}
                  />
                ))}
              </div>
              <input
                type="range"
                min="1"
                max="10"
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="vol w-20"
              />
              <div className="mx-1 h-5 w-px bg-white/10" />
              <div className="flex items-center rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
                <button
                  onClick={() => setBoardMode('board')}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] font-bold transition ${
                    boardMode === 'board' ? 'bg-white/15 text-white' : 'text-chalk/50'
                  }`}
                >
                  السبورة
                </button>
                <button
                  onClick={() => (board.bg ? setBoardMode('doc') : setShareHint(true))}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] font-bold transition ${
                    boardMode === 'doc' ? 'bg-white/15 text-white' : 'text-chalk/50'
                  }`}
                >
                  الملف
                </button>
              </div>
              <ToolBtn onClick={undo} title="تراجع">
                <ChevronRight size={15} />
              </ToolBtn>
              <ToolBtn onClick={clearBoard} title="امسح الكل">
                <Trash2 size={15} />
              </ToolBtn>
              <div className="mx-1 h-5 w-px bg-white/10" />
              <label className="room-btn cursor-pointer !py-1.5 text-[12px]">
                <FileUp size={14} /> PDF
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) openPdfFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
              {board.pages > 0 && (
                <div className="flex items-center gap-1">
                  <ToolBtn onClick={() => changePage(-1)} title="الصفحة اللي قبل">
                    <ChevronUp size={15} />
                  </ToolBtn>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={board.pages}
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onBlur={jumpToPage}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        jumpToPage();
                      }
                    }}
                    className="tnum w-10 rounded-md border border-white/15 bg-white/10 px-1 py-0.5 text-center text-[11.5px] font-bold text-chalk/85 outline-none focus:border-clay/60"
                    title="اكتب رقم الصفحة واضغط Enter"
                  />
                  <span className="tnum text-[11.5px] font-bold text-chalk/45">/ {board.pages}</span>
                  <ToolBtn onClick={() => changePage(1)} title="الصفحة اللي بعد">
                    <ChevronDown size={15} />
                  </ToolBtn>
                </div>
              )}
              {screenSharer && (
                <button
                  className={`room-btn ml-auto !py-1.5 text-[12px] ${annotate ? 'room-btn-on' : ''}`}
                  onClick={() => setAnnotate((a) => !a)}
                >
                  <PencilLine size={13} /> ارسم على الشاشة
                </button>
              )}
              <button
                className={`room-btn !py-1.5 text-[12px] ${stage === 'board' ? '' : 'ml-auto'}`}
                onClick={() => goStage(stage === 'board' ? 'video' : 'board')}
              >
                {stage === 'board' ? 'رجّع الفيديو' : 'السبورة'}
              </button>
            </div>
          )}

        </section>

        {/* side panel */}
        {panel && (
          <aside className="room-panel fixed inset-x-0 bottom-0 z-30 flex h-[62%] flex-col overflow-hidden rounded-t-2xl md:static md:h-auto md:w-[330px] md:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-[13px] font-extrabold text-chalk/80">
                {panel === 'chat' && <><MessageSquare size={14} /> الشات</>}
                {panel === 'people' && <><Users size={14} /> الموجودين</>}
                {panel === 'polls' && <><BarChart3 size={14} /> استفتاءات</>}
                {panel === 'ai' && <><Sparkles size={14} /> المساعد الذكي</>}
              </div>
              <button className="room-btn !p-1.5" onClick={() => setPanel(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              {panel === 'chat' && <ChatPanel messages={messages} onSend={sendChat} />}
              {panel === 'people' && (
                <PeoplePanel
                  participants={participants}
                  isHost={isHost}
                  hands={hands}
                  onMute={hostMute}
                  onVolume={setVolume}
                  onAskUnmute={hostAskUnmute}
                />
              )}
              {panel === 'polls' && (
                <PollsPanel
                  isHost={isHost}
                  polls={polls}
                  onCreate={createPoll}
                  onVote={votePoll}
                  onEnd={endPoll}
                  myId={roomRef.current?.localParticipant?.identity}
                />
              )}
              {panel === 'ai' && (
                <AiPanel
                  messages={aiMessages}
                  onAsk={askAi}
                  onSummarize={summarize}
                  busy={aiBusy}
                  summary={summary}
                  onSaveSummary={saveSummary}
                  saved={summarySaved}
                  onSendToClass={
                    isHost
                      ? (text) => {
                          sendChat(text);
                          flash('اتبعتت للفصل في الشات');
                        }
                      : null
                  }
                />
              )}
            </div>
          </aside>
        )}
      </main>

      {/* controls */}
      <footer className="shrink-0 border-t border-white/10 px-2 py-2.5 md:px-4">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-1.5">
          <CtrlBtn on={me?.micOn} onClick={toggleMic} title={me?.micOn ? 'اكتم المايك' : 'افتح المايك'}>
            {me?.micOn ? <Mic size={17} /> : <MicOff size={17} />}
          </CtrlBtn>
          {isHost && (
            <CtrlBtn on={!!screenSharer && screenSharer.isLocal} onClick={toggleShare} title="مشاركة الشاشة">
              {screenSharer?.isLocal ? <MonitorOff size={17} /> : <MonitorUp size={17} />}
            </CtrlBtn>
          )}
          {isHost && (
            <CtrlBtn on={stage === 'board'} onClick={() => goStage(stage === 'board' ? 'video' : 'board')} title="السبورة">
              <PencilLine size={17} />
            </CtrlBtn>
          )}
          {isHost && (
            <CtrlBtn on={dockOpen} onClick={() => setDockOpen((d) => !d)} title="أدوات المدرّسة">
              <Settings2 size={17} />
            </CtrlBtn>
          )}
          {!isHost && (
            <CtrlBtn on={!!hands[roomRef.current?.localParticipant?.identity]} onClick={raiseHand} title="ارفع يدك">
              <Hand size={17} />
            </CtrlBtn>
          )}
          <div className="relative">
            <CtrlBtn on={reactOpen} onClick={() => setReactOpen((v) => !v)} title="تفاعل">
              <Smile size={17} />
            </CtrlBtn>
            {reactOpen && (
              <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 gap-1 rounded-2xl border border-white/10 bg-ink-800/95 p-2 shadow-lift backdrop-blur">
                {['👍', '❤️', '😂', '👏', '🤔', '🔥'].map((e) => (
                  <button
                    key={e}
                    onClick={() => sendReaction(e)}
                    className="rounded-lg px-2 py-1 text-[19px] transition hover:bg-white/10 active:scale-90"
                  >
                    {e}
                  </button>
                ))}
              </div>
            )}
          </div>
          <CtrlBtn on={view === 'focus'} onClick={() => setView(view === 'grid' ? 'focus' : 'grid')} title={view === 'grid' ? 'عرض المتحدث' : 'عرض الشبكة'}>
            {view === 'grid' ? <Maximize2 size={17} /> : <LayoutGrid size={17} />}
          </CtrlBtn>
          <CtrlBtn on={panel === 'chat'} onClick={() => setPanel(panel === 'chat' ? null : 'chat')} title="الشات">
            <MessageSquare size={17} />
          </CtrlBtn>
          <CtrlBtn on={panel === 'people'} onClick={() => setPanel(panel === 'people' ? null : 'people')} title="الموجودين">
            <Users size={17} />
          </CtrlBtn>
          {isHost && (
            <>
              <CtrlBtn on={panel === 'polls'} onClick={() => setPanel(panel === 'polls' ? null : 'polls')} title="استفتاء">
                <BarChart3 size={17} />
              </CtrlBtn>
              <CtrlBtn on={panel === 'ai'} onClick={() => setPanel(panel === 'ai' ? null : 'ai')} title="المساعد الذكي">
                <Sparkles size={17} />
              </CtrlBtn>
              <CtrlBtn on={false} onClick={hostMuteAll} title="اكتم الكل">
                <MicOff size={17} className="text-red-200" />
              </CtrlBtn>
              <CtrlBtn on={recording} onClick={toggleRecording} title="تسجيل الحصة">
                {recording ? <Square size={16} /> : <Disc size={17} />}
              </CtrlBtn>
            </>
          )}
        </div>
      </footer>

      {/* invite modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" onClick={() => setShowInvite(false)}>
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-ink-800 p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[15px] font-extrabold text-chalk">كود الحصة</h3>
            <p className="mt-1 text-[12px] text-chalk/50">ابعت الكود ده للطلبة، يدخلوا بيه من الرئيسية.</p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <span className="tnum rounded-xl border border-white/15 bg-white/[0.06] px-5 py-3 text-[26px] font-extrabold tracking-[0.25em] text-chalk">
                {info?.join_code || '—'}
              </span>
            </div>
            <button
              className="room-btn mt-4 w-full justify-center !py-2.5"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(info?.join_code || '');
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                } catch (e) {}
              }}
            >
              {copied ? <><Check size={14} /> اتنسخ</> : <><Copy size={14} /> انسخ الكود</>}
            </button>
            <button className="mt-2 w-full text-[12px] font-bold text-chalk/40 hover:text-chalk/70" onClick={() => setShowInvite(false)}>
              قفل
            </button>
          </div>
        </div>
      )}

      {/* reactions */}
      <div className="pointer-events-none fixed bottom-28 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1">
        {floaters.map((f) => (
          <div key={f.id} className="animate-fadeUp rounded-full bg-black/40 px-3 py-1 text-[15px] backdrop-blur">
            <span className="ml-1">{f.e}</span>
            <span className="text-[10px] font-bold text-white/60">{f.n}</span>
          </div>
        ))}
      </div>

      {/* toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 animate-fadeUp">
          <div className={`rounded-xl px-4 py-2.5 text-[12.5px] font-bold shadow-lift ${toast.kind === 'warn' ? 'bg-clay text-white' : 'bg-chalk text-ink'}`}>
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ bits ------------------------------ */
function CtrlBtn({ on, onClick, title, children }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`room-btn !h-11 !w-11 !p-0 ${on ? 'room-btn-on' : ''}`}
      aria-label={title}
    >
      {children}
    </button>
  );
}

function ToolBtn({ active, onClick, title, children }) {
  return (
    <button onClick={onClick} title={title} className={`room-btn !p-1.5 ${active ? 'room-btn-on' : ''}`} aria-label={title}>
      {children}
    </button>
  );
}

function ScreenStage({ participant }) {
  const ref = useRef(null);
  const track = participant?.screenPub?.track;
  const sid = track?.sid;
  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    track.attach(el);
    return () => {
      try {
        track.detach(el);
      } catch (e) {}
    };
  }, [sid]);
  return <video ref={ref} autoPlay playsInline muted={participant?.isLocal} className="h-full w-full object-contain" />;
}

function PollOverlay({ poll, myId, onVote, isHost }) {
  if (!poll) return null;
  const total = Object.keys(poll.votes || {}).length;
  const mine = poll.votes?.[myId];
  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex justify-center">
      <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/15 bg-ink-800/95 p-3 shadow-lift backdrop-blur">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11.5px] font-extrabold text-chalk/60">
            <BarChart3 size={12} /> استفتاء
          </span>
          <span className="tnum text-[10.5px] text-chalk/35">{total} صوت</span>
        </div>
        <p className="mb-2 text-[13.5px] font-bold text-chalk/95">{poll.q}</p>
        <div className="space-y-1.5">
          {poll.options.map((o, i) => {
            const votes = Object.values(poll.votes || {}).filter((v) => v === i).length;
            const pct = total ? Math.round((votes / total) * 100) : 0;
            return (
              <button
                key={i}
                onClick={() => onVote(poll.id, i)}
                className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-right text-[12.5px] transition ${
                  mine === i ? 'border-sage/60 text-white' : 'border-white/12 text-chalk/80 hover:border-white/30'
                }`}
              >
                <span className="absolute inset-y-0 right-0 bg-sage/20 transition-all" style={{ width: `${pct}%` }} />
                <span className="relative flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    {mine === i && <Check size={11} className="text-sage-200" />}
                    {o}
                  </span>
                  <span className="tnum text-[10.5px] text-chalk/45">{pct}%</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function VideoStage({ participants, active, screenSharer, view, board }) {
  const speaking = (p) => active.includes(p.identity) && p.micOn;
  const host = participants.find((p) => p.host);
  // the teacher (or whoever shares the screen) keeps the big area and stays there;
  // students only ever live in the strip at the bottom
  const main = screenSharer || host || participants[0];
  const rest = participants.filter((p) => p !== main);

  if (view === 'grid' && !screenSharer && !board) {
    const count = participants.length;
    const cols = count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4;
    return (
      <div
        className="grid min-h-0 flex-1 gap-2"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' }}
      >
        {participants.map((p) => (
          <div key={p.identity} className={`tile ${speaking(p) ? 'speaking-ring' : ''}`}>
            <div className="flex h-full w-full items-center justify-center">
              <span
                className="flex h-14 w-14 items-center justify-center rounded-full text-[17px] font-bold text-white md:h-16 md:w-16"
                style={{ background: avatarColor(p.name) }}
              >
                {initials(p.name)}
              </span>
            </div>
            <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
              <span className="tile-badge max-w-[70%] truncate">
                {p.host && <Crown size={10} className="text-clay-200" />}
                {p.name}
                {p.isLocal && ' (أنا)'}
              </span>
              <span className="tile-badge">
                {p.micOn ? <Mic size={10} className="text-sage-200" /> : <MicOff size={10} className="text-red-300" />}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className={`tile relative flex-1 ${!board && main && speaking(main) ? 'speaking-ring' : ''}`}>
        {board ? (
          board
        ) : !main ? (
          <div className="flex h-full w-full items-center justify-center text-[13px] text-chalk/40">مستنيين حد يدخل…</div>
        ) : screenSharer ? (
          <ScreenStage participant={main} />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span
              className="flex h-20 w-20 items-center justify-center rounded-full text-[24px] font-bold text-white md:h-24 md:w-24 md:text-[28px]"
              style={{ background: avatarColor(main.name) }}
            >
              {initials(main.name)}
            </span>
          </div>
        )}
        {main && !board && (
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
            <span className="tile-badge max-w-[70%] truncate">
              {screenSharer ? <MonitorUp size={10} className="text-sage-200" /> : null}
              {main.host && <Crown size={10} className="text-clay-200" />}
              {main.name}
              {main.isLocal && ' (أنا)'}
            </span>
            <span className="tile-badge">
              {main.micOn ? <Mic size={10} className="text-sage-200" /> : <MicOff size={10} className="text-red-300" />}
            </span>
          </div>
        )}
        {main && !board && speaking(main) && (
          <span className="absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-sage/90 px-1.5 py-0.5 text-[10px] font-bold text-ink">
            <span className="flex gap-[2px]">
              <i className="h-2 w-[2px] animate-pulse bg-ink" />
              <i className="h-3 w-[2px] animate-pulse bg-ink" style={{ animationDelay: '120ms' }} />
              <i className="h-2 w-[2px] animate-pulse bg-ink" style={{ animationDelay: '240ms' }} />
            </span>
            بيتكلم
          </span>
        )}
      </div>

      {rest.length > 0 && (
        <div className="scroll-thin flex shrink-0 items-stretch gap-1.5 overflow-x-auto pb-1">
          {rest.map((p) => (
            <div
              key={p.identity}
              className={`relative h-[74px] min-w-0 flex-1 basis-0 overflow-hidden rounded-xl border bg-ink-800 ${
                speaking(p) ? 'border-sage ring-2 ring-sage/60' : 'border-white/10'
              }`}
              style={{ maxWidth: rest.length <= 4 ? '25%' : '96px', minWidth: '72px' }}
            >
              <div className="flex h-full w-full items-center justify-center">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  style={{ background: avatarColor(p.name) }}
                >
                  {initials(p.name)}
                </span>
              </div>
              <div className="absolute inset-x-1 bottom-1 flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate rounded bg-black/60 px-1 py-[1px] text-[9px] font-bold text-white/90">
                  {p.name}
                </span>
                {p.micOn ? (
                  <Mic size={11} className={speaking(p) ? 'text-sage-200' : 'text-white/50'} />
                ) : (
                  <MicOff size={11} className="text-red-300/80" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
