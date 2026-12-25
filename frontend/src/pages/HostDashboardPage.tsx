import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckSquare,
  Download,
  Lock,
  LogOut,
  MonitorPlay,
  Play,
  Plus,
  QrCode,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { apiFetch, getApiUrl } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { BrandCrest } from '../components/BrandCrest';

export const HostDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { admin, adminToken, setAdmin } = useAuthStore();

  const [events, setEvents] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [eventDetail, setEventDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create event form
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [newTitle, setNewTitle] = useState('GDGoC LDCE — Winter Quiz');
  const [newMode, setNewMode] = useState<'HOUSE' | 'INDIVIDUAL'>('HOUSE');

  // Add question form (supports all 6 creative question types + image upload)
  const [showAddQ, setShowAddQ] = useState(false);
  const [qType, setQType] = useState<'SINGLE_CHOICE' | 'MULTIPLE_SELECT' | 'TRUE_FALSE' | 'IMAGE' | 'CODE' | 'TEXT'>('SINGLE_CHOICE');
  const [qAnswerMode, setQAnswerMode] = useState<'MCQ' | 'TEXT'>('MCQ');
  const [qPrompt, setQPrompt] = useState('');
  const [qCodeSnippet, setQCodeSnippet] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qUploading, setQUploading] = useState(false);
  const [qCorrectText, setQCorrectText] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrectSet, setQCorrectSet] = useState<string[]>(['A']);
  const [qCategory, setQCategory] = useState('General');
  const [qDifficulty, setQDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [qTimer, setQTimer] = useState(45);
  const [qMaxMarks, setQMaxMarks] = useState(100);
  const [qExplanation, setQExplanation] = useState('');

  // Import CSV modal
  const [showImportCsv, setShowImportCsv] = useState(false);
  const [csvText, setCsvText] = useState(
    'prompt,optionA,optionB,optionC,optionD,correctLabel,category,difficulty,timerSeconds,explanation\n"Which house values courage?",Gryffindor,Slytherin,Hufflepuff,Ravenclaw,A,Harry Potter,EASY,30,"Godric Gryffindor prized bravery."',
  );

  // QR modal
  const [qrData, setQrData] = useState<{ roomCode: string; joinUrl: string; qrDataUrl: string } | null>(null);

  const loadEvents = async () => {
    try {
      const res = await apiFetch('/api/events', { token: adminToken });
      setEvents(res.events || []);
      if (res.events?.length && !selectedEventId) {
        setSelectedEventId(res.events[0].id);
      }
    } catch (err: any) {
      if (err?.status === 401) {
        setAdmin(null, null);
        navigate('/host/login');
      } else {
        setError(err?.message || 'Failed to load events.');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id: string) => {
    if (!id) return;
    try {
      const res = await apiFetch(`/api/events/${id}`, { token: adminToken });
      setEventDetail(res.event);
    } catch (err: any) {
      setError(err?.message || 'Could not load event details.');
    }
  };

  useEffect(() => {
    if (!admin && !adminToken) {
      navigate('/host/login', { replace: true });
      return;
    }
    loadEvents();
  }, []);

  useEffect(() => {
    if (selectedEventId) loadDetail(selectedEventId);
  }, [selectedEventId]);

  const flash = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(null), 4000);
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/events', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ title: newTitle, mode: newMode }),
      });
      setShowCreateEvent(false);
      await loadEvents();
      setSelectedEventId(res.event.id);
      flash(`Created event with room code ${res.event.room.code}!`);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleToggleLock = async () => {
    if (!eventDetail) return;
    const nextOpen = !eventDetail.registrationOpen;
    try {
      await apiFetch(`/api/events/${eventDetail.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ registrationOpen: nextOpen, isLocked: !nextOpen }),
      });
      await loadDetail(eventDetail.id);
      flash(nextOpen ? 'Registration reopened.' : 'Registration locked.');
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleQuickSelect = async (count: number) => {
    if (!eventDetail) return;
    try {
      const res = await apiFetch(`/api/questions/event/${eventDetail.id}/select-count`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ count }),
      });
      await loadDetail(eventDetail.id);
      flash(`Selected ${res.selectedCount} questions for this championship.`);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleToggleQuestionSelected = async (qId: string, current: boolean) => {
    try {
      await apiFetch(`/api/questions/${qId}`, {
        method: 'PUT',
        token: adminToken,
        body: JSON.stringify({ isSelected: !current }),
      });
      await loadDetail(eventDetail.id);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (!window.confirm('Delete this question?')) return;
    try {
      await apiFetch(`/api/questions/${qId}`, { method: 'DELETE', token: adminToken });
      await loadDetail(eventDetail.id);
      flash('Question deleted.');
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const toggleCorrectLabel = (label: string) => {
    if (qType === 'MULTIPLE_SELECT') {
      setQCorrectSet((prev) =>
        prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label],
      );
    } else {
      setQCorrectSet([label]);
    }
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('Image must be smaller than 8 MB.');
      return;
    }
    setQUploading(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch('/api/uploads/image', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ dataUrl }),
      });
      setQImageUrl(res.imageUrl);
      flash('Image uploaded! Participants will see it live.');
    } catch (err: any) {
      setError(err?.message || 'Image upload failed.');
    } finally {
      setQUploading(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventDetail) return;

    const usesTextAnswer = qType === 'TEXT' || (qType === 'IMAGE' && qAnswerMode === 'TEXT');
    if (qType === 'IMAGE' && !qImageUrl.trim()) {
      setError('Please upload an image or paste an image URL first.');
      return;
    }
    if (usesTextAnswer && !qCorrectText.trim()) {
      setError('Please enter the expected correct answer text.');
      return;
    }

    const options = usesTextAnswer
      ? []
      : qType === 'TRUE_FALSE'
        ? [
            { label: 'A', text: 'True', isCorrect: qCorrectSet.includes('A') },
            { label: 'B', text: 'False', isCorrect: qCorrectSet.includes('B') },
          ]
        : [
            { label: 'A', text: qOptA, isCorrect: qCorrectSet.includes('A') },
            { label: 'B', text: qOptB, isCorrect: qCorrectSet.includes('B') },
            { label: 'C', text: qOptC, isCorrect: qCorrectSet.includes('C') },
            { label: 'D', text: qOptD, isCorrect: qCorrectSet.includes('D') },
          ].filter((o) => o.text.trim());

    if (!usesTextAnswer && !options.some((o) => o.isCorrect)) {
      setError('Please mark at least one correct option.');
      return;
    }

    try {
      await apiFetch(`/api/questions/event/${eventDetail.id}`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          type: qType,
          prompt: qPrompt,
          codeSnippet: qType === 'CODE' ? qCodeSnippet || null : null,
          imageUrl: qType === 'IMAGE' ? qImageUrl.trim() || null : null,
          correctAnswerText: usesTextAnswer ? qCorrectText.trim() : null,
          category: qCategory,
          difficulty: qDifficulty,
          timerSeconds: Number(qTimer),
          maxMarks: Number(qMaxMarks),
          explanation: qExplanation,
          options,
        }),
      });
      setShowAddQ(false);
      setQPrompt('');
      setQCodeSnippet('');
      setQImageUrl('');
      setQCorrectText('');
      setQOptA('');
      setQOptB('');
      setQOptC('');
      setQOptD('');
      setQCorrectSet(['A']);
      setQExplanation('');
      await loadDetail(eventDetail.id);
      flash('New creative question added!');
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleImportCsv = async () => {
    if (!eventDetail) return;
    try {
      const res = await apiFetch(`/api/questions/event/${eventDetail.id}/import-csv`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ csv: csvText }),
      });
      setShowImportCsv(false);
      await loadDetail(eventDetail.id);
      flash(`Imported ${res.imported} questions from CSV!`);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleShowQr = async () => {
    if (!eventDetail) return;
    try {
      const res = await apiFetch(
        `/api/events/${eventDetail.id}/qr?origin=${encodeURIComponent(window.location.origin)}`,
        { token: adminToken },
      );
      setQrData(res);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAdmin(null, null);
    navigate('/host/login');
  };

  const selectedCount = eventDetail?.questions?.filter((q: any) => q.isSelected).length ?? 0;

  return (
    <div className="parchment-bg min-h-screen px-4 py-6">
      <div className="max-w-7xl mx-auto">
        {/* Top Bar */}
        <header className="parchment-card rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <BrandCrest size="sm" />
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-burgundy leading-tight">
                Host Command Dashboard
              </h1>
              <p className="font-ui text-xs text-dark-brown/75">
                Signed in as <strong>{admin?.name || admin?.email}</strong>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowCreateEvent(true)}
              className="wax-seal-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-ui text-xs font-semibold"
            >
              <Plus className="w-4 h-4 text-gold" />
              New Event
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-burgundy/40 bg-cream text-burgundy font-ui text-xs font-semibold hover:bg-parchment-light"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </header>

        {message && (
          <div className="mb-4 rounded-xl bg-forest text-cream px-4 py-2.5 text-sm font-ui border border-gold">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-xl bg-burgundy/15 border border-burgundy text-burgundy px-4 py-2.5 text-sm font-ui flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold">×</button>
          </div>
        )}

        {loading ? (
          <p className="text-center font-serif italic text-xl py-16">Loading events...</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Event Selector Sidebar */}
            <aside className="space-y-3">
              <h2 className="font-display text-sm uppercase tracking-wider font-bold text-burgundy">
                Your Events
              </h2>
              {events.map((ev) => (
                <button
                  key={ev.id}
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`w-full text-left parchment-card rounded-xl p-4 transition ${
                    selectedEventId === ev.id ? 'ring-2 ring-burgundy bg-cream' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <p className="font-display font-bold text-sm text-burgundy leading-snug">{ev.title}</p>
                  <div className="flex items-center justify-between text-xs font-ui text-dark-brown/75 mt-2">
                    <span className="font-bold tracking-wider">{ev.room?.code}</span>
                    <span>{ev.status}</span>
                  </div>
                  <p className="text-[11px] font-ui text-dark-brown/60 mt-1">
                    {ev._count?.participants ?? 0} players • {ev._count?.questions ?? 0} questions
                  </p>
                </button>
              ))}
            </aside>

            {/* Main Event Manager */}
            <section className="lg:col-span-3 space-y-5">
              {eventDetail ? (
                <>
                  <div className="parchment-card rounded-2xl p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <span className="font-ui text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gold/25 border border-gold text-dark-brown">
                          {eventDetail.mode} MODE • {eventDetail.status}
                        </span>
                        <h2 className="font-display text-2xl font-bold text-burgundy mt-2">
                          {eventDetail.title}
                        </h2>
                        <p className="font-ui text-sm text-dark-brown/80 mt-1">
                          Room Code:{' '}
                          <strong className="tracking-widest text-burgundy text-lg">
                            {eventDetail.room?.code}
                          </strong>{' '}
                          • {eventDetail.participants?.length ?? 0} participants • {selectedCount}/
                          {eventDetail.questions?.length ?? 0} questions active
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Link
                          to={`/host/${eventDetail.room?.code}`}
                          className="wax-seal-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-display font-bold text-xs"
                        >
                          <Play className="w-4 h-4 text-gold" />
                          Open Live Controls
                        </Link>
                        <Link
                          to={`/display/${eventDetail.room?.code}`}
                          target="_blank"
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-midnight text-cream border border-gold font-ui text-xs font-semibold"
                        >
                          <MonitorPlay className="w-4 h-4 text-gold" />
                          Projector View
                        </Link>
                      </div>
                    </div>

                    {/* Quick Action Bar */}
                    <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-gold/50 font-ui text-xs">
                      <button
                        onClick={handleShowQr}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cream border border-gold text-dark-brown font-semibold hover:bg-parchment-light"
                      >
                        <QrCode className="w-4 h-4 text-burgundy" />
                        Participation QR
                      </button>
                      <button
                        onClick={handleToggleLock}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cream border border-gold text-dark-brown font-semibold hover:bg-parchment-light"
                      >
                        {eventDetail.registrationOpen ? (
                          <>
                            <Lock className="w-4 h-4 text-burgundy" /> Lock Registration
                          </>
                        ) : (
                          <>
                            <Unlock className="w-4 h-4 text-forest" /> Reopen Registration
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => handleQuickSelect(10)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cream border border-gold text-dark-brown font-semibold hover:bg-parchment-light"
                      >
                        <CheckSquare className="w-4 h-4 text-burgundy" /> Select 10 Qs
                      </button>
                      <button
                        onClick={() => handleQuickSelect(30)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cream border border-gold text-dark-brown font-semibold hover:bg-parchment-light"
                      >
                        <CheckSquare className="w-4 h-4 text-forest" /> Select All 30
                      </button>
                      <button
                        onClick={() => setShowAddQ(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cream border border-gold text-dark-brown font-semibold hover:bg-parchment-light"
                      >
                        <Plus className="w-4 h-4 text-burgundy" /> Add Question
                      </button>
                      <button
                        onClick={() => setShowImportCsv(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cream border border-gold text-dark-brown font-semibold hover:bg-parchment-light"
                      >
                        <Upload className="w-4 h-4 text-burgundy" /> Import CSV
                      </button>
                      <a
                        href={getApiUrl(`/api/export/event/${eventDetail.id}/csv`)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-forest text-cream border border-gold font-semibold"
                      >
                        <Download className="w-4 h-4 text-gold" /> Export Results CSV
                      </a>
                    </div>
                  </div>

                  {/* Question Bank */}
                  <div className="parchment-card rounded-2xl overflow-hidden">
                    <div className="bg-burgundy text-cream px-5 py-3 flex items-center justify-between">
                      <h3 className="font-display font-bold text-base">Question Bank</h3>
                      <span className="font-ui text-xs text-gold">{selectedCount} active</span>
                    </div>
                    <div className="divide-y divide-gold/40 max-h-[520px] overflow-y-auto">
                      {(eventDetail.questions || []).map((q: any, i: number) => (
                        <div key={q.id} className="px-5 py-3.5 flex items-start justify-between gap-3 bg-cream/50">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={q.isSelected}
                              onChange={() => handleToggleQuestionSelected(q.id, q.isSelected)}
                              className="mt-1.5 w-4 h-4 accent-burgundy"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {q.imageUrl && (
                                  <img
                                    src={getApiUrl(q.imageUrl)}
                                    alt="Preview"
                                    className="w-12 h-9 object-cover rounded border border-gold shrink-0"
                                  />
                                )}
                                <p className="font-body font-semibold text-base text-dark-brown">
                                  {i + 1}. {q.prompt}
                                </p>
                              </div>
                              <p className="font-ui text-xs text-dark-brown/65 mt-0.5">
                                {q.type === 'IMAGE'
                                  ? 'IMAGE & GUESS'
                                  : q.type === 'CODE'
                                    ? 'CODE SNIPPET'
                                    : q.type === 'MULTIPLE_SELECT'
                                      ? 'MULTI-SELECT'
                                      : q.type === 'TRUE_FALSE'
                                        ? 'TRUE / FALSE'
                                        : q.type === 'TEXT'
                                          ? 'TEXT RIDDLE'
                                          : 'MCQ'}{' '}
                                • {q.category} • {q.difficulty} • {q.timerSeconds}s • {q.maxMarks} pts
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => handleDeleteQuestion(q.id)}
                            className="p-1.5 text-burgundy/70 hover:text-burgundy"
                            title="Delete question"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="parchment-card rounded-2xl p-10 text-center">
                  <p className="font-serif italic text-lg">Create or select an event to begin.</p>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Create Event Modal */}
      {showCreateEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={handleCreateEvent} className="parchment-card rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-burgundy">Create New Championship</h3>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-cream border border-gold font-body text-base"
              required
            />
            <select
              value={newMode}
              onChange={(e) => setNewMode(e.target.value as 'HOUSE' | 'INDIVIDUAL')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-cream border border-gold font-ui text-sm"
            >
              <option value="HOUSE">House Championship (4 balanced houses)</option>
              <option value="INDIVIDUAL">Individual Quiz</option>
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreateEvent(false)} className="px-4 py-2 rounded-lg font-ui text-sm">
                Cancel
              </button>
              <button type="submit" className="wax-seal-btn px-5 py-2 rounded-full font-display text-sm font-bold">
                Create Event
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Creative Add Question Modal */}
      {showAddQ && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <form
            onSubmit={handleAddQuestion}
            className="parchment-card rounded-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <h3 className="font-display text-xl font-bold text-burgundy">Add Creative Question</h3>

            {/* Question Type Picker */}
            <div>
              <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1.5">
                Question Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-ui text-xs">
                {[
                  { id: 'SINGLE_CHOICE', label: 'Single Choice' },
                  { id: 'MULTIPLE_SELECT', label: 'Multi-Select' },
                  { id: 'TRUE_FALSE', label: 'True / False' },
                  { id: 'IMAGE', label: 'Image & Guess' },
                  { id: 'CODE', label: 'Code Snippet' },
                  { id: 'TEXT', label: 'Text Riddle' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setQType(t.id as any);
                      if (t.id === 'TRUE_FALSE') setQCorrectSet(['A']);
                      else if (t.id !== 'MULTIPLE_SELECT' && qCorrectSet.length > 1) {
                        setQCorrectSet([qCorrectSet[0]]);
                      }
                    }}
                    className={`px-3 py-2 rounded-xl border-2 font-semibold transition ${
                      qType === t.id
                        ? 'bg-burgundy text-cream border-gold shadow'
                        : 'bg-cream text-dark-brown border-gold/60 hover:border-burgundy'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prompt */}
            <div>
              <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                Question Prompt
              </label>
              <textarea
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                placeholder={
                  qType === 'IMAGE'
                    ? 'e.g., Guess this Hogwarts character / tech logo / movie scene!'
                    : qType === 'TEXT'
                      ? 'e.g., Riddle: I speak without a mouth...'
                      : 'Enter your question prompt...'
                }
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-cream border border-gold font-body text-base"
                required
              />
            </div>

            {/* Image Upload Section */}
            {qType === 'IMAGE' && (
              <div className="rounded-xl border-2 border-dashed border-burgundy/40 bg-cream/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-burgundy text-cream font-ui text-xs font-bold cursor-pointer hover:brightness-110">
                    <Upload className="w-4 h-4 text-gold" />
                    {qUploading ? 'Uploading...' : 'Upload Image (PNG/JPG/WebP)'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleImageFileSelect}
                      className="hidden"
                      disabled={qUploading}
                    />
                  </label>
                  <div className="flex gap-1.5 font-ui text-xs">
                    <button
                      type="button"
                      onClick={() => setQAnswerMode('MCQ')}
                      className={`px-3 py-1 rounded-full border font-semibold ${
                        qAnswerMode === 'MCQ'
                          ? 'bg-forest text-cream border-gold'
                          : 'bg-cream text-dark-brown border-gold'
                      }`}
                    >
                      MCQ Guess
                    </button>
                    <button
                      type="button"
                      onClick={() => setQAnswerMode('TEXT')}
                      className={`px-3 py-1 rounded-full border font-semibold ${
                        qAnswerMode === 'TEXT'
                          ? 'bg-forest text-cream border-gold'
                          : 'bg-cream text-dark-brown border-gold'
                      }`}
                    >
                      Type to Guess
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={qImageUrl}
                  onChange={(e) => setQImageUrl(e.target.value)}
                  placeholder="...or paste an image URL"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-gold text-xs font-ui"
                />
                {qImageUrl && (
                  <div className="flex justify-center">
                    <img
                      src={qImageUrl.startsWith('/api/') ? getApiUrl(qImageUrl) : qImageUrl}
                      alt="Uploaded preview"
                      className="max-h-44 rounded-xl border-2 border-gold shadow-md object-contain"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Code Snippet Box */}
            {qType === 'CODE' && (
              <div>
                <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                  Code Snippet
                </label>
                <textarea
                  value={qCodeSnippet}
                  onChange={(e) => setQCodeSnippet(e.target.value)}
                  placeholder="Paste code snippet here..."
                  rows={4}
                  className="w-full px-3 py-2 rounded-xl bg-[#091426] text-cream font-mono text-xs border border-gold"
                  required
                />
              </div>
            )}

            {/* Answer Area based on type */}
            {qType === 'TEXT' || (qType === 'IMAGE' && qAnswerMode === 'TEXT') ? (
              <div>
                <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                  Expected Correct Answer (case-insensitive)
                </label>
                <input
                  type="text"
                  value={qCorrectText}
                  onChange={(e) => setQCorrectText(e.target.value)}
                  placeholder="e.g., Dumbledore"
                  className="w-full px-3 py-2.5 rounded-xl bg-cream border border-gold font-body text-base"
                  required
                />
              </div>
            ) : qType === 'TRUE_FALSE' ? (
              <div className="grid grid-cols-2 gap-3 font-ui text-sm">
                {[
                  { label: 'A', text: 'True' },
                  { label: 'B', text: 'False' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setQCorrectSet([opt.label])}
                    className={`py-3 rounded-xl border-2 font-bold transition ${
                      qCorrectSet.includes(opt.label)
                        ? 'bg-forest text-cream border-gold'
                        : 'bg-cream text-dark-brown border-gold/60'
                    }`}
                  >
                    {opt.text} {qCorrectSet.includes(opt.label) ? '✓ Correct' : ''}
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="font-ui text-[11px] text-dark-brown/75">
                  {qType === 'MULTIPLE_SELECT'
                    ? 'Check ALL correct answers:'
                    : 'Click the letter badge to mark the correct answer:'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { label: 'A', val: qOptA, set: setQOptA, req: true },
                    { label: 'B', val: qOptB, set: setQOptB, req: true },
                    { label: 'C', val: qOptC, set: setQOptC, req: false },
                    { label: 'D', val: qOptD, set: setQOptD, req: false },
                  ].map((o) => {
                    const isRight = qCorrectSet.includes(o.label);
                    return (
                      <div key={o.label} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCorrectLabel(o.label)}
                          title="Mark as correct"
                          className={`w-9 h-9 rounded-full font-display font-bold text-sm shrink-0 border-2 transition ${
                            isRight
                              ? 'bg-forest text-cream border-gold'
                              : 'bg-cream text-dark-brown border-gold/60'
                          }`}
                        >
                          {o.label}
                        </button>
                        <input
                          value={o.val}
                          onChange={(e) => o.set(e.target.value)}
                          placeholder={`Option ${o.label}${isRight ? ' (Correct)' : ''}`}
                          className={`flex-1 px-3 py-2 rounded-lg bg-cream border text-sm ${
                            isRight ? 'border-forest ring-1 ring-forest' : 'border-gold'
                          }`}
                          required={o.req}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-ui text-xs">
              <div>
                <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                  Category
                </label>
                <input
                  value={qCategory}
                  onChange={(e) => setQCategory(e.target.value)}
                  placeholder="e.g., Harry Potter"
                  className="w-full px-2.5 py-2 rounded-lg bg-cream border border-gold"
                />
              </div>
              <div>
                <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                  Difficulty
                </label>
                <select
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value as any)}
                  className="w-full px-2 py-2 rounded-lg bg-cream border border-gold"
                >
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>
              <div>
                <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                  Timer (seconds)
                </label>
                <input
                  type="number"
                  value={qTimer}
                  onChange={(e) => setQTimer(Number(e.target.value))}
                  min={5}
                  max={180}
                  className="w-full px-2.5 py-2 rounded-lg bg-cream border border-gold"
                />
              </div>
              <div>
                <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                  Max Points
                </label>
                <input
                  type="number"
                  value={qMaxMarks}
                  onChange={(e) => setQMaxMarks(Number(e.target.value))}
                  min={10}
                  max={1000}
                  className="w-full px-2.5 py-2 rounded-lg bg-cream border border-gold"
                />
              </div>
            </div>

            <div>
              <label className="block font-ui text-[11px] font-bold uppercase tracking-wider text-dark-brown mb-1">
                Explanation (shown when answer is revealed, optional)
              </label>
              <input
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                placeholder="e.g., Dumbledore returned James Potter's Invisibility Cloak."
                className="w-full px-3 py-2 rounded-lg bg-cream border border-gold text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddQ(false)} className="px-4 py-2 font-ui text-sm">
                Cancel
              </button>
              <button
                type="submit"
                disabled={qUploading}
                className="wax-seal-btn px-6 py-2.5 rounded-full font-display text-sm font-bold disabled:opacity-60"
              >
                Save Question
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import CSV Modal */}
      {showImportCsv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="parchment-card rounded-2xl max-w-2xl w-full p-6 space-y-3">
            <h3 className="font-display text-xl font-bold text-burgundy">Import Questions from CSV</h3>
            <p className="font-ui text-xs text-dark-brown/75">
              Format: prompt,optionA,optionB,optionC,optionD,correctLabel,category,difficulty,timerSeconds,explanation
            </p>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={8}
              className="w-full p-3 rounded-xl bg-cream border border-gold font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowImportCsv(false)} className="px-4 py-2 font-ui text-sm">Cancel</button>
              <button onClick={handleImportCsv} className="wax-seal-btn px-5 py-2 rounded-full font-display text-sm font-bold">
                Import CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setQrData(null)}>
          <div className="parchment-card rounded-2xl max-w-sm w-full p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-xl font-bold text-burgundy mb-2">Join Room {qrData.roomCode}</h3>
            <img src={qrData.qrDataUrl} alt="Room QR Code" className="mx-auto rounded-xl border-2 border-gold shadow-md" />
            <p className="font-ui text-xs text-dark-brown/75 mt-3 break-all">{qrData.joinUrl}</p>
            <button onClick={() => setQrData(null)} className="wax-seal-btn mt-4 px-6 py-2 rounded-full font-display text-sm font-bold">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
