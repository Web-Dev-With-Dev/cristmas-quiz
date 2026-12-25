import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { getSocket } from '../lib/socket';
import { useRoomStore } from '../store/useRoomStore';
import { HouseInfo } from '../types';

const QUICK_EMOJIS = ['🔥', '🎄', '⚡', '❤️', '😂'];

interface HouseChatProps {
  roomCode: string;
  myParticipantId?: string;
  myHouse?: HouseInfo | null;
  onCloseMobile?: () => void;
}

export const HouseChatPanel: React.FC<HouseChatProps> = ({
  roomCode,
  myParticipantId,
  myHouse,
  onCloseMobile,
}) => {
  const { chatMessages, typingUsers, houseDistribution, clearUnreadChat } = useRoomStore();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    clearUnreadChat();
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const myHouseLive = houseDistribution.find((h) => h.slug === myHouse?.slug);
  const onlineCount =
    myHouseLive?.onlineCount ?? myHouseLive?.members?.filter((m) => m.isConnected).length ?? 0;

  const handleTyping = (val: string) => {
    setText(val);
    const socket = getSocket();
    socket.emit('chat:typing', { roomCode, isTyping: val.trim().length > 0 });
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      socket.emit('chat:typing', { roomCode, isTyping: false });
    }, 1800);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    getSocket().emit('chat:send', { roomCode, content }, () => {
      setSending(false);
      setText('');
      getSocket().emit('chat:typing', { roomCode, isTyping: false });
    });
  };

  const handleReact = (messageId: string, emoji: string) => {
    getSocket().emit('chat:react', { roomCode, messageId, emoji });
  };

  const typingNames = Object.entries(typingUsers)
    .filter(([id]) => id !== myParticipantId)
    .map(([, name]) => name);

  return (
    <div className="winter-glass-card rounded-2xl flex flex-col h-full min-h-0 overflow-hidden text-snow">
      {/* Header */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 border-b border-gold/40 shrink-0"
        style={{ backgroundColor: myHouse?.primaryColor || '#5C1017' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageSquare className="w-4 h-4 text-gold shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-cream truncate leading-tight">
              {myHouse?.name || 'House'} Common Room
            </h3>
            <p className="font-ui text-[10px] text-cream/85 flex items-center gap-1.5 mt-0.5 truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 inline-block" />
              <span>{onlineCount} online • Private house chat</span>
            </p>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-full hover:bg-black/25 text-cream shrink-0 transition"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-2.5">
        {chatMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center px-4">
            <p className="text-center font-serif italic text-sm text-cream/65">
              No whispers yet... strategize with your housemates!
            </p>
          </div>
        ) : (
          chatMessages.map((msg) => {
            const isMine = msg.participantId === myParticipantId;
            const time = new Date(msg.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-1.5 mb-0.5 px-1 max-w-full">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      msg.senderOnline ? 'bg-emerald-400' : 'bg-slate-400'
                    }`}
                  />
                  <span className="font-ui text-[11px] font-semibold text-gold truncate">
                    {msg.senderName}
                  </span>
                  <span className="font-ui text-[10px] text-cream/55 shrink-0">{time}</span>
                </div>
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm font-body break-words shadow leading-snug ${
                    isMine
                      ? 'bg-[#8B151B] text-cream border border-gold/60 rounded-tr-sm'
                      : 'bg-white/10 text-cream border border-white/15 rounded-tl-sm'
                  }`}
                >
                  {msg.content}
                </div>
                {/* Reactions bar */}
                <div className="flex flex-wrap items-center gap-1 mt-1 px-1">
                  {Object.entries(msg.reactions || {}).map(([emoji, users]) => (
                    <button
                      type="button"
                      key={emoji}
                      onClick={() => handleReact(msg.id, emoji)}
                      className={`text-[11px] px-1.5 py-0.5 rounded-full border transition leading-none ${
                        myParticipantId && users.includes(myParticipantId)
                          ? 'bg-gold/30 border-gold text-cream'
                          : 'bg-white/5 border-white/20 text-cream/80'
                      }`}
                    >
                      {emoji} {users.length}
                    </button>
                  ))}
                  <div className="flex items-center gap-0.5 opacity-60 hover:opacity-100 transition">
                    {QUICK_EMOJIS.slice(0, 3).map((em) => (
                      <button
                        type="button"
                        key={em}
                        onClick={() => handleReact(msg.id, em)}
                        className="text-[11px] hover:scale-125 transition px-0.5 leading-none"
                        title={`React ${em}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Typing indicator */}
      {typingNames.length > 0 && (
        <div className="px-3 py-1 text-[11px] font-ui italic text-gold/90 bg-black/25 shrink-0 truncate">
          {typingNames.slice(0, 2).join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={handleSend}
        className="p-2.5 border-t border-gold/30 flex items-center gap-2 bg-black/25 shrink-0"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => handleTyping(e.target.value)}
          maxLength={500}
          placeholder="Message your house..."
          className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-white/10 border border-gold/40 text-cream placeholder:text-cream/45 text-sm font-ui focus:outline-none focus:border-gold"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="shrink-0 p-2.5 rounded-xl bg-gold text-[#091426] hover:brightness-110 disabled:opacity-50 transition"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

/** Floating mobile chat drawer */
export const FloatingMobileChat: React.FC<{
  roomCode: string;
  myParticipantId?: string;
  myHouse?: HouseInfo | null;
}> = ({ roomCode, myParticipantId, myHouse }) => {
  const [open, setOpen] = useState(false);
  const { unreadChatCount, clearUnreadChat } = useRoomStore();

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) clearUnreadChat();
  };

  return (
    <div className="lg:hidden">
      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-3 bottom-20 z-50 h-[64dvh] max-h-[500px] min-h-[280px]">
            <HouseChatPanel
              roomCode={roomCode}
              myParticipantId={myParticipantId}
              myHouse={myHouse}
              onCloseMobile={() => setOpen(false)}
            />
          </div>
        </>
      )}
      <button
        type="button"
        onClick={toggle}
        className="fixed bottom-4 right-4 z-50 wax-seal-btn px-4 py-3 rounded-full flex items-center gap-2 font-ui text-sm font-bold shadow-2xl"
      >
        <MessageSquare className="w-4 h-4 text-gold shrink-0" />
        <span>{open ? 'Close Chat' : 'House Chat'}</span>
        {unreadChatCount > 0 && !open && (
          <span className="ml-0.5 px-2 py-0.5 rounded-full bg-gold text-[#091426] text-xs font-extrabold leading-none">
            {unreadChatCount}
          </span>
        )}
      </button>
    </div>
  );
};
