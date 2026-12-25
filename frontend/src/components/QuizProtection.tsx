import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';

interface QuizProtectionProps {
  active: boolean;
  participantName: string;
  roomCode: string;
}

/**
 * Browser-level anti-copy & screenshot-deterrent shield for live quiz mode.
 * Note: Web browsers cannot strictly block OS-level hardware screenshots, so this
 * combines copy/selection/drag/print blocking, shortcut interception, clipboard
 * clearing on PrintScreen, blur/visibility hiding, and a dynamic watermark.
 */
export const QuizProtection: React.FC<QuizProtectionProps> = ({
  active,
  participantName,
  roomCode,
}) => {
  const [shieldReason, setShieldReason] = useState<string | null>(null);

  useEffect(() => {
    if (!active) {
      setShieldReason(null);
      return;
    }

    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || target.isContentEditable;
    };

    const flashShield = (reason: string, ms = 2500) => {
      setShieldReason(reason);
      window.setTimeout(() => {
        setShieldReason((prev) => (prev === reason ? null : prev));
      }, ms);
    };

    const onCopyOrCut = (e: ClipboardEvent) => {
      if (isEditable(e.target)) return;
      e.preventDefault();
      e.clipboardData?.setData('text/plain', '');
      flashShield('Copying quiz content is disabled during the match.', 1800);
    };

    const onContextMenu = (e: MouseEvent) => {
      if (isEditable(e.target)) return;
      e.preventDefault();
    };

    const onDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    const onSelectStart = (e: Event) => {
      if (isEditable(e.target)) return;
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // PrintScreen key
      if (key === 'printscreen' || e.code === 'PrintScreen') {
        e.preventDefault();
        navigator.clipboard?.writeText('').catch(() => {});
        flashShield('Screenshots are prohibited during the live quiz!', 3000);
        return;
      }

      // macOS screenshot shortcuts (Cmd+Shift+3/4/5)
      if (e.metaKey && e.shiftKey && ['3', '4', '5'].includes(key)) {
        e.preventDefault();
        flashShield('Screenshots are prohibited during the live quiz!', 3000);
        return;
      }

      // Windows Snipping Tool (Win+Shift+S) or Ctrl+Shift+S
      if (ctrlOrMeta && e.shiftKey && key === 's') {
        e.preventDefault();
        flashShield('Screen capture shortcuts are disabled!', 2500);
        return;
      }

      // Block Save / Print / View Source / DevTools inspect
      if (
        (ctrlOrMeta && ['p', 's', 'u'].includes(key)) ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        key === 'f12'
      ) {
        e.preventDefault();
        flashShield('This action is disabled while the quiz is live.', 2000);
        return;
      }

      // Block Copy / Cut outside inputs
      if (ctrlOrMeta && ['c', 'x'].includes(key) && !isEditable(e.target)) {
        e.preventDefault();
        flashShield('Copying quiz content is disabled.', 1800);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        navigator.clipboard?.writeText('').catch(() => {});
        flashShield('Screenshots are prohibited during the live quiz!', 3000);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        setShieldReason('Quiz hidden while away from this tab. Return to continue!');
      } else {
        setShieldReason(null);
      }
    };

    const onWindowBlur = () => {
      setShieldReason('Screen protected while window is unfocused.');
    };

    const onWindowFocus = () => {
      if (!document.hidden) setShieldReason(null);
    };

    document.addEventListener('copy', onCopyOrCut);
    document.addEventListener('cut', onCopyOrCut);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('dragstart', onDragStart);
    document.addEventListener('selectstart', onSelectStart);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      document.removeEventListener('copy', onCopyOrCut);
      document.removeEventListener('cut', onCopyOrCut);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('dragstart', onDragStart);
      document.removeEventListener('selectstart', onSelectStart);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keyup', onKeyUp, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [active]);

  if (!active) return null;

  return (
    <>
      {/* Subtle diagonal watermark to deter camera / OS screenshots */}
      <div
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden opacity-[0.045] select-none"
        aria-hidden="true"
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-12 -rotate-12 scale-125 h-full w-full place-items-center">
          {Array.from({ length: 12 }).map((_, i) => (
            <span
              key={i}
              className="font-display text-xs sm:text-sm tracking-[0.2em] text-gold whitespace-nowrap"
            >
              {participantName} • {roomCode}
            </span>
          ))}
        </div>
      </div>

      {/* Privacy blur overlay when unfocused / tab switched / screenshot key pressed */}
      {shieldReason && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#091426]/95 backdrop-blur-xl p-6 text-center quiz-print-block"
          onClick={() => setShieldReason(null)}
        >
          <div className="parchment-card rounded-2xl max-w-sm w-full p-6 text-dark-brown">
            <ShieldAlert className="w-10 h-10 text-[#8B151B] mx-auto mb-2" />
            <h2 className="font-display text-xl font-bold text-[#8B151B]">Screen Protected</h2>
            <p className="font-body text-base text-dark-brown/90 mt-2">{shieldReason}</p>
            <p className="font-ui text-[11px] text-dark-brown/65 mt-3">
              Tap anywhere or refocus this window to resume viewing the question.
            </p>
          </div>
        </div>
      )}
    </>
  );
};
