import type { STUDIO_ROOM_STYLES } from './studioFinishes';

type RoomStyleArtwork = typeof STUDIO_ROOM_STYLES[number];

export function studioStyleArtwork({ collection, design, accent }: RoomStyleArtwork): string {
  const size = 4 + design;
  const repeat = (draw: (index: number) => string) =>
    Array.from({ length: 3 + design }, (_, index) => draw(index)).join('');
  let left = '';
  let right = '';
  let floor = '';

  switch (collection) {
    case 'Arcade':
      left = `<rect x="2" y="2" width="17" height="12" rx="2"/><path d="M5 11h3V8h4V5h4 M6 17h9"/>`;
      right = repeat(i => `<path d="M3 ${3 + i * 2.2}h${12 + i % 3 * 2}" opacity="${.45 + i % 3 * .2}"/>`);
      floor = '<path d="M33 71.6L50 61.8L67 71.6L50 81.4Z M40 71.6L50 65.8L60 71.6L50 77.4Z"/>';
      break;
    case 'Garden':
      left = repeat(i => `<path d="M${3 + i * 2} 19V${4 + i % 3}m0 7q-5-2-3-5q3 1 3 5m0 3q4-1 4-4q-4 0-4 4" opacity=".78"/>`);
      right = '<path d="M2 19V9a8 8 0 0 1 16 0v10 M6 19V9a4 4 0 0 1 8 0v10 M3 10h14 M3 15h14 M10 2v17"/>';
      floor = '<path d="M36 68Q44 69 50 76Q55 69 64 68 M42 72Q43 67 48 66 M55 72Q56 67 61 66"/>';
      break;
    case 'Coastal':
      left = repeat(i => `<path d="M0 ${6 + i * 1.8}q4-3 8 0t8 0l4-1.4" opacity=".72"/>`);
      right = `<circle cx="10" cy="8" r="${size / 1.7}"/><path d="M2 15q4-2.5 8 0t8 0 M2 18q4-2.5 8 0t8 0"/>`;
      floor = '<path d="M34 72q8-2 16 2t16 0 M39 77q6-1 12 1t11 0"/>';
      break;
    case 'Cosmic':
      left = `<circle cx="10" cy="10" r="${size}"/><ellipse cx="10" cy="10" rx="9" ry="3.5" transform="rotate(-28 10 10)"/><circle cx="15.6" cy="6.3" r=".9" fill="currentColor"/>`;
      right = repeat(i => `<circle cx="${2 + (i * 7) % 17}" cy="${2 + (i * 11) % 17}" r="${.35 + i % 3 * .22}" fill="currentColor"/>`) + '<path d="M10 6v5m-2.5-2.5h5 M14 14v4m-2-2h4"/>';
      floor = '<ellipse cx="50" cy="72.5" rx="13" ry="6"/><ellipse cx="50" cy="72.5" rx="8" ry="3.7" opacity=".45"/>';
      break;
    case 'Workshop':
      left = `<rect x="2" y="3" width="16" height="14" rx="1"/><path d="M5 14L10 6l5 8Z M7 11h6 M10 3v14" opacity=".73"/>`;
      right = repeat(i => `<path d="M${3 + i * 2.15} 4v12 M3 ${4 + i * 1.8}h14" opacity=".35"/>`);
      floor = '<path d="M35 71l6-3m-2 5l4-2m-1 4l6-3m-2 5l4-2m-1 4l6-3"/>';
      break;
    case 'Café':
      left = '<path d="M2 6h16 M2 6v5q2 4 4 0q2 4 4 0q2 4 4 0q2 4 4 0V6 M3 17h14"/>';
      right = `<path d="M4 10h10v3a5 5 0 0 1-10 0ZM14 11h2q3 0 1 3h-4 M3 18h13"/>` +
        repeat(i => i % 2 ? `<path d="M${4 + i * 2} 8q-1-1 0-3" opacity=".55"/>` : '');
      floor = '<path d="M35 70l5-3 5 3-5 3Z M45 70l5-3 5 3-5 3Z M55 70l5-3 5 3-5 3Z M45 76l5-3 5 3-5 3Z"/>';
      break;
    case 'Fantasy':
      left = `<path d="M3 18V9L10 2l7 7v9 M6 18V10l4-4 4 4v8 M10 10v7m-2-3.5h4"/>`;
      right = repeat(i => `<path d="M${2 + i * 2.5} ${5 + i % 3 * 3}l1.4 2.9-1.4 2.9-1.4-2.9Z" opacity=".7"/>`);
      floor = `<path d="M39 73l11-7 11 7-11 7Z M44 73l6-${3 + design / 2} 6 ${3 + design / 2}-6 3.5Z M50 69v8m-5-4h10"/>`;
      break;
    case 'Industrial':
      left = `<rect x="1.5" y="2" width="17" height="15" rx="1"/><path d="M2 7h16 M2 13h16 M7 7v6 M13 7v6"/>` +
        repeat(i => `<circle cx="${3 + i * 2.35}" cy="5" r=".5" fill="currentColor"/>`);
      right = '<path d="M2 5h16v9h-6v4 M2 8h13v4H9v6 M3 17h6 M12 17h5" stroke-width="1.1"/>';
      floor = '<path d="M34 71.5l5-3 2 1.2-5 3Z M39 74.5l5-3 2 1.2-5 3Z M44 77.5l5-3 2 1.2-5 3Z" fill="currentColor"/>';
      break;
    case 'Retro':
      left = repeat(i => `<path d="M${i * 1.6} 17V${9 - i * .65}q0-5 5-5h${14 - i * 1.4}" opacity="${.36 + i * .09}" stroke-width="1.3"/>`);
      right = `<circle cx="10" cy="10" r="${size}"/><circle cx="10" cy="10" r="${size / 2}"/><path d="M1 10h18 M10 1v18" opacity=".5"/>`;
      floor = '<path d="M32 70l18-10 18 10 M35 72l15-8 15 8 M39 74l11-6 11 6"/>';
      break;
    case 'Winter':
      left = `<path d="M10 2v15 M3.5 5.5l13 8 M3.5 13.5l13-8 M7 4l3 3 3-3 M7 15l3-3 3 3"/>`;
      right = repeat(i => `<path d="M${2 + (i * 7) % 17} ${3 + (i * 8) % 15}l2-2 2 2-2 2Z" opacity=".68"/>`) +
        '<path d="M1 17l4-3 4 3 4-5 6 5"/>';
      floor = '<path d="M34 73l6-2 4 3 6-2 6 2 4-3 6 2 M42 78l8 3 8-3"/>';
      break;
  }

  return `<g color="${accent}" fill="none" stroke="${accent}" stroke-width=".6" stroke-linecap="round" stroke-linejoin="round" opacity=".82">
    <g transform="translate(24 40) skewY(-29)">${left}</g>
    <g transform="translate(56 29) skewY(29)">${right}</g>
    <g opacity=".54">${floor}</g>
  </g>`;
}
