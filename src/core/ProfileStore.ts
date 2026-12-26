import { DEFAULT_SETTINGS } from '@shared/constants';
import type { GameSettings, MatchSummary, PlayerProfile } from '@shared/types';

const STORAGE_KEY = 'agni_royale_profile_v1';

export function loadProfile(): PlayerProfile {
  const fallback: PlayerProfile = {
    callsign: 'AGNI_HERO',
    selectedPreset: 'vikram',
    selectedMode: 'br',
    level: 1,
    xp: 0,
    coins: 500,
    matches: 0,
    wins: 0,
    kills: 0,
    headshots: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...fallback,
      ...parsed,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyMatchSummary(profile: PlayerProfile, summary: MatchSummary): PlayerProfile {
  profile.matches += 1;
  if (summary.won) profile.wins += 1;
  profile.kills += summary.kills;
  profile.headshots += summary.headshots;
  profile.xp += summary.xpEarned;
  profile.coins += summary.coinsEarned;
  while (profile.xp >= profile.level * 500) {
    profile.xp -= profile.level * 500;
    profile.level += 1;
  }
  saveProfile(profile);
  return profile;
}

export function updateSettings(profile: PlayerProfile, patch: Partial<GameSettings>): PlayerProfile {
  profile.settings = { ...profile.settings, ...patch };
  saveProfile(profile);
  return profile;
}
