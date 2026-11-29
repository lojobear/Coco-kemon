export type AppBackground = 'plain' | 'sprites';
export type SpriteRotation = 'quick' | 'gentle' | 'still';
export type BackgroundPreferences = { background: AppBackground; rotation: SpriteRotation };
export const BACKGROUND_KEY = 'boop-app-background';

export function readBackgroundPreferences(): BackgroundPreferences {
  try {
    const saved = JSON.parse(localStorage.getItem(BACKGROUND_KEY) || 'null');
    return {
      background: saved?.background === 'sprites' ? 'sprites' : 'plain',
      rotation: saved?.rotation === 'quick' || saved?.rotation === 'still' ? saved.rotation : 'gentle',
    };
  } catch {
    return { background: 'plain', rotation: 'gentle' };
  }
}

export type BackgroundControlsProps = {
  preferences: BackgroundPreferences;
  onChange: (preferences: BackgroundPreferences) => void;
};

export function BackgroundControls({ preferences, onChange }: BackgroundControlsProps) {
  return <div className="boop-background-controls">
    <label>App background
      <select className="boop-settings-control" value={preferences.background}
        onChange={event => onChange({ ...preferences, background: event.target.value === 'sprites' ? 'sprites' : 'plain' })}>
        <option value="plain">Plain</option>
        <option value="sprites">Discovered sprites</option>
      </select>
    </label>
    {preferences.background === 'sprites' && <label>Sprite rotation
      <select className="boop-settings-control" value={preferences.rotation}
        onChange={event => {
          const value = event.target.value;
          onChange({ ...preferences, rotation: value === 'quick' || value === 'still' ? value : 'gentle' });
        }}>
        <option value="quick">Every 10 seconds</option>
        <option value="gentle">Every 30 seconds</option>
        <option value="still">Keep still</option>
      </select>
    </label>}
  </div>;
}
