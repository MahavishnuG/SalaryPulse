import React, { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { fileToAvatar } from '../utils/photo';

interface AvatarPickerProps {
  photo?: string;
  name?: string;
  size?: 'md' | 'lg';
  onChange: (photo: string | undefined) => void;
  idPrefix?: string;
}

/** Round profile photo with a camera badge; tap to pick from the gallery or camera. */
export const AvatarPicker: React.FC<AvatarPickerProps> = ({ photo, name, size = 'lg', onChange, idPrefix = 'avatar' }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dim = size === 'lg' ? 'w-24 h-24 text-3xl' : 'w-16 h-16 text-2xl';
  const initial = (name ?? '').trim().charAt(0).toUpperCase();

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onChange(await fileToAvatar(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not use that photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          aria-label={photo ? 'Change profile photo' : 'Add profile photo'}
          data-testid={`${idPrefix}-button`}
          className={`sp-pressable ${dim} rounded-full overflow-hidden flex items-center justify-center bg-emerald-600 text-white font-bold ring-4 ring-white dark:ring-surface-dark shadow-[0_6px_18px_-6px_rgba(2,65,38,0.45)]`}
        >
          {photo ? (
            <img src={photo} alt="" data-testid={`${idPrefix}-img`} className="w-full h-full object-cover" />
          ) : initial ? (
            <span>{initial}</span>
          ) : (
            <Camera className="w-8 h-8 opacity-90" />
          )}
          {busy && <span className="absolute inset-0 bg-black/40 rounded-full animate-pulse" />}
        </button>
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center ring-[3px] ring-white dark:ring-surface-dark pointer-events-none"
        >
          <Camera className="w-4 h-4" />
        </span>
        <input
          ref={inputRef}
          id={`${idPrefix}-file`}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          onChange={pick}
        />
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs font-medium">
        <button type="button" onClick={() => inputRef.current?.click()} className="text-emerald-700 dark:text-emerald-400">
          {photo ? 'Change photo' : 'Add photo (optional)'}
        </button>
        {photo && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="flex items-center gap-1 text-rose-600 dark:text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" /> Remove
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
};
