import React from 'react';
import { Image as ImageIcon, Upload, X } from 'lucide-react';
import { SamplePhoto } from '../types/editor';
import { SAMPLE_PHOTOS } from '../data/presets';

interface SampleModalProps {
  open: boolean;
  onClose: () => void;
  activeSampleId: string | null;
  onSelectSample: (sample: SamplePhoto) => void;
  onTriggerUpload: () => void;
}

export const SampleModal: React.FC<SampleModalProps> = ({
  open,
  onClose,
  activeSampleId,
  onSelectSample,
  onTriggerUpload,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-gallery-title"
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] rounded-xl bg-[#141416] border border-[#2A2A31] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#232328] flex items-center justify-between shrink-0">
          <div>
            <h2 id="sample-gallery-title" className="font-display text-base font-semibold text-[#F4F4F5]">
              Open a Photograph
            </h2>
            <p className="text-xs text-[#8C8C96] mt-0.5">
              Choose a studio sample or upload an image from your device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gallery"
            className="p-1.5 rounded-md text-[#9A9AA3] hover:text-[#F4F4F5] hover:bg-[#232328] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto studio-scroll space-y-6">
          <button
            type="button"
            onClick={() => {
              onClose();
              onTriggerUpload();
            }}
            className="w-full flex items-center justify-center gap-3 py-5 px-4 rounded-xl border border-dashed border-[#3F3F46] hover:border-[#F2B705] bg-[#0F0F11] hover:bg-[#191712] transition-colors group"
          >
            <Upload className="w-5 h-5 text-[#F2B705]" />
            <div className="text-left">
              <span className="block text-sm font-medium text-[#F4F4F5]">
                Upload from your device
              </span>
              <span className="block text-xs text-[#8C8C96]">
                JPG, PNG, WebP, or AVIF — processed locally in your browser
              </span>
            </div>
          </button>

          <div>
            <h3 className="text-xs font-medium text-[#A1A1AA] mb-3">Studio Samples</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {SAMPLE_PHOTOS.map((sample) => {
                const isActive = activeSampleId === sample.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      onSelectSample(sample);
                      onClose();
                    }}
                    className={`group text-left rounded-lg overflow-hidden border transition-all ${
                      isActive
                        ? 'border-[#F2B705] ring-1 ring-[#F2B705]/40'
                        : 'border-[#27272C] hover:border-[#52525B]'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full bg-[#1C1C20] overflow-hidden flex items-center justify-center">
                      <ImageIcon className="w-6 h-6 text-[#3F3F46] absolute" aria-hidden="true" />
                      <img
                        src={sample.src}
                        alt={sample.title}
                        referrerPolicy="no-referrer"
                        className="relative w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                    <div className="px-3 py-2.5 bg-[#0F0F11]">
                      <div className="text-xs font-medium text-[#F4F4F5] truncate">
                        {sample.title}
                      </div>
                      <div className="text-[11px] text-[#8C8C96] truncate mt-0.5">
                        {sample.category} · {sample.meta}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
