import React from 'react';
import Svg, {
  Circle,
  Ellipse,
  Path,
} from 'react-native-svg';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';

/**
 * CloudMascot — SVG illustration of the Gentlee cloud character.
 * Face is centered on SVG center (150, 130) so zoom animations focus on the eyes.
 * Props:
 *   size: number (default: LAYOUT.cloudSize = 280)
 */
function CloudMascot({ size = LAYOUT.cloudSize }) {
  return (
    <Svg width={size} height={size * (260 / 300)} viewBox="0 0 300 260">
      {/* body bumps — shaded sides */}
      <Circle cx={50} cy={165} r={38} fill={COLORS.cloudShade} />
      <Circle cx={250} cy={165} r={38} fill={COLORS.cloudShade} />

      {/* main cloud body */}
      <Ellipse cx={150} cy={160} rx={108} ry={72} fill={COLORS.cloud} />
      <Circle cx={95} cy={112} r={55} fill={COLORS.cloud} />
      <Circle cx={205} cy={112} r={55} fill={COLORS.cloud} />
      <Circle cx={150} cy={88} r={62} fill={COLORS.cloud} />

      {/* soft highlight */}
      <Ellipse cx={120} cy={70} rx={34} ry={18} fill={COLORS.cloudLight} opacity={0.7} />

      {/* hair curl */}
      <Path
        d="M148 30 C135 12 168 6 160 22 C155 32 143 24 150 18"
        stroke={COLORS.ink}
        strokeWidth={2.5}
        strokeLinecap="round"
        fill="none"
      />

      {/* eyes */}
      <Circle cx={128} cy={130} r={5.5} fill={COLORS.ink} />
      <Circle cx={172} cy={130} r={5.5} fill={COLORS.ink} />
      {/* eye highlights */}
      <Circle cx={130} cy={128} r={1.8} fill={COLORS.white} />
      <Circle cx={174} cy={128} r={1.8} fill={COLORS.white} />

      {/* blush */}
      <Circle cx={108} cy={144} r={9} fill={COLORS.blush} opacity={0.55} />
      <Circle cx={192} cy={144} r={9} fill={COLORS.blush} opacity={0.55} />

      {/* smile */}
      <Path
        d="M139 142 Q150 152 161 142"
        stroke={COLORS.ink}
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />

      {/* hugging arms */}
      <Ellipse cx={120} cy={200} rx={34} ry={20} fill={COLORS.cloud} />
      <Ellipse cx={180} cy={200} rx={34} ry={20} fill={COLORS.cloud} />
      <Ellipse cx={150} cy={204} rx={18} ry={14} fill={COLORS.cloudLight} opacity={0.6} />
    </Svg>
  );
}

export default CloudMascot;
