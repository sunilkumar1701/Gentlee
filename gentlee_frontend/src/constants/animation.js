// Gentlee animation timing constants (milliseconds)
const ANIMATION = {
  // Phase 1: hold — only eyes visible on blue screen
  holdDuration: 600,

  // Phase 2: zoom out + fade blue cover
  zoomDelay: 600,
  zoomDuration: 1400,
  overlayFadeDelay: 1000,
  overlayFadeDuration: 900,

  // Phase 3: rotate + glide up
  spinDelay: 2000,
  spinDuration: 1100,
  liftDelay: 2000,
  liftDuration: 1100,

  // Phase 4: welcome content fade in
  revealDelay: 2300,
  revealDuration: 800,

  // Phase 5: idle sway (loops forever)
  swayDelay: 3100,
  swayPeriod: 1600,
  swayAmplitudeDeg: 4,
};

export default ANIMATION;
