import { useState } from 'react';
import type { Champion } from '../core/types';

interface ChampAvatarProps {
  champion?: Champion;
  label: string;
  size?: number;
  className?: string;
}

export function ChampAvatar({ champion, label, size = 28, className = '' }: ChampAvatarProps) {
  const [failed, setFailed] = useState(false);

  if (!champion || failed) {
    return (
      <span
        className={`champ-avatar-fallback ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.44)) }}
        aria-hidden="true"
      >
        {label.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      className={`champ-avatar ${className}`}
      src={champion.icon}
      alt={label}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
