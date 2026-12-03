import React from 'react';
import Svg, { Path, Circle, Rect, Line, Polyline } from 'react-native-svg';

/**
 * Universal SVG Icon component for Gentlee Companion UI.
 * Pure native vectors via react-native-svg, zero external font dependencies.
 */
export default function Icon({
  name,
  size = 20,
  color = '#16181D',
  strokeWidth = 2,
  style,
}) {
  const commonProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style,
  };

  switch (name) {
    case 'history':
      return (
        <Svg {...commonProps}>
          <Path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <Polyline points="3 3 3 8 8 8" />
          <Polyline points="12 7 12 12 15 15" />
        </Svg>
      );

    case 'more-vertical':
      return (
        <Svg {...commonProps} fill={color} stroke="none">
          <Circle cx="12" cy="5" r="1.8" />
          <Circle cx="12" cy="12" r="1.8" />
          <Circle cx="12" cy="19" r="1.8" />
        </Svg>
      );

    case 'close':
    case 'x':
      return (
        <Svg {...commonProps}>
          <Line x1="18" y1="6" x2="6" y2="18" />
          <Line x1="6" y1="6" x2="18" y2="18" />
        </Svg>
      );

    case 'plus':
      return (
        <Svg {...commonProps}>
          <Line x1="12" y1="5" x2="12" y2="19" />
          <Line x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      );

    case 'search':
      return (
        <Svg {...commonProps}>
          <Circle cx="11" cy="11" r="8" />
          <Line x1="21" y1="21" x2="16.65" y2="16.65" />
        </Svg>
      );

    case 'message-square':
      return (
        <Svg {...commonProps}>
          <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </Svg>
      );

    case 'trash':
      return (
        <Svg {...commonProps}>
          <Polyline points="3 6 5 6 21 6" />
          <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <Line x1="10" y1="11" x2="10" y2="17" />
          <Line x1="14" y1="11" x2="14" y2="17" />
        </Svg>
      );

    case 'send':
      return (
        <Svg {...commonProps}>
          <Line x1="22" y1="2" x2="11" y2="13" />
          <Polyline points="22 2 15 22 11 13 2 9 22 2" />
        </Svg>
      );

    case 'download':
      return (
        <Svg {...commonProps}>
          <Line x1="12" y1="3" x2="12" y2="16" />
          <Polyline points="7 11 12 16 17 11" />
          <Line x1="4" y1="21" x2="20" y2="21" />
        </Svg>
      );

    case 'zap':
      return (
        <Svg {...commonProps} fill={color} stroke="none">
          <Path d="M13.4 2 5.2 13h5.5L9.9 22l8.9-12h-5.5L13.4 2Z" />
        </Svg>
      );

    case 'mic':
      return (
        <Svg {...commonProps}>
          <Path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <Path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <Line x1="12" y1="19" x2="12" y2="22" />
        </Svg>
      );

    case 'paperclip':
      return (
        <Svg {...commonProps}>
          <Path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l7.88-7.88" />
        </Svg>
      );

    case 'chevron-down':
      return (
        <Svg {...commonProps}>
          <Polyline points="6 9 12 15 18 9" />
        </Svg>
      );

    case 'chevron-right':
      return (
        <Svg {...commonProps}>
          <Polyline points="9 18 15 12 9 6" />
        </Svg>
      );

    case 'chevron-left':
    case 'arrow-left':
      return (
        <Svg {...commonProps}>
          <Polyline points="15 18 9 12 15 6" />
        </Svg>
      );

    case 'sparkle':
    case 'sparkles':
      return (
        <Svg {...commonProps}>
          <Path d="m12 3 1.9 4.8a3 3 0 0 0 1.9 1.9L20.6 11.6a.6.6 0 0 1 0 1.1l-4.8 1.9a3 3 0 0 0-1.9 1.9L12 21.3a.6.6 0 0 1-1.1 0l-1.9-4.8a3 3 0 0 0-1.9-1.9L2.3 12.7a.6.6 0 0 1 0-1.1l4.8-1.9a3 3 0 0 0 1.9-1.9L10.9 3a.6.6 0 0 1 1.1 0Z" />
        </Svg>
      );

    case 'file-text':
      return (
        <Svg {...commonProps}>
          <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <Polyline points="14 2 14 8 20 8" />
          <Line x1="16" y1="13" x2="8" y2="13" />
          <Line x1="16" y1="17" x2="8" y2="17" />
          <Polyline points="10 9 9 9 8 9" />
        </Svg>
      );

    case 'presentation':
      return (
        <Svg {...commonProps}>
          <Path d="M2 3h20" />
          <Path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3" />
          <Path d="m7 21 5-5 5 5" />
        </Svg>
      );

    case 'line-chart':
      return (
        <Svg {...commonProps}>
          <Path d="M3 3v18h18" />
          <Path d="m19 9-5 5-4-4-3 3" />
        </Svg>
      );

    case 'layout-grid':
      return (
        <Svg {...commonProps}>
          <Rect width="7" height="7" x="3" y="3" rx="1" />
          <Rect width="7" height="7" x="14" y="3" rx="1" />
          <Rect width="7" height="7" x="14" y="14" rx="1" />
          <Rect width="7" height="7" x="3" y="14" rx="1" />
        </Svg>
      );

    case 'box':
      return (
        <Svg {...commonProps}>
          <Path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <Path d="m3.3 7 8.7 5 8.7-5" />
          <Path d="M12 22V12" />
        </Svg>
      );

    case 'clock':
      return (
        <Svg {...commonProps}>
          <Circle cx="12" cy="12" r="10" />
          <Polyline points="12 6 12 12 16 14" />
        </Svg>
      );

    case 'at-sign':
      return (
        <Svg {...commonProps}>
          <Circle cx="12" cy="12" r="4" />
          <Path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
        </Svg>
      );

    case 'contact':
      return (
        <Svg {...commonProps}>
          <Path d="M19 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2Z" />
          <Path d="M16 2v4" />
          <Path d="M8 2v4" />
          <Circle cx="12" cy="11" r="3" />
          <Path d="M7 19a5 5 0 0 1 10 0" />
        </Svg>
      );

    case 'settings':
      return (
        <Svg {...commonProps}>
          <Path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <Circle cx="12" cy="12" r="3" />
        </Svg>
      );

    case 'user':
      return (
        <Svg {...commonProps}>
          <Path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <Circle cx="12" cy="7" r="4" />
        </Svg>
      );

    case 'check':
      return (
        <Svg {...commonProps}>
          <Polyline points="20 6 9 17 4 12" />
        </Svg>
      );

    case 'folder':
      return (
        <Svg {...commonProps}>
          <Path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </Svg>
      );

    case 'link':
      return (
        <Svg {...commonProps}>
          <Path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <Path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </Svg>
      );

    case 'smile':
      return (
        <Svg {...commonProps}>
          <Circle cx="12" cy="12" r="10" />
          <Path d="M8 14s1.5 2 4 2 4-2 4-2" />
          <Line x1="9" y1="9" x2="9.01" y2="9" />
          <Line x1="15" y1="9" x2="15.01" y2="9" />
        </Svg>
      );

    case 'bars':
      return (
        <Svg {...commonProps}>
          <Line x1="4" y1="8" x2="20" y2="8" />
          <Line x1="4" y1="16" x2="20" y2="16" />
        </Svg>
      );

    case 'copy':
      return <Svg {...commonProps}><Rect x="8" y="8" width="13" height="13" rx="2" /><Path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></Svg>;
    case 'thumbs-up':
    case 'thumbs-down':
      return <Svg {...commonProps} fill={style?.fill || 'none'} style={style} transform={name === 'thumbs-down' ? 'rotate(180 12 12)' : undefined}><Path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 4-8a2 2 0 0 1 3 2v4h5a3 3 0 0 1 3 3l-1 7a3 3 0 0 1-3 3H7" /></Svg>;
    case 'speaker':
      return <Svg {...commonProps}><Path d="M11 5 6 9H3v6h3l5 4V5Z" /><Path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12" /></Svg>;
    case 'play':
      return <Svg {...commonProps} fill={color}><Path d="m8 5 11 7-11 7V5Z" /></Svg>;
    case 'pause':
      return <Svg {...commonProps} fill={color}><Rect x="5" y="4" width="5" height="16" rx="1" /><Rect x="14" y="4" width="5" height="16" rx="1" /></Svg>;
    case 'edit':
      return <Svg {...commonProps}><Path d="M12 20h9" /><Path d="M16 4a2 2 0 0 1 3 3L8 18l-5 1 1-5L16 4Z" /></Svg>;
    case 'branch':
      return <Svg {...commonProps}><Path d="M4 5h7a4 4 0 0 1 4 4v2M15 11l-3-3m3 3 3-3M4 19h7a4 4 0 0 0 4-4v-2M15 13l-3 3m3-3 3 3" /></Svg>;
    case 'retry':
      return <Svg {...commonProps}><Path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7" /></Svg>;

    default:
      return (
        <Svg {...commonProps}>
          <Circle cx="12" cy="12" r="10" />
        </Svg>
      );
  }
}

