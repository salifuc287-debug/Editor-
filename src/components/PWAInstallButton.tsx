import React, { useState } from 'react';
import { Download, MonitorDown, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Install PhotoStudio for offline use"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2C2C33] bg-[#17171B] hover:border-[#F2B705] hover:text-[#F2B705] text-xs font-medium text-[#D4D4D8] transition-colors whitespace-nowrap shrink-0"
      >
        <MonitorDown className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Install PhotoStudio on iPhone or iPad"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2C2C33] bg-[#17171B] hover:border-[#F2B705] hover:text-[#F2B705] text-xs font-medium text-[#D4D4D8] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div
              className="w-full max-w-sm rounded-xl bg-[#141416] border border-[#2A2A31] p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 id="ios-install-title" className="font-display text-base font-semibold text-[#F4F4F5]">
                  Install PhotoStudio
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="p-1 rounded text-[#9A9AA3] hover:text-[#F4F4F5]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[#D4D4D8] leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs text-[#F2B705] pt-0.5">1.</span>
                  <span>
                    Tap the <Share className="inline w-3.5 h-3.5 mx-0.5 text-[#F4F4F5]" />{' '}
                    <strong className="font-medium text-[#F4F4F5]">Share</strong> button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs text-[#F2B705] pt-0.5">2.</span>
                  <span>
                    Scroll down and select{' '}
                    <strong className="font-medium text-[#F4F4F5]">Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full py-2 rounded-lg bg-[#F2B705] text-[#0C0C0D] text-xs font-semibold hover:bg-[#F7C734] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 left-4 z-40 inline-flex items-center gap-2 rounded-lg bg-[#1A1812] border border-[#F2B705]/50 px-3 py-1.5 text-xs font-medium text-[#F4F4F5] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F2B705]" />
      <span>Offline mode — editing continues locally</span>
    </div>
  );
};
